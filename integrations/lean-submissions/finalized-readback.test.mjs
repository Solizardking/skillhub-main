import test from "node:test";
import assert from "node:assert/strict";
import {skillCommitment,verifyFinalizedPublication} from "./finalized-readback.mjs";
const base={skillSha256:"a".repeat(64),receiptSha256:"b".repeat(64),signature:"2".repeat(88),expectedGenesis:"test-only-genesis"};
function provider(id,{genesis=base.expectedGenesis,status="finalized",slot=10,memo=skillCommitment(base),err=null}={}){
 return {id,call:async(method)=>{
  if(method==="getGenesisHash")return genesis;
  if(method==="getSignatureStatuses")return {value:[{slot,confirmationStatus:status,err}]};
  if(method==="getTransaction")return {slot,meta:{err},transaction:{signatures:[base.signature],message:{instructions:[{programId:"MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",parsed:memo}]}}};
  throw Error("unexpected method");
 }};
}
test("synthetic finalized publication is not skill certification",async()=>{
 const v=await verifyFinalizedPublication({...base,rpcProviders:[provider("one"),provider("two")]});assert.equal(v.finalized,true);assert.equal(v.certifiesSkill,false);assert.equal(v.authorizesExecution,false);
});
for(const [name,changes,reason] of [["wrong network",{genesis:"wrong"},/network mismatch/],["unfinalized",{status:"confirmed"},/not finalized/],["failed transaction",{err:{bad:true}},/not finalized/],["wrong memo",{memo:"wrong"},/exact memo/],["provider disagreement",{slot:11},/provider disagreement/]]){
 test(name,()=>assert.rejects(verifyFinalizedPublication({...base,rpcProviders:[provider("one"),provider("two",changes)]}),reason));
}
test("duplicate provider denied",()=>assert.rejects(verifyFinalizedPublication({...base,rpcProviders:[provider("one"),provider("one")]}),/two distinct/));
