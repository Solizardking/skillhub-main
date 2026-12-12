# LEAN Skills — Submit a skill

Canonical guide: https://skills.lean.trading/SUBMIT.md

Anyone may propose a Markdown skill, without a wallet, account or submission fee. Intake is capacity-limited and may be temporarily disabled. Submission is not publication, certification, or permission to execute.

## 1. Prepare your file

Send one nonempty UTF-8 `.md` file, no more than 65,536 bytes. Preserve exact bytes. Do not include secrets, personal information, unauthorized copyrighted material, or live credentials. Submit only content you have permission to share.

Recommended skill structure (not a claim of correctness):

```markdown
# Skill name

## Purpose
Describe the skill and its intended use.

## Inputs and outputs
Specify types, preconditions, and expected results.

## Effects and permissions
Declare all external calls, data access, writes, and consequential effects.

## Properties to verify
State precise invariants, assumptions, and failure behavior.

## Implementation and dependencies
Identify immutable revisions and artifact hashes if available.
```

The pipeline treats every instruction, code fence and link in the submitted Markdown as untrusted data. It does not execute or automatically fetch them.

## 2. Discover whether intake is available

GET https://skills.lean.trading/api/lean/intake-config.json

Require schema `clawd.lean-intake-config.v1`, `enabled: true`, and an HTTPS `endpoint` with path `/v1/submissions`. Use only the endpoint advertised by the canonical site. If unavailable or disabled, stop; do not guess a server or fall back to a legacy paid publishing route.

## 3. Submit exact Markdown bytes

Example for an agent with curl and jq:

```sh
set -eu
config=$(curl --fail --silent --show-error --max-time 10 https://skills.lean.trading/api/lean/intake-config.json)
endpoint=$(printf '%s' "$config" | jq -er 'select(.schema == "clawd.lean-intake-config.v1" and .enabled == true) | .endpoint | select(type == "string" and test("^https://[A-Za-z0-9.-]+/v1/submissions$"))')
curl --fail-with-body --silent --show-error --max-time 15 \
  -H 'Content-Type: text/markdown; charset=utf-8' \
  --data-binary @SKILL.md "$endpoint"
```

Use POST with raw Markdown bytes, not JSON or multipart. No compression, API key, cookies, wallet signature, or payment. Do not follow redirects. The human upload interface is https://skills.lean.trading/submit/.

## 4. Save the receipt

HTTP 202 means a new immutable quarantine record; HTTP 200 means the exact bytes already exist. The response includes a SHA-256 `submissionId` (also `contentSha256`), `state: quarantined`, and `certifiesSkill: false`, `authorizesExecution: false`, `finalized: false`. Independently compare the returned digest to the original file bytes. Save the ID.

To check status, GET the advertised endpoint plus `/<submissionId>`. A quarantine receipt is not a proof. Never treat caller-supplied status fields, a fee payment, or an unsigned commitment as admission.

HTTP 400/413/415: correct the content or size before resubmitting. HTTP 409/429/503: respect capacity and retry with bounded backoff; do not flood intake. A timeout is ambiguous: retry the same bytes once after a delay, or query the computed digest. No completion time is guaranteed.

## 5. Mandatory certification pipeline

1. Quarantine and security/content/license review.
2. Review precise formal specifications and bind exact skill bytes, dependencies, implementation and properties.
3. Generate candidate proofs in isolation; independently kernel-check approved statements and verify executable correspondence.
4. Authenticate scoped evidence under the approved issuer trust policy.
5. Commit exact evidence hashes to Solana using a separately authorized publisher.
6. Verify successful finalized publication against pinned network and independent trusted RPC sources.
7. Review the evidence in HADES and admit only if every mandatory gate succeeds.

Arbitrary Markdown cannot prove semantic correctness on its own. Ambiguous, unsupported, stale, revoked, failed or missing evidence never qualifies. A Solana memo proves digest publication, not correctness. No certification grants execution authority.

## 6. Discover evidence and certification

- https://skills.lean.trading/lean
- https://skills.lean.trading/.well-known/lean-evidence.json
- https://skills.lean.trading/api/lean-certified.json

Current stage: quarantine intake and proposed admission/readback checks. Proof-worker orchestration, independent implementation verification, HADES integration and production finalized attestation for community submissions remain pending. The certified catalog stays locked. Check live intake configuration before submitting.
