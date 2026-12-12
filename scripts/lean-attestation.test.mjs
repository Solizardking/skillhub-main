import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {prepareCommitment} from "./lean-attestation.mjs";
const read=p=>readFileSync(new URL("../evidence/lean/"+p,import.meta.url));
const evidenceV2={payloadBytes:read("v2/certificate.json"),envelopeBytes:read("v2/envelope.json"),logBytes:read("v2/guardian-log.txt"),certificateBytes:read("v1/certificate.json"),reportBytes:read("v1/kernel-report.json"),witnessBytes:read("v1/witness-receipt.json"),trust:JSON.parse(read("v1/witness-trust.json"))};
const input={evidence:{payloadBytes:read("v3/certificate.json"),logBytes:read("v3/process-log.txt"),priorReceiptBytes:read("v2/witness-receipt.json"),evidenceV2,trustV2:JSON.parse(read("v2/witness-trust.json"))},trust:JSON.parse(read("v3/witness-trust.json")),receiptBytes:read("v3/witness-receipt.json")};
test("actual production v3 receipt verifies before preparing an inert memo",()=>{
 const x=prepareCommitment(input);
 assert.equal(x.memo,"clawd:lean:witness:v3:61d87956c811e2f0f0680d5d2e507392a03155cf993f27c42f74ec8e871464b8");
 assert.equal(x.finalized,false);assert.equal(x.authorizesExecution,false);assert.equal(x.certifiesSkill,false);assert.equal(x.network,null);
});
test("modified receipt bytes reject",()=>assert.throws(()=>prepareCommitment({...input,receiptBytes:Buffer.concat([input.receiptBytes,Buffer.from(" ")])}),/unreviewed receipt/));
test("revoked trust rejects",()=>assert.throws(()=>prepareCommitment({...input,trust:{...input.trust,keys:[]}}),/issuer not trusted/));
