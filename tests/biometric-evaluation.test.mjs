// The decision route's reduction: only the listed fields leave the server,
// and only sessions of the two evaluation workflows are answered.
import test from "node:test";
import assert from "node:assert/strict";

await import("./helpers/register.mjs");

const { reduceDecision, outcomeOf, EVALUATION_WORKFLOW_IDS } = await import(
  "../lib/biometric-evaluation.ts"
);

const decision = {
  session_id: "s-1",
  session_number: 7,
  status: "Declined",
  created_at: "2026-12-05T10:00:00Z",
  workflow_id: EVALUATION_WORKFLOW_IDS[0],
  vendor_data: "secret",
  id_verifications: [{ first_name: "Ada" }],
  liveness_checks: [
    {
      status: "Approved",
      score: 97,
      reference_image: "https://img",
      warnings: [{ risk: "LOW_LIVENESS_SCORE", short_description: "Low", long_description: "x", additional_data: { a: 1 } }],
    },
  ],
  face_matches: [{ status: "Declined", score: 12.5, source_image: "https://img", warnings: [] }],
};

test("the reduced decision carries only the listed fields", () => {
  const reduced = reduceDecision(decision);

  assert.deepEqual(reduced, {
    session_id: "s-1",
    session_number: 7,
    status: "Declined",
    created_at: "2026-12-05T10:00:00Z",
    liveness: { status: "Approved", score: 97 },
    face_match: { status: "Declined", score: 12.5 },
    warnings: [{ risk: "LOW_LIVENESS_SCORE", short_description: "Low" }],
  });
  assert.doesNotMatch(JSON.stringify(reduced), /https:|Ada|secret/);
});

test("a session of another workflow is refused", () => {
  assert.equal(reduceDecision({ ...decision, workflow_id: "other" }), null);
  assert.equal(reduceDecision({ ...decision, workflow_id: null }), null);
});

test("the outcome has two levels plus pending", () => {
  assert.equal(outcomeOf("Approved"), "Accepted");
  assert.equal(outcomeOf("Declined"), "Not accepted");
  assert.equal(outcomeOf("In Review"), "Not accepted");
  assert.equal(outcomeOf("In Progress"), "Pending");
  assert.equal(outcomeOf(""), "Pending");
});
