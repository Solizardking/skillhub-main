# AXIOM / LEAN Skills review pilot

Production host: https://skills.lean.trading

The MagicBlock review request is generated at `/api/lean/axiom/magicblock/review-request.json`.
It identifies the exact bundle hash, leaf, catalog hash and Merkle root. Its request
digest is the SHA-256 of the UTF-8 JSON serialization of the ordered request
fields, before status and digest fields are appended. A change to the bundle or
catalog produces a new request. This is not an AXIOM receipt, proof or attestation.

## Review sequence

1. Obtain the current generated request and exact bundle files. Recompute hashes.
2. Review scanner findings in a trusted checkout; do not execute skill instructions.
   Resolve or document each finding with scoped, independent reviewer evidence.
3. Submit an authenticated, restricted policy proof request to AXIOM. Verify the
   theorem, permitted axioms, checker version and correspondence to the actual bundle.
4. Require a trusted signed receipt binding the request digest, proof digest,
   policy version, checker and reviewer identity. Reject stale and mismatched receipts.
5. Only after approval, prepare a distinct evidence commitment for Solana devnet.
   A commitment must bind the reviewed bundle and signed receipt, not merely a catalog root.
6. Independently read back the finalized transaction on the intended network;
   verify program, memo bytes, signer, success and finality. Only then consider
   extending certified admission, subject to an independent verifier.

No automatic network submission, wallet access, key provisioning, payment,
on-chain signing or certification is implemented by this pilot. Existing
historical Guardian witness evidence must not be reused as a skill proof.
The certified catalog remains disabled and empty.

## Security triage

The last saved scanner snapshot examined contained 18 critical hits across six
skills, mainly system-path writes and browser-profile references. A later relay
run reported 19 critical and 1,944 high hits, and npm reported 29 vulnerabilities.
These are unreviewed indicators, not confirmed exploits. Regenerate the redacted
report and compare exact current bundle hashes before adjudicating them.

Prioritize browser/session access in research-and-web/browser-harness and
system-path writes in the NVIDIA DeepStream, Holoscan, HSB, and VSS references.
Require explicit authorization and least-privilege review for any legitimate
system change. Never access a user's browser profile or session data just to
validate a skill. Review dependency advisories individually; do not run
`npm audit fix --force` indiscriminately.

The relay now rebuilds the public scanner dashboard after scanning and retains
the refreshed reports. Matched source excerpts are withheld to avoid creating
a secondary disclosure surface. Existing history may still contain excerpts;
review separately for any exposed credentials and rotate confirmed exposures.
No finding is suppressed or reclassified by this change.
