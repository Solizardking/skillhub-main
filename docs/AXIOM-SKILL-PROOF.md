# AXIOM skill-to-proof evidence v1

Status: **candidate-only, not production certification**.

This protocol extends the existing AXIOM review request for a current catalog skill.
It does not consume raw quarantine submissions, call a hosted prover, execute a
skill or proof, verify a proof, sign, publish, or authorize an action.

## Request

Use `prepareSkillProofRequest(candidate, registry, specification)` from
`scripts/lean-skill-proof.mjs`. The operator supplies a trusted current registry
snapshot and a reviewed specification. The existing AXIOM review binds the slug,
bundle hash, Merkle leaf, Merkle root and catalog hash. It does not independently
reconstruct the registry or authenticate an on-chain anchor.

The specification supplies the immutable Git source commit (40 lowercase hex),
skill version, and SHA-256 digests (sha256- plus 64 lowercase hex) of exact
statement, implementation, dependency manifest, assumptions, checker and toolchain
artifacts. These references are caller-supplied and must be independently checked
against actual artifacts by future verification stages.

The request ID hashes the UTF-8 JSON serialization of the explicit, fixed-order
request fields before status fields or the ID are appended. The v1 module is the
reference encoder. Do not hash arbitrary reordered JSON or infer that the digest
authenticates the operator.

## Candidate receipt

A future isolated worker may return the request ID and raw proof bytes.
`recordSkillProofCandidate` re-derives the request against the current trusted
context, requires an exact request ID match, and hashes the proof bytes (1 byte
to 4 MiB). It emits a deterministic candidate receipt with the proof digest and
length. No candidate bytes are evaluated. Keep raw artifacts in controlled storage;
a digest alone is not a proof. No automatic network fetch or public receipt
publication is implemented in this phase.

## Mandatory subsequent gates

1. Verify provenance, security review, exact artifacts and dependency resolution.
2. Isolate a candidate generator (a future adapter to prove.lean.trading).
3. Independently kernel-check the exact approved Lean statements and assumptions;
   establish correspondence to the actual skill implementation and dependencies.
4. Authenticate scoped reviewer evidence; perform HADES admission review.
5. Prepare an unsigned Solana commitment plan and require separate authorization
   for publication; independently verify finalized readback before admission.
6. Publish only reviewed, scoped evidence via the public API. No execution authority
   follows from certification.

The existing admission implementation remains deny-all. All receipt certification,
verification, finality and authorization flags remain false. Historical Witness
evidence is not proof of current skill correctness. The quarantine path remains
separate until a reviewed promotion process exists.

## Test

Run `npm run test:lean-evidence`. The suite covers deterministic binding,
stale or duplicate registry entries, missing references, request mismatch,
exact-byte hashing, size limits and the deny-all admission gate.
