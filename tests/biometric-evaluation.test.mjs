// The evaluation pages' server and browser logic: the reduced decision, the
// read token, the outcome mapping and the transaction log.
import test from "node:test";
import assert from "node:assert/strict";

await import("./helpers/register.mjs");

const { reduceDecision, outcomeOf, EVALUATION_WORKFLOW_IDS } = await import(
  "../lib/biometric-evaluation.ts"
);
const { signReadToken, signingKeyFor, verifyReadToken } = await import(
  "../lib/biometric-evaluation-token.ts"
);
const log = await import("../lib/biometric-evaluation-log.ts");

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

function memoryStore() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    data,
  };
}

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

test("the outcome has Accepted, Not accepted, Not completed and Pending", () => {
  assert.equal(outcomeOf("Approved"), "Accepted");
  assert.equal(outcomeOf("Declined"), "Not accepted");
  assert.equal(outcomeOf("In Review"), "Not accepted");
  for (const status of ["Expired", "Abandoned", "Kyc Expired"]) {
    assert.equal(outcomeOf(status), "Not completed");
  }
  assert.equal(outcomeOf("In Progress"), "Pending");
  assert.equal(outcomeOf("Not Started"), "Pending");
  assert.equal(outcomeOf(""), "Pending");
});

test("a read token opens only its own session", () => {
  const key = signingKeyFor("api-key-one");
  const token = signReadToken("session-a", key);

  assert.equal(verifyReadToken("session-a", token, key), true);
  assert.equal(verifyReadToken("session-a", null, key), false, "no token");
  assert.equal(verifyReadToken("session-a", "", key), false);
  assert.equal(verifyReadToken("session-a", "x", key), false, "malformed");
  assert.equal(
    verifyReadToken("session-a", signReadToken("session-b", key), key),
    false,
    "another run's token",
  );
  assert.equal(
    verifyReadToken("session-a", token, signingKeyFor("api-key-two")),
    false,
    "another key",
  );
});

test("clearing the log, then a decision read, leaves storage empty", () => {
  const store = memoryStore();
  const run = { sessionId: "s-1", token: "tok" };
  const reduced = reduceDecision(decision);

  log.addRun(store, run, 7);
  assert.equal(log.readLog(store).length, 1);
  log.writeLog(store, []);
  log.updateRun(store, "s-1", reduced);
  assert.deepEqual(log.readLog(store), []);
});

test("a decision updates its row, and the CSV never carries the token", () => {
  const store = memoryStore();

  log.addRun(store, { sessionId: "s-1", token: "tok-secret" }, null);
  const [row] = log.updateRun(store, "s-1", reduceDecision(decision));

  assert.equal(row.result, "Not accepted");
  assert.equal(row.sessionNumber, 7);
  assert.deepEqual(row.warningCodes, ["LOW_LIVENESS_SCORE"]);
  assert.doesNotMatch(log.logToCsv(log.readLog(store)), /tok-secret/);
});

test("only readable runs that are not final get reconciled", () => {
  const base = { time: "", sessionNumber: null, result: "Pending", livenessScore: null, faceMatchScore: null, warningCodes: [] };
  const rows = [
    { ...base, sessionId: "a", token: "t", status: "" },
    { ...base, sessionId: "b", token: "t", status: "Approved" },
    { ...base, sessionId: "c", token: "", status: "" },
    { ...base, sessionId: "d", token: "t", status: "In Progress" },
  ];

  assert.deepEqual(log.unresolvedRuns(rows).map((r) => r.sessionId), ["a", "d"]);
});

test("a blocked storage never throws", () => {
  const blocked = {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("blocked"); },
    removeItem() { throw new Error("blocked"); },
  };

  assert.deepEqual(log.readLog(blocked), []);
  assert.doesNotThrow(() => log.addRun(blocked, { sessionId: "s", token: "t" }, null));
  assert.equal(log.readCurrentRun(blocked), null);
});
