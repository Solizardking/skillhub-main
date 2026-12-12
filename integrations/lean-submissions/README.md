# Worldwide LEAN skill submission protocol

A submission is immutable UTF-8 Markdown bytes, at most 64 KiB, SHA-256 content addressed. No account, token, fee, or country selection is required at intake. Do not send credentials or personal information. Intake stores untrusted data on a separate persistent quarantine volume; it never loads it as agent instructions, executes fenced code, follows embedded links, or publishes raw text. Global capacity and request limits apply. Duplicate bytes are idempotent.

## Required admission stages

1. Quarantine and deterministic parsing, content/security scanning and license review. A scanner pass is not a proof.
2. Extract a precise reviewed specification and declared effects; bind exact Markdown, dependencies, specification and executable artifact digests. Unsupported or ambiguous claims remain unverified. No arbitrary Markdown can establish semantic correctness by itself.
3. Generate proof candidates in an isolated worker with no secrets, signer, deployment or payment capability. Treat all skill text as data; require explicit statement selection and human review. Do not run code embedded in a submission.
4. Independently kernel-check the approved statements, reject sorry/unauthorized axioms, verify actual implementation correspondence and reproducible artifact identity, and publish the scoped signed evidence receipt. A model-only theorem cannot certify the implementation.
5. Prepare an evidence commitment binding exact skill, spec, executable, proof and receipt hashes. Separate authorized publisher selects network and fee payer; the public intake has no wallet or signing path.
6. Independently verify successful finalized transaction, pinned genesis hash, exact authorized memo data and reviewed receipt binding using two trusted RPC providers. A commitment proves publication, not correctness.
7. HADES reads the immutable evidence and finalized readback; admission independently validates the complete chain, current policy and issuer trust. Missing, stale, revoked, ambiguous or failed evidence denies admission. Certified publication does not authorize execution.

Stage 1 in this PR is intake and quarantine; scanner/prover/independent reviewer orchestration and production attestation are not installed. Existing certifiedCatalog continues to deny all. No caller-supplied status or payment can advance the state. No public domain until separate deployment and abuse-control review. Single replica required for local capacity accounting; production needs persistent queue, backups, retention, moderation, abuse monitoring and quota management.
