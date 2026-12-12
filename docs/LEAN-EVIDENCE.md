# LEAN evidence on skills.lean.trading

The Vercel skillhub project serves this repository's generated public directory. The LEAN evidence page is /lean and the machine-readable endpoints are /api/lean/status.json, /api/lean/commitment.json, /api/lean/evidence/v3/witness-receipt.json, /.well-known/lean-evidence.json and /api/lean-certified.json.

The evidence and verification modules are copied from themusebook/skills at ba1d289a171fecc0e9a5cab88f62cf14a5301acf. The build verifies the complete signed evidence chain and exact receipt pin before exposing files; missing or invalid inputs fail the build. Current Skill Hub bundle matching and live runtime integrity are outside the imported certificate's scope. Certification remains deny-all and the commitment is unsubmitted. No wallet actions, DNS changes, payment changes, or on-chain publication.

Run npm run test:lean-evidence and npm run build:catalog before deploying. Existing domain aliases and catalog defaults remain unchanged.
