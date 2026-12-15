import { createHash } from "node:crypto";
import { prepareAxiomReview } from "./lean-axiom-review.mjs";

const digest = /^sha256-[0-9a-f]{64}$/;
const revision = /^[0-9a-f]{40}$/;
const version = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/;
const fields = [
  "statementSha256", "implementationSha256", "dependenciesSha256",
  "assumptionsSha256", "checkerSha256", "toolchainSha256"
];
const hash = bytes => "sha256-" + createHash("sha256").update(bytes).digest("hex");
const isString = (value, pattern) => typeof value === "string" && pattern.test(value);

// Inputs are operator-reviewed references, not assertions of correctness.
// registry must be a trusted current catalog snapshot loaded by the caller.
export function prepareSkillProofRequest(candidate, registry, specification) {
  const review = prepareAxiomReview(candidate, registry);
  if (!specification || !isString(specification.sourceCommit, revision) ||
      !isString(specification.skillVersion, version) ||
      fields.some(key => !isString(specification[key], digest))) {
    throw new TypeError("Invalid proof specification references");
  }
  const request = {
    schema: "clawd.axiom.skill-proof-request.v1",
    reviewRequestSha256: review.requestSha256,
    slug: review.slug,
    bundleHash: review.bundleHash,
    merkleLeaf: review.merkleLeaf,
    merkleRoot: review.merkleRoot,
    catalogHash: review.catalogHash,
    sourceCommit: specification.sourceCommit,
    skillVersion: specification.skillVersion,
    ...Object.fromEntries(fields.map(key => [key, specification[key]]))
  };
  return {
    ...request,
    requestSha256: hash(JSON.stringify(request)),
    status: "candidate-request-only",
    proofVerified: false,
    certifiesSkill: false,
    authorizesExecution: false,
    finalized: false
  };
}

// Record exact candidate proof bytes without executing or interpreting them.
// Re-derive the request from trusted local context; never accept a supplied
// request object or status flags as an authority.
export function recordSkillProofCandidate(candidate, registry, specification, response) {
  const request = prepareSkillProofRequest(candidate, registry, specification);
  if (!response || response.requestSha256 !== request.requestSha256 ||
      !(response.proofBytes instanceof Uint8Array) ||
      response.proofBytes.byteLength === 0 ||
      response.proofBytes.byteLength > 4 * 1024 * 1024) {
    throw new TypeError("Invalid or mismatched candidate proof response");
  }
  const receipt = {
    schema: "clawd.axiom.skill-proof-candidate.v1",
    requestSha256: request.requestSha256,
    proofSha256: hash(response.proofBytes),
    proofByteLength: response.proofBytes.byteLength
  };
  return {
    ...receipt,
    receiptSha256: hash(JSON.stringify(receipt)),
    status: "unverified-candidate",
    proofVerified: false,
    independentlyVerified: false,
    reviewerAuthenticated: false,
    certifiesSkill: false,
    authorizesExecution: false,
    finalized: false,
    transactionSignature: null
  };
}
