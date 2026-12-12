import {createHash,createPrivateKey,createPublicKey,sign,verify} from "node:crypto";
import {validateGuardianEvidence} from "./lean-certificate-v2.mjs";
const schema="clawd.lean-witness.v2",scope="restricted-dispatcher-evidence-only";
const pin="9c49d25a9f6cded139330863c59b8f004da0d0fabf853715b7b201be94de2d98";
const sha=b=>createHash("sha256").update(b).digest("hex");
const need=(ok,reason)=>{if(!ok)throw new Error("Witness v2: "+reason);};
function keyInfo(k){const key=k?.type==="public"?k:createPublicKey(k);need(key.asymmetricKeyType==="ed25519","Ed25519 required");return {key,id:sha(key.export({format:"der",type:"spki"}))};}
function approved(trust,id,v1Trust){
 need(trust?.schema==="clawd.lean-witness-trust.v2"&&Array.isArray(trust.keys),"trust policy");
 const entries=trust.keys.filter(k=>k.keyId===id);
 need(entries.length===1&&entries[0].status==="active"&&entries[0].scope===scope&&entries[0].allowedCertificates?.includes(pin),"issuer not trusted");
 const p=keyInfo(entries[0].publicKeyPem);
 need(p.id===id,"fingerprint mismatch");
 const prior=v1Trust.keys.filter(k=>k.keyId===id);
 need(prior.length===1&&prior[0].status==="active"&&keyInfo(prior[0].publicKeyPem).id===id,"prior issuer revoked or mismatched");
 return p.key;
}
function time(s){need(typeof s==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s,"invalid issuance time");}
function expected(evidence){
 validateGuardianEvidence(evidence);
 return {schema,scope,certificateSha256:pin,guardianLogSha256:sha(evidence.logBytes),priorWitnessSha256:sha(evidence.witnessBytes)};
}
const fields=["schema","scope","certificateSha256","guardianLogSha256","priorWitnessSha256","issuerKeyId","issuedAt","signature"];
const msg=r=>Buffer.from(schema+"\n"+JSON.stringify(fields.slice(0,-1).map(f=>r[f])),"utf8");
export function issueWitnessV2({evidence,trust,privateKey,issuedAt}){
 const p=expected(evidence);time(issuedAt);
 const k=privateKey?.type==="private"?privateKey:createPrivateKey(privateKey);
 const {id}=keyInfo(k);approved(trust,id,evidence.trust);
 const receipt={...p,issuerKeyId:id,issuedAt};
 return {...receipt,signature:sign(null,msg(receipt),k).toString("hex")};
}
export function verifyWitnessV2({evidence,trust,receipt}){
 const p=expected(evidence);
 need(receipt&&Object.keys(receipt).sort().join(",")===[...fields].sort().join(","),"receipt shape");
 need(Object.entries(p).every(([k,v])=>receipt[k]===v),"evidence binding");
 time(receipt.issuedAt);
 need(typeof receipt.issuerKeyId==="string"&&/^[a-f0-9]{64}$/.test(receipt.issuerKeyId)&&typeof receipt.signature==="string"&&/^[a-f0-9]{128}$/.test(receipt.signature),"encoding");
 const key=approved(trust,receipt.issuerKeyId,evidence.trust);
 need(verify(null,msg(receipt),key,Buffer.from(receipt.signature,"hex")),"signature invalid");
 return {status:"authenticated-restricted-dispatcher-evidence",certificateSha256:pin,certifiesSkill:false,authorizesExecution:false,attestation:"not_submitted"};
}
