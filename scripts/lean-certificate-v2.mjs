import {createHash} from "node:crypto";
import {verifyWitness} from "./lean-witness.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex");
const need=(ok,reason)=>{if(!ok)throw new Error("LEAN v2: "+reason);};
const pin="9c49d25a9f6cded139330863c59b8f004da0d0fabf853715b7b201be94de2d98";
export function validateGuardianEvidence({payloadBytes,envelopeBytes,logBytes,certificateBytes,reportBytes,witnessBytes,trust}) {
 const p=JSON.parse(payloadBytes), e=JSON.parse(envelopeBytes);
 need(e.schema==="clawd.lean-certificate-envelope.v2" && e.signature===null && e.payloadSha256===pin && sha(payloadBytes)===pin,"payload integrity");
 need(p.schema==="clawd.lean-certificate.v2" && p.kind==="restricted-dispatcher-evidence" && p.issuerSignature===null && p.certifiesSkill===false && p.authorizesExecution===false && p.attestation==="not_submitted","scope");
 need(p.prior.certificateSha256===sha(certificateBytes) && p.prior.reportSha256===sha(reportBytes) && p.prior.witnessReceiptSha256===sha(witnessBytes),"prior evidence binding");
 verifyWitness({certificateBytes,reportBytes,receipt:JSON.parse(witnessBytes),trust});
 need(p.verification.logSha256===sha(logBytes),"log integrity");
 const lines=logBytes.toString("utf8").split("\n");
 need(p.verification.theorems.length===17 && p.verification.theorems.every(t=>lines.includes("'"+t.name+"' depends on axioms: [propext]")) && lines.includes("GUARDIAN_AXIOM_AUDIT_PASS required=8"),"axiom audit");
 need(lines.includes("test guardian_v1::tests::exhaustive_closed_profile ... ok") && lines.includes("test guardian_v1::tests::guardian_lean_oracle_when_provided ... ok") && lines.includes("containerimage.digest: "+p.verification.imageDigest),"correspondence evidence");
 return {status:"unsigned-restricted-dispatcher-evidence",payloadSha256:pin,priorWitnessVerified:true,certifiesSkill:false,authorizesExecution:false,attestation:"not_submitted"};
}
