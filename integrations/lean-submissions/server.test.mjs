import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createIntake} from "./server.mjs";
test("anonymous markdown is durable, deduplicated and never admitted",async()=>{
 const root=await mkdtemp(join(tmpdir(),"lean-quarantine-"));
 const s=await createIntake(root);await new Promise(r=>s.listen(0,"127.0.0.1",r));
 const base="http://127.0.0.1:"+s.address().port;
 const post=(body,type="text/markdown")=>fetch(base+"/v1/submissions",{method:"POST",headers:{"content-type":type},body});
 try{
  const md="# Example skill\n\nRead-only documentation.";
  let x=await post(md);assert.equal(x.status,202);const v=await x.json();assert.equal(v.state,"quarantined");assert.equal(v.authorizesExecution,false);assert.equal(v.finalized,false);
  assert.equal(await readFile(join(root,v.submissionId+".md"),"utf8"),md);
  x=await post(md);assert.equal(x.status,200);assert.equal((await x.json()).submissionId,v.submissionId);
  assert.equal((await fetch(base+"/v1/submissions/"+v.submissionId)).status,200);
  assert.equal((await post(" ","text/markdown")).status,400);
  assert.equal((await post("x","application/json")).status,415);
  assert.equal((await post("x".repeat(65537))).status,413);
  assert.equal((await fetch(base+"/v1/submissions/"+v.submissionId+"/approve",{method:"POST"})).status,404);
  assert.equal((await fetch(base+"/v1/submissions/"+v.submissionId+".md")).status,404);
 }finally{s.closeAllConnections();await new Promise(r=>s.close(r));await rm(root,{recursive:true,force:true});}
});
