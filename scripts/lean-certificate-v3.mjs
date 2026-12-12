import {createHash} from "node:crypto";
import {verifyWitnessV2} from "./lean-witness-v2.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex");
const need=(ok,reason)=>{if(!ok)throw new Error("LEAN v3: "+reason);};
export function validateProcessEvidence({payloadBytes,logBytes,priorReceiptBytes,evidenceV2,trustV2,expectedPayloadSha256}){
 const p=JSON.parse(payloadBytes);
 need(typeof expectedPayloadSha256==="string"&&/^[a-f0-9]{64}$/.test(expectedPayloadSha256)&&sha(payloadBytes)===expectedPayloadSha256,"reviewed payload digest required");
 need(p.schema==="clawd.lean-certificate.v3"&&p.kind==="restricted-compiled-process-evidence"&&p.issuerSignature===null&&p.attestation==="not_submitted"&&p.certifiesSkill===false&&p.authorizesExecution===false,"scope");
 need(p.prior.certificateSha256===sha(evidenceV2.payloadBytes)&&p.prior.witnessReceiptSha256===sha(priorReceiptBytes),"prior evidence binding");
 verifyWitnessV2({evidence:evidenceV2,trust:trustV2,receipt:JSON.parse(priorReceiptBytes)});
 const v=p.verification;
 need(v.logSha256===sha(logBytes)&&v.decisionCases===55&&v.malformedCases===7&&v.rustTestsPassed===3&&v.rustTestsFailed===0&&v.processOracleRequired===true,"process evidence");
 const lines=logBytes.toString("utf8").split("\n");
 need(lines.includes("GUARDIAN_PROCESS_PASS matrix=55 malformed=7 binary_sha256="+v.binarySha256)&&lines.includes("containerimage.digest: "+v.imageDigest)&&lines.some(l=>l.startsWith("test result: ok. 3 passed; 0 failed;")),"process log");
 return {status:"unsigned-restricted-process-evidence",payloadSha256:expectedPayloadSha256,priorWitnessVerified:true,binarySha256:v.binarySha256,certifiesSkill:false,authorizesExecution:false,attestation:"not_submitted"};
}
