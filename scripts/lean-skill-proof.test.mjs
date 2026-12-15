import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { prepareSkillProofRequest, recordSkillProofCandidate } from "./lean-skill-proof.mjs";
import { assessAdmission, certifiedCatalog } from "./lean-admission.mjs";

const d = n => "sha256-" + n.repeat(64);
const skill = { slug: "solana/example", bundleHash: d("a"), merkleLeaf: d("b") };
const registry = { skills: [skill], merkleRoot: d("c"), catalogHash: d("d") };
const spec = {
  sourceCommit: "1".repeat(40), skillVersion: "1.0.0",
  statementSha256: d("1"), implementationSha256: d("2"),
  dependenciesSha256: d("3"), assumptionsSha256: d("4"),
  checkerSha256: d("5"), toolchainSha256: d("6")
};
const request = () => prepareSkillProofRequest(skill, registry, spec);
const response = () => ({ requestSha256: request().requestSha256, proofBytes: Buffer.from("candidate proof") });

test("deterministic request binds reviewed catalog and all specification references", () => {
  const first = request();
  assert.deepEqual(first, request());
  assert.equal(first.bundleHash, skill.bundleHash);
  assert.equal(first.catalogHash, registry.catalogHash);
  for (const key of Object.keys(spec)) {
    const changed = key === "sourceCommit" ? "2".repeat(40) :
      key === "skillVersion" ? "2.0.0" : d("9");
    assert.notEqual(prepareSkillProofRequest(skill, registry, {...spec, [key]: changed}).requestSha256, first.requestSha256);
  }
  assert.notEqual(prepareSkillProofRequest(skill, {...registry, merkleRoot: d("e")}, spec).requestSha256, first.requestSha256);
  assert.equal(first.certifiesSkill, false);
});
test("reject stale or ambiguous registry entries and incomplete specification", () => {
  assert.throws(() => prepareSkillProofRequest({...skill, bundleHash: d("f")}, registry, spec));
  assert.throws(() => prepareSkillProofRequest(skill, {...registry, skills: [skill, skill]}, spec));
  for (const key of Object.keys(spec)) {
    assert.throws(() => prepareSkillProofRequest(skill, registry, {...spec, [key]: undefined}));
  }
  assert.throws(() => prepareSkillProofRequest(skill, registry, {...spec, statementSha256: [d("1")]}));
});
test("candidate receipt hashes exact bytes and ignores claimed verification", () => {
  const input = {...response(), proofVerified: true, certifiesSkill: true, authorizesExecution: true, finalized: true};
  const receipt = recordSkillProofCandidate(skill, registry, spec, input);
  assert.equal(receipt.proofSha256, "sha256-" + createHash("sha256").update(input.proofBytes).digest("hex"));
  assert.deepEqual(receipt, recordSkillProofCandidate(skill, registry, spec, response()));
  for (const key of ["proofVerified", "independentlyVerified", "reviewerAuthenticated", "certifiesSkill", "authorizesExecution", "finalized"]) assert.equal(receipt[key], false);
  assert.equal(receipt.transactionSignature, null);
  const changed = recordSkillProofCandidate(skill, registry, spec, {...response(), proofBytes: Buffer.from("different")});
  assert.notEqual(receipt.receiptSha256, changed.receiptSha256);
  assert.equal(assessAdmission(receipt).admitted, false);
  assert.equal(certifiedCatalog([receipt]).certifiedCount, 0);
});
test("reject mismatched request, stale spec, empty, oversized or non-byte proof", () => {
  for (const input of [
    {...response(), requestSha256: d("0")},
    {...response(), proofBytes: Buffer.alloc(0)},
    {...response(), proofBytes: Buffer.alloc(4 * 1024 * 1024 + 1)},
    {...response(), proofBytes: "candidate"}
  ]) assert.throws(() => recordSkillProofCandidate(skill, registry, spec, input));
  assert.throws(() => recordSkillProofCandidate(skill, registry, {...spec, skillVersion: "2.0.0"}, response()));
});
