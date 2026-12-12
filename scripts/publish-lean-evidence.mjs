import {readFile} from "node:fs/promises";
import path from "node:path";
import {prepareCommitment} from "./lean-attestation.mjs";

const paths=["v1/certificate.json","v1/kernel-report.json","v1/witness-trust.json","v1/witness-receipt.json","v2/certificate.json","v2/envelope.json","v2/guardian-log.txt","v2/witness-trust.json","v2/witness-receipt.json","v3/certificate.json","v3/process-log.txt","v3/witness-trust.json","v3/witness-receipt.json"];
const json=v=>JSON.stringify(v,null,2)+"\n";
export async function addLeanEvidence(files,root){
 const data=new Map(await Promise.all(paths.map(async p=>[p,await readFile(path.join(root,"evidence","lean",p))])));
 const read=p=>data.get(p);
 const parsed=p=>JSON.parse(read(p));
 const evidenceV2={payloadBytes:read("v2/certificate.json"),envelopeBytes:read("v2/envelope.json"),logBytes:read("v2/guardian-log.txt"),certificateBytes:read("v1/certificate.json"),reportBytes:read("v1/kernel-report.json"),witnessBytes:read("v1/witness-receipt.json"),trust:parsed("v1/witness-trust.json")};
 const commitment=prepareCommitment({evidence:{payloadBytes:read("v3/certificate.json"),logBytes:read("v3/process-log.txt"),priorReceiptBytes:read("v2/witness-receipt.json"),evidenceV2,trustV2:parsed("v2/witness-trust.json")},trust:parsed("v3/witness-trust.json"),receiptBytes:read("v3/witness-receipt.json")});
 // Invalid or missing evidence aborts the build before any public output is written.
 for(const [p,bytes] of data)files.set("api/lean/evidence/"+p,bytes);
 files.set("api/lean/commitment.json",json(commitment));
 const status={schema:"clawd.lean-public-evidence.v1",status:"authenticated-historical-compiled-process-evidence",sourceRepository:"themusebook/skills",sourceRevision:"ba1d289a171fecc0e9a5cab88f62cf14a5301acf",witnessVersions:[1,2,3],certificateSha256:commitment.certificateSha256,witnessSha256:commitment.witnessSha256,binarySha256:commitment.binarySha256,issuerKeyId:commitment.issuerKeyId,trustScope:commitment.scope,trustMode:"pinned-repository-snapshot",currentBundleCorrespondenceChecked:false,liveRuntimeChecked:false,finalized:false,network:null,transactionSignature:null,certificationEnabled:false,certifiesSkill:false,authorizesExecution:false};
 files.set("api/lean/status.json",json(status));
 files.set(".well-known/lean-evidence.json",json({...status,links:{evidence:"/api/lean/evidence/v3/certificate.json",receipt:"/api/lean/evidence/v3/witness-receipt.json",commitment:"/api/lean/commitment.json",certified:"/api/lean-certified.json"}}));
 files.set("lean/index.html",renderPage(status));
 return status;
}
function renderPage(s){
 // Digests originate from validated, pinned public artifacts.
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LEAN Skills | Witness evidence</title><style>body{background:#050507;color:#f5f7fa;font:16px/1.6 system-ui;max-width:880px;margin:0 auto;padding:28px}h1{font-size:clamp(36px,8vw,64px);color:#14f195;margin:12px 0}a{color:#c49aff}section{background:#12151b;border:1px solid #252831;border-radius:12px;padding:22px;margin:20px 0}code{overflow-wrap:anywhere}strong{color:#14f195}.muted{color:#b7bbc5}.warning{color:#ffb547}nav a{display:inline-block;margin-right:18px}</style></head><body><nav><a href="/">Skill Hub</a><a href="/api/lean/status.json">Evidence API</a><a href="/api/lean-certified.json">Certified catalog</a></nav><p class="muted">SOLANAOS / LEAN RESEARCH</p><h1>Proof. Evidence. Witness.</h1><p>Authenticated historical evidence for the restricted Guardian process. Build-time signature checks against pinned issuer trust; no live agent or current skill bundle verification.</p><section><h2>Witness v3</h2><p><strong>Evidence chain authenticated at build</strong> · Ed25519 · Witness versions 1–3</p><p>Certificate SHA-256<br><code>'+s.certificateSha256+'</code></p><p>Executable SHA-256<br><code>'+s.binarySha256+'</code></p><p>Receipt SHA-256<br><code>'+s.witnessSha256+'</code></p><p><a href="/api/lean/evidence/v3/certificate.json">Certificate</a> · <a href="/api/lean/evidence/v3/witness-receipt.json">Signed receipt</a> · <a href="/api/lean/evidence/v3/witness-trust.json">Issuer trust</a> · <a href="/api/lean/evidence/v3/process-log.txt">Process log</a></p></section><section><h2>Solana evidence commitment</h2><p class="warning">Prepared, not submitted or finalized.</p><p><a href="/api/lean/commitment.json">Inspect unsigned commitment</a></p></section><section><h2>Certified admission locked</h2><p>Zero admitted skills. This evidence is not a current bundle certificate, full runtime proof, on-chain attestation, or permission to execute.</p></section></body></html>';
}
