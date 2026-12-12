import test from "node:test";
import assert from "node:assert/strict";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {mkdtemp,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {prepareReviewedJob,persistReviewedJob} from "./reviewed-job.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex");
test("reviewed job binds exact bytes and trusted human approval without admitting skill",async()=>{
 const root=await mkdtemp(join(tmpdir(),"reviewed-job-"));
 try{
 const md=Buffer.from("# example skill"),specBytes=Buffer.from("reviewed specification"),claimsBytes=Buffer.from("reviewed claims");
 const {publicKey,privateKey}=generateKeyPairSync("ed25519");
 const reviewerKeyId=sha(publicKey.export({format:"der",type:"spki"}));
 const review={schema:"clawd.lean-skill-review.v1",skillSha256:sha(md),specSha256:sha(specBytes),artifactSha256:sha("example artifact"),claimSetSha256:sha(claimsBytes),reviewerKeyId,reviewedAt:"2026-12-12T00:00:00.000Z"};
 review.signature=sign(null,Buffer.from(review.schema+"\n"+JSON.stringify(Object.values(review))),privateKey).toString("hex");
 const trust={schema:"clawd.lean-reviewer-trust.v1",keys:[{keyId:reviewerKeyId,status:"active",scope:"skill-specification-review-only",publicKeyPem:publicKey.export({format:"pem",type:"spki"})}]};
 await writeFile(join(root,review.skillSha256+".md"),md);
 const args={quarantineRoot:root,review,specBytes,claimsBytes,trust};
 const job=await prepareReviewedJob(args);
 assert.equal(job.state,"reviewed_spec_pending_proof");assert.equal(job.certifiesSkill,false);assert.equal(job.authorizesExecution,false);assert.equal(job.proof,"pending");
 assert.equal(await persistReviewedJob(join(root,"jobs"),job),job.jobId);
 assert.equal(await persistReviewedJob(join(root,"jobs"),job),job.jobId);
 assert.equal(JSON.parse(await readFile(join(root,"jobs",job.jobId+".json"))).jobId,job.jobId);
 await assert.rejects(prepareReviewedJob({...args,review:{...review,signature:"0".repeat(128)}}),/invalid reviewer signature/);
 await assert.rejects(prepareReviewedJob({...args,trust:{...trust,keys:[]}}),/reviewer not trusted/);
 await assert.rejects(prepareReviewedJob({...args,specBytes:Buffer.from("changed")}),/spec mismatch/);
 await assert.rejects(prepareReviewedJob({...args,claimsBytes:Buffer.from("changed")}),/claims mismatch/);
 await writeFile(join(root,review.skillSha256+".md"),"changed");
 await assert.rejects(prepareReviewedJob(args),/quarantine content mismatch/);
 }finally{await rm(root,{recursive:true,force:true});}
});
