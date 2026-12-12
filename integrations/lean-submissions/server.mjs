import http from "node:http";
import {createHash,randomUUID} from "node:crypto";
import {mkdir, readdir, readFile, link, unlink, open, chown, chmod, lstat} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const MAX=64*1024, MAX_ACTIVE=8, CAPACITY=512;
const hex=/^[0-9a-f]{64}$/;
const result=id=>({schema:"clawd.lean-submission.v1",submissionId:id,contentSha256:id,state:"quarantined",proof:"pending",independentVerification:"pending",attestation:"not_submitted",finalized:false,certifiesSkill:false,authorizesExecution:false});
function respond(res,status,body){if(res.destroyed||res.writableEnded)return;res.writeHead(status,{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'"});res.end(JSON.stringify(body));}
export async function createIntake(root){
 await mkdir(root,{recursive:true,mode:0o700});
 const ids=new Set((await readdir(root)).filter(n=>/^[a-f0-9]{64}\.md$/.test(n)).map(n=>n.slice(0,-3)));
 let active=0, remaining=30, windowStart=Date.now();
 const pending=new Set();
 const server=http.createServer(async(req,res)=>{
  try {
   const origin=req.headers.origin;
   if(origin&&origin!=="https://skills.lean.trading"){req.resume();return respond(res,403,{error:"origin not allowed"});}
   if(origin){res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Vary","Origin");}
   if(req.method==="OPTIONS"&&req.url==="/v1/submissions"&&origin){res.writeHead(204,{"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"300"});return res.end();}
   if(req.method==="GET"&&req.url==="/health")return respond(res,200,{ok:true,mode:"quarantine-only",certificationEnabled:false});
   const match=/^\/v1\/submissions\/([a-f0-9]{64})$/.exec(req.url??"");
   if(req.method==="GET"&&match){return ids.has(match[1])?respond(res,200,result(match[1])):respond(res,404,{error:"not found"});}
   if(req.url!=="/v1/submissions"||req.method!=="POST"){req.resume();return respond(res,404,{error:"not found"});}
   if(!/^text\/markdown(?:;\s*charset=utf-8)?$/i.test(req.headers["content-type"]??"")){req.resume();return respond(res,415,{error:"send UTF-8 text/markdown"});}
   if(Number(req.headers["content-length"])>MAX){req.resume();return respond(res,413,{error:"maximum 65536 bytes"});}
   if(req.headers["content-encoding"]){req.resume();return respond(res,415,{error:"compression not accepted"});}
   if(Date.now()-windowStart>=60000){remaining=30;windowStart=Date.now();}
   if(remaining<=0||active>=MAX_ACTIVE){req.resume();return respond(res,429,{error:"intake busy; retry later"});}
   remaining--;active++;
   const deadline=setTimeout(()=>req.destroy(),10000);
   try {
    let length=0;const chunks=[];
    for await (const chunk of req.iterator({destroyOnReturn:false})){length+=chunk.length;if(length>MAX){res.setHeader("Connection","close");res.once("finish",()=>req.destroy());respond(res,413,{error:"maximum 65536 bytes"});return;}chunks.push(chunk);}
    const bytes=Buffer.concat(chunks);
    let md;try{md=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}catch{return respond(res,400,{error:"invalid UTF-8"});}
    if(!md.trim()||md.includes("\u0000"))return respond(res,400,{error:"empty or invalid Markdown"});
    const id=createHash("sha256").update(bytes).digest("hex");
    if(!hex.test(id))throw Error("digest failure");
    if(ids.has(id))return respond(res,200,result(id));
    if(pending.has(id))return respond(res,409,{error:"submission being stored; retry"});
    if(ids.size+pending.size>=CAPACITY)return respond(res,503,{error:"quarantine capacity reached; retry later"});
    pending.add(id);
    const temp=join(root,".pending-"+randomUUID());
    try {
     const fd=await open(temp,"wx",0o600);
     try{await fd.writeFile(bytes);await fd.sync();}finally{await fd.close();}
     try{await link(temp,join(root,id+".md"));}catch(e){if(e.code!=="EEXIST")throw e;}
     const directory=await open(root,"r");try{await directory.sync();}finally{await directory.close();}
     ids.add(id);
     return respond(res,202,result(id));
    }finally{pending.delete(id);await unlink(temp).catch(()=>{});}
   }finally{clearTimeout(deadline);active--;}
  }catch{respond(res,503,{error:"intake unavailable"});}
 });
 server.requestTimeout=10000;server.headersTimeout=5000;server.keepAliveTimeout=1000;
 server.maxConnections=32;
 return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const root="/quarantine";
 const mounts=await readFile("/proc/self/mountinfo","utf8");
 if(!mounts.split("\n").some(x=>x.split(" ")[4]===root))throw Error("persistent quarantine volume required");
 if(process.getuid()===0){
  if(!(await lstat(root)).isDirectory())throw Error("invalid quarantine mount");
  await chown(root,1000,1000);await chmod(root,0o700);process.setgroups([]);process.setgid(1000);process.setuid(1000);
 }
 const s=await createIntake(root);s.listen(Number(process.env.PORT||8080),"0.0.0.0");
}
