const form=document.getElementById("submission"),file=document.getElementById("file"),button=document.getElementById("send"),notice=document.getElementById("notice"),receipt=document.getElementById("receipt");
let endpoint=null;
(async()=>{try{
 const response=await fetch("/api/lean/intake-config.json",{cache:"no-store"});if(!response.ok)throw Error();
 const config=await response.json();if(!config.enabled||typeof config.endpoint!=="string")throw Error();
 const u=new URL(config.endpoint);if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.pathname!=="/v1/submissions")throw Error();
 endpoint=u.href;button.disabled=false;notice.textContent="Intake enabled. Your file will be stored in quarantine.";
}catch{notice.textContent="Intake is not yet enabled. No file has been uploaded.";}})();
form.addEventListener("submit",async e=>{e.preventDefault();if(!endpoint||!form.reportValidity())return;const f=file.files[0];if(!f||!f.name.toLowerCase().endsWith(".md")||f.size<1||f.size>65536){notice.textContent="Choose a nonempty .md file no larger than 64 KiB.";return;}
 button.disabled=true;receipt.textContent="";try{
 const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"text/markdown"},body:await f.arrayBuffer(),signal:AbortSignal.timeout(15000),credentials:"omit",redirect:"error"});
 const j=await r.json();if(!r.ok||j.state!=="quarantined"||j.authorizesExecution!==false||!/^([a-f0-9]{64})$/.test(j.submissionId))throw Error("Submission not accepted");
 notice.textContent="Stored in quarantine. Save your submission ID.";receipt.textContent=JSON.stringify(j,null,2);
 }catch{notice.textContent="Submission could not be confirmed. Retry the same file to check its content-addressed receipt.";}finally{button.disabled=false;}});
