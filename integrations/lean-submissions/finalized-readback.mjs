// Read-only finalized publication verification. RPC transport must be
// injected by the operator, never supplied by an anonymous submitter.
const MEMO="MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const hex=/^[0-9a-f]{64}$/;
const sig=/^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const need=(ok,reason)=>{if(!ok)throw Error("finalized readback: "+reason);};
export function skillCommitment({skillSha256,receiptSha256}){
 need(hex.test(skillSha256)&&hex.test(receiptSha256),"invalid digest");
 return "clawd:lean:skill:v1:"+skillSha256+":"+receiptSha256;
}
export async function verifyFinalizedPublication({skillSha256,receiptSha256,signature,expectedGenesis,rpcProviders}){
 const memo=skillCommitment({skillSha256,receiptSha256});
 need(typeof signature==="string"&&sig.test(signature),"invalid transaction signature");
 need(typeof expectedGenesis==="string"&&expectedGenesis.length>0,"pinned genesis required");
 need(Array.isArray(rpcProviders)&&rpcProviders.length===2&&rpcProviders[0].id!==rpcProviders[1].id&&rpcProviders.every(p=>typeof p.id==="string"&&p.id&&typeof p.call==="function"),"two distinct operator-configured providers required");
 const checks=await Promise.all(rpcProviders.map(async p=>{
  need(await p.call("getGenesisHash",[])===expectedGenesis,"network mismatch");
  const state=(await p.call("getSignatureStatuses",[[signature],{searchTransactionHistory:true}]))?.value?.[0];
  need(state?.confirmationStatus==="finalized"&&state.err===null,"not finalized or failed");
  const tx=await p.call("getTransaction",[signature,{encoding:"jsonParsed",commitment:"finalized",maxSupportedTransactionVersion:0}]);
  need(tx?.meta?.err===null&&tx.slot===state.slot&&Number.isSafeInteger(tx.slot)&&tx.slot>=0,"transaction missing or failed");
  need(tx.transaction?.signatures?.[0]===signature,"transaction signature mismatch");
  const ix=tx.transaction?.message?.instructions;
  need(Array.isArray(ix)&&ix.filter(i=>i.programId===MEMO&&i.parsed===memo).length===1,"exact memo missing or ambiguous");
  return {slot:tx.slot};
 }));
 need(checks[0].slot===checks[1].slot,"provider disagreement");
 return {schema:"clawd.lean-finalized-publication.v1",skillSha256,receiptSha256,signature,genesisHash:expectedGenesis,slot:checks[0].slot,finalized:true,certifiesSkill:false,authorizesExecution:false};
}
