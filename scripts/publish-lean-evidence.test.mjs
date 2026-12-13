import test from "node:test";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {addLeanEvidence} from "./publish-lean-evidence.mjs";
import {certifiedCatalog} from "./lean-admission.mjs";
test("publishes validated historical evidence without granting admission",async()=>{
 const files=new Map();
 const status=await addLeanEvidence(files,fileURLToPath(new URL("../",import.meta.url)));
 assert.equal(status.status,"authenticated-historical-compiled-process-evidence");
 assert.equal(status.finalized,false);
 assert.equal(status.currentBundleCorrespondenceChecked,false);
 assert.equal(status.authorizesExecution,false);
 assert.equal(status.certificationEnabled,false);
 assert.equal(certifiedCatalog([{slug:"untrusted",certified:true}]).certifiedCount,0);
 assert.ok(files.has("api/lean/evidence/v3/witness-receipt.json"));
 assert.ok(files.has("api/lean/commitment.json"));
 assert.match(files.get("lean/index.html"),/Certified admission locked/);
});
test("missing evidence fails closed",async()=>{const files=new Map();await assert.rejects(addLeanEvidence(files,"/nonexistent-lean-evidence"));assert.equal(files.size,0);});

import {prepareAxiomReview} from "./lean-axiom-review.mjs";
test("AXIOM review is deterministic and fail closed",()=>{
 const h=c=>"sha256-"+c.repeat(64);
 const candidate={slug:"magicblock",bundleHash:h("a"),merkleLeaf:h("b"),certified:true};
 const registry={skills:[candidate],merkleRoot:h("c"),catalogHash:h("d")};
 const request=prepareAxiomReview(candidate,registry);
 assert.deepEqual(request,prepareAxiomReview(candidate,registry));
 assert.equal(request.certifiesSkill,false);
 assert.equal(request.authorizesExecution,false);
 assert.equal(request.finalized,false);
 assert.equal(request.reviewerAuthenticated,false);
 assert.equal(request.transactionSignature,null);
 assert.equal(certifiedCatalog([request]).certifiedCount,0);
 assert.notEqual(prepareAxiomReview(candidate,{...registry,catalogHash:h("e")}).requestSha256,request.requestSha256);
 assert.throws(()=>prepareAxiomReview({...candidate,bundleHash:h("f")},registry),/not uniquely bound/);
 assert.throws(()=>prepareAxiomReview(candidate,{...registry,skills:[candidate,candidate]}),/not uniquely bound/);
 assert.throws(()=>prepareAxiomReview(candidate,{...registry,merkleRoot:"invalid"}),/Invalid/);
});
