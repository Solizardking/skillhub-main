import { createHash } from "node:crypto";

const digest = /^sha256-[a-f0-9]{64}$/;
const slugPattern = /^[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*$/;
const hash = value => "sha256-" + createHash("sha256").update(value).digest("hex");

// A review request identifies exact catalog bytes. It is not a proof, a signed
// reviewer receipt, an execution authorization, or an on-chain commitment.
export function prepareAxiomReview(candidate, registry) {
  if (!candidate || !slugPattern.test(candidate.slug ?? "") ||
      !digest.test(candidate.bundleHash ?? "") || !digest.test(candidate.merkleLeaf ?? "") ||
      !digest.test(registry?.merkleRoot ?? "") || !digest.test(registry?.catalogHash ?? "")) {
    throw new Error("Invalid AXIOM review candidate");
  }
  const matches = (registry.skills ?? []).filter(s => s.slug === candidate.slug);
  if (matches.length !== 1 || matches[0].bundleHash !== candidate.bundleHash ||
      matches[0].merkleLeaf !== candidate.merkleLeaf) {
    throw new Error("Candidate is not uniquely bound to current registry");
  }
  const request = {
    schema: "clawd.axiom.skill-review-request.v1",
    slug: candidate.slug,
    bundleHash: candidate.bundleHash,
    merkleLeaf: candidate.merkleLeaf,
    merkleRoot: registry.merkleRoot,
    catalogHash: registry.catalogHash,
    scope: "current-skill-bundle-review",
    requiredEvidence: [
      "fresh-security-scan-and-reviewed-findings",
      "independent-kernel-checked-policy-proof",
      "current-bundle-correspondence",
      "trusted-signed-review-receipt",
      "finalized-solana-receipt-readback"
    ]
  };
  return {
    ...request,
    requestSha256: hash(JSON.stringify(request)),
    status: "review-request-only",
    reviewerAuthenticated: false,
    proofVerified: false,
    finalized: false,
    transactionSignature: null,
    certifiesSkill: false,
    authorizesExecution: false
  };
}
