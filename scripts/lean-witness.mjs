import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto";

const schema = "clawd.lean-witness.v1";
const scope = "historical-policy-model-evidence-only";
const certPin = "0d23f39abd40ce7fb2862807f1e247eb631f09bc4a0014ee9e7700dc22b79153";
const reportPin = "a20b4b757b9017909b5cbd5091ad678fcaaafcb8f76c97ba3ebd933b42ae4aad";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const fields = ["schema","scope","certificateSha256","reportSha256","issuerKeyId","issuedAt","signature"];
const need = (condition,message) => { if (!condition) throw new Error("LEAN Witness: "+message); };
function keyInfo(key) {
  const publicKey = key?.type === "public" ? key : createPublicKey(key);
  need(publicKey.asymmetricKeyType === "ed25519","Ed25519 key required");
  return {publicKey,keyId:sha(publicKey.export({type:"spki",format:"der"}))};
}
export function witnessKeyId(key) { return keyInfo(key).keyId; }
function requireEvidence(certificateBytes,reportBytes) {
  need(sha(certificateBytes) === certPin && sha(reportBytes) === reportPin,"unapproved evidence bytes");
  const c = JSON.parse(certificateBytes), r = JSON.parse(reportBytes);
  need(c.proof.reportSha256 === reportPin && r.kernel_check === "passed" &&
    r.verdict.verified === true && c.certifiesSkill === false && c.authorizesExecution === false,
    "evidence scope");
}
function timestamp(value) {
  need(typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value,"invalid issuance time");
}
function trustedKey(trust,keyId) {
  need(trust?.schema === "clawd.lean-witness-trust.v1" && Array.isArray(trust.keys),"invalid trust store");
  const matches = trust.keys.filter(k=>k.keyId===keyId);
  need(matches.length===1 && matches[0].status==="active" &&
    matches[0].scope===scope && Array.isArray(matches[0].allowedCertificates) &&
    matches[0].allowedCertificates.includes(certPin),"issuer not trusted for certificate");
  const info = keyInfo(matches[0].publicKeyPem);
  need(info.keyId===keyId,"issuer key fingerprint mismatch");
  return info.publicKey;
}
function message(r) {
  return Buffer.from("clawd.lean-witness.v1\n"+JSON.stringify([
    r.schema,r.scope,r.certificateSha256,r.reportSha256,r.issuerKeyId,r.issuedAt
  ]),"utf8");
}
export function issueWitness({certificateBytes,reportBytes,privateKey,trust,issuedAt}) {
  requireEvidence(certificateBytes,reportBytes); timestamp(issuedAt);
  const key = privateKey?.type==="private" ? privateKey : createPrivateKey(privateKey);
  const {keyId} = keyInfo(key);
  trustedKey(trust,keyId);
  const r={schema,scope,certificateSha256:certPin,reportSha256:reportPin,issuerKeyId:keyId,issuedAt};
  return {...r,signature:sign(null,message(r),key).toString("hex")};
}
export function verifyWitness({certificateBytes,reportBytes,receipt,trust}) {
  requireEvidence(certificateBytes,reportBytes);
  need(receipt && Object.keys(receipt).sort().join(",") === [...fields].sort().join(","),"invalid receipt shape");
  need(receipt.schema===schema && receipt.scope===scope &&
    receipt.certificateSha256===certPin && receipt.reportSha256===reportPin,"receipt binding");
  timestamp(receipt.issuedAt);
  need(typeof receipt.issuerKeyId==="string" && /^[0-9a-f]{64}$/.test(receipt.issuerKeyId) &&
    typeof receipt.signature==="string" && /^[0-9a-f]{128}$/.test(receipt.signature),"invalid encoding");
  const key=trustedKey(trust,receipt.issuerKeyId);
  need(verify(null,message(receipt),key,Buffer.from(receipt.signature,"hex")),"invalid signature");
  return {status:"authenticated-policy-model-evidence",issuerKeyId:receipt.issuerKeyId,
    certificateSha256:certPin,certifiesSkill:false,authorizesExecution:false,attestation:"not_submitted"};
}
