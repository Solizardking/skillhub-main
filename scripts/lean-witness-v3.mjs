import {createHash,createPrivateKey,createPublicKey,sign,verify} from "node:crypto";
import {validateProcessEvidence} from "./lean-certificate-v3.mjs";
export const certificatePin="16e27d7832e73b5bd73dcecd70893ee0521f47b4bff83abe4fbff07318e875f4";
const schema="clawd.lean-witness.v3",scope="restricted-compiled-process-evidence-only";
const sha=b=>createHash("sha256").update(b).digest("hex");
const need=(ok,reason)=>{if(!ok)throw new Error("Witness v3: "+reason);};
function keyInfo(k){const key=k?.type==="public"?k:createPublicKey(k);need(key.asymmetricKeyType==="ed25519","Ed25519 required");return {key,id:sha(key.export({format:"der",type:"spki"}))};}
function approved(trust,id,evidence){
 need(trust?.schema==="clawd.lean-witness-trust.v3"&&Array.isArray(trust.keys),"trust policy");
 const entries=trust.keys.filter(k=>k.keyId===id);
 need(entries.length===1&&entries[0].status==="active"&&entries[0].scope===scope&&Array.isArray(entries[0].allowedCertificates)&&entries[0].allowedCertificates.includes(certificatePin),"issuer not trusted");
 const key=keyInfo(entries[0].publicKeyPem);
 need(key.id===id,"fingerprint mismatch");
 const prior=JSON.parse(evidence.priorReceiptBytes);
 need(prior.issuerKeyId===id,"issuer continuity required");
 return key.key;
}
function timestamp(s){need(typeof s==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s,"invalid issuance time");}
function expected(evidence){
 const result=validateProcessEvidence({...evidence,expectedPayloadSha256:certificatePin});
 return {schema,scope,certificateSha256:certificatePin,processLogSha256:sha(evidence.logBytes),priorWitnessSha256:sha(evidence.priorReceiptBytes),binarySha256:result.binarySha256};
}
const fields=["schema","scope","certificateSha256","processLogSha256","priorWitnessSha256","binarySha256","issuerKeyId","issuedAt","signature"];
const message=r=>Buffer.from(schema+"\n"+JSON.stringify(fields.slice(0,-1).map(f=>r[f])),"utf8");
export function issueWitnessV3({evidence,trust,privateKey,issuedAt}){
 const p=expected(evidence);timestamp(issuedAt);
 const key=privateKey?.type==="private"?privateKey:createPrivateKey(privateKey);
 const {id}=keyInfo(key);approved(trust,id,evidence);
 const receipt={...p,issuerKeyId:id,issuedAt};
 return {...receipt,signature:sign(null,message(receipt),key).toString("hex")};
}
export function verifyWitnessV3({evidence,trust,receipt}){
 const p=expected(evidence);
 need(receipt&&Object.keys(receipt).sort().join(",")===[...fields].sort().join(","),"receipt shape");
 need(Object.entries(p).every(([k,v])=>receipt[k]===v),"evidence binding");
 timestamp(receipt.issuedAt);
 need(typeof receipt.issuerKeyId==="string"&&/^[a-f0-9]{64}$/.test(receipt.issuerKeyId)&&typeof receipt.signature==="string"&&/^[a-f0-9]{128}$/.test(receipt.signature),"encoding");
 const key=approved(trust,receipt.issuerKeyId,evidence);
 need(verify(null,message(receipt),key,Buffer.from(receipt.signature,"hex")),"signature invalid");
 return {status:"authenticated-restricted-compiled-process-evidence",certificateSha256:certificatePin,binarySha256:p.binarySha256,certifiesSkill:false,authorizesExecution:false,attestation:"not_submitted"};
}
