import {createHash} from "node:crypto";
import {verifyWitnessV3} from "./lean-witness-v3.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex");
const need=(ok,reason)=>{if(!ok)throw new Error("LEAN attestation: "+reason);};
const receiptPin="61d87956c811e2f0f0680d5d2e507392a03155cf993f27c42f74ec8e871464b8";
export function prepareCommitment({evidence,trust,receiptBytes}){
 need(sha(receiptBytes)===receiptPin,"unreviewed receipt bytes");
 const receipt=JSON.parse(receiptBytes);
 const status=verifyWitnessV3({evidence,trust,receipt});
 const memo="clawd:lean:witness:v3:"+receiptPin;
 return {schema:"clawd.lean-commitment.v1",scope:receipt.scope,certificateSha256:status.certificateSha256,witnessSha256:receiptPin,binarySha256:status.binarySha256,issuerKeyId:receipt.issuerKeyId,memoProgram:"MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",memo,network:null,transactionSignature:null,finalized:false,certifiesSkill:false,authorizesExecution:false};
}
