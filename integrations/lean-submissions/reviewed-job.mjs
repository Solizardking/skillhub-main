import {createHash,createPublicKey,verify} from "node:crypto";
import {readFile,lstat,open,link,unlink,mkdir} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {join} from "node:path";
const hex=/^[a-f0-9]{64}$/;
const sha=x=>createHash("sha256").update(x).digest("hex");
const need=(ok,reason)=>{if(!ok)throw Error("reviewed proof job: "+reason);};
const fields=["schema","skillSha256","specSha256","artifactSha256","claimSetSha256","reviewerKeyId","reviewedAt"];
export async function prepareReviewedJob({quarantineRoot,review,specBytes,claimsBytes,trust}){
 need(review&&Object.keys(review).sort().join(",")===[...fields,"signature"].sort().join(","),"review shape");
 need(review.schema==="clawd.lean-skill-review.v1","review schema");
 for(const field of ["skillSha256","specSha256","artifactSha256","claimSetSha256","reviewerKeyId"])need(typeof review[field]==="string"&&hex.test(review[field]),"invalid digest");
 need(Buffer.isBuffer(specBytes)&&specBytes.length>0&&specBytes.length<=65536&&sha(specBytes)===review.specSha256,"reviewed spec mismatch");
 need(Buffer.isBuffer(claimsBytes)&&claimsBytes.length>0&&claimsBytes.length<=65536&&sha(claimsBytes)===review.claimSetSha256,"reviewed claims mismatch");
 need(typeof review.reviewedAt==="string"&&Number.isFinite(Date.parse(review.reviewedAt))&&new Date(review.reviewedAt).toISOString()===review.reviewedAt,"review timestamp");
 need(typeof review.signature==="string"&&/^[0-9a-f]{128}$/.test(review.signature),"signature encoding");
 need(trust?.schema==="clawd.lean-reviewer-trust.v1"&&Array.isArray(trust.keys),"operator trust required");
 const matches=trust.keys.filter(k=>k.keyId===review.reviewerKeyId);
 need(matches.length===1&&matches[0].status==="active"&&matches[0].scope==="skill-specification-review-only","reviewer not trusted");
 const key=createPublicKey(matches[0].publicKeyPem);
 need(key.asymmetricKeyType==="ed25519"&&sha(key.export({format:"der",type:"spki"}))===review.reviewerKeyId,"reviewer key mismatch");
 const msg=Buffer.from(review.schema+"\n"+JSON.stringify(fields.map(f=>review[f])));
 need(verify(null,msg,key,Buffer.from(review.signature,"hex")),"invalid reviewer signature");
 const file=join(quarantineRoot,review.skillSha256+".md");
 const st=await lstat(file);
 need(st.isFile()&&st.size>0&&st.size<=65536,"quarantine record invalid");
 const bytes=await readFile(file);
 need(sha(bytes)===review.skillSha256,"quarantine content mismatch");
 // Only a reviewed specification and claim-set digest go to the proof queue.
 // No untrusted source code, commands, URLs, tools, credentials or skill text.
 const body={schema:"clawd.lean-reviewed-proof-job.v1",skillSha256:review.skillSha256,specSha256:review.specSha256,artifactSha256:review.artifactSha256,claimSetSha256:review.claimSetSha256,reviewerKeyId:review.reviewerKeyId,reviewReceiptSha256:sha(Buffer.from(JSON.stringify([...fields,"signature"].map(f=>review[f])))),state:"reviewed_spec_pending_proof",proof:"pending",independentVerification:"pending",attestation:"not_submitted",certifiesSkill:false,authorizesExecution:false};
 return {...body,jobId:sha(Buffer.from(JSON.stringify(body)))};
}
export async function persistReviewedJob(root,job){
 need(job?.schema==="clawd.lean-reviewed-proof-job.v1"&&hex.test(job.jobId)&&job.state==="reviewed_spec_pending_proof"&&job.certifiesSkill===false&&job.authorizesExecution===false,"job shape");
 const {jobId,...body}=job;need(sha(Buffer.from(JSON.stringify(body)))===jobId,"job digest mismatch");
 await mkdir(root,{recursive:true,mode:0o700});
 const temp=join(root,".pending-"+randomUUID()),dest=join(root,jobId+".json");
 const bytes=Buffer.from(JSON.stringify(job,null,2)+"\n");
 try{
  const fd=await open(temp,"wx",0o600);try{await fd.writeFile(bytes);await fd.sync();}finally{await fd.close();}
  try{await link(temp,dest);}catch(e){if(e.code!=="EEXIST")throw e;need((await readFile(dest)).equals(bytes),"existing job differs");}
  const d=await open(root,"r");try{await d.sync();}finally{await d.close();}
 }finally{await unlink(temp).catch(()=>{});}
 return jobId;
}
