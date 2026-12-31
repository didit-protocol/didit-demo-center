// The multi-factor demo's daily limit, for all visitors together. Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("./helpers/register.mjs");

process.env.NEXT_PUBLIC_IS_STAGING = "true";
process.env.API_KEY = "test-api-key";
process.env.MULTI_FACTOR_DAILY_STARTS = "20";

const { dailyStarts, overDailyBudget } = await import("../lib/multi-factor-budget.ts");
const { MULTI_FACTOR_WORKFLOW_ID: WORKFLOW } = await import("../lib/multi-factor-workflow.ts");
const { startSession } = await import("../lib/product-demos/server.ts");
const { createCatalogueSession } = await import("../lib/didit/catalogue.ts");
const { getProductDemo } = await import("../lib/product-demos/demos.ts");
const { DEMOS } = await import("../lib/demos.ts");
const { ACCS_ESTIMATION_WORKFLOW_ID, ACCS_VERIFICATION_WORKFLOW_ID } = await import("../lib/accs-workflows.ts");
const { IBETA_WORKFLOW_ID } = await import("../lib/ibeta-workflow.ts");

const SESSION = "fd4b5757-478f-426f-8cc0-787ed5ea70c6";
const OTHER = DEMOS.find((entry) => entry.workflowId && entry.workflowId !== WORKFLOW).workflowId;
const SENTENCE = "The session could not be created.";

/** Didit with `started` sessions today: pages the list as the API does and creates sessions. */
function fakeDidit(started, list) {
  const calls = [];
  const env = {
    apiBase: "https://api.test",
    apiKey: "k",
    fetch: async (url, init) => {
      const { pathname, searchParams } = new URL(url);

      calls.push({ method: init.method, pathname, query: Object.fromEntries(searchParams) });
      if (init.method === "POST") {
        started += 1;

        return Response.json({ session_id: SESSION, url: "https://verify.test/x" }, { status: 201 });
      }
      if (list) return list();
      const offset = Number(searchParams.get("offset"));

      return Response.json({
        count: Math.min(started, 100),
        results: started > offset ? [{ session_id: SESSION }] : [],
      });
    },
  };

  return { env, calls, posts: () => calls.filter((call) => call.method === "POST").length };
}

function withSetting(t, value) {
  process.env.MULTI_FACTOR_DAILY_STARTS = value;
  t.after(() => (process.env.MULTI_FACTOR_DAILY_STARTS = "20"));
}

const demo = getProductDemo("multi-factor");
const viaProductDemo = (env) => startSession(demo, "visitor", {}, env);
const viaCatalogue = (env, workflow_id = WORKFLOW) =>
  createCatalogueSession({ workflow_id, callback: "/verification/callback" }, env);

test("the twentieth start of the day runs, the next is refused, whoever asks and through either route", async () => {
  const api = fakeDidit(18);

  assert.equal((await viaProductDemo(api.env)).status, 200);
  assert.equal((await viaCatalogue(api.env)).status, 200);
  for (const start of [viaProductDemo, viaCatalogue]) {
    const refused = await start(api.env);

    assert.equal(refused.status, 429);
    assert.deepEqual(refused.body, { error: SENTENCE });
  }
  assert.equal(api.posts(), 2, "a refused start never asks Didit for a session");
});

test("it requests only identifiers for this workflow's sessions since midnight UTC", async () => {
  const api = fakeDidit(0);

  assert.equal(await overDailyBudget(WORKFLOW, api.env, new Date("2026-12-25T23:59:59-03:00")), null);
  assert.deepEqual(api.calls, [
    {
      method: "GET",
      pathname: "/v3/sessions/",
      query: { workflow_id: WORKFLOW, date_from: "2026-12-26", fields: "ids", limit: "1", offset: "19" },
    },
  ]);
});

test("the setting moves the limit, past the 100 where the list's own count stops", async (t) => {
  withSetting(t, "150");
  assert.equal((await viaProductDemo(fakeDidit(149).env)).status, 200);
  assert.equal((await viaProductDemo(fakeDidit(150).env)).status, 429);
});

test("0 closes the demo without a call to Didit", async (t) => {
  withSetting(t, "0");
  const api = fakeDidit(0);

  assert.equal((await viaProductDemo(api.env)).status, 429);
  assert.equal(api.calls.length, 0);
});

test("without the setting it only counts: nobody is refused, and the log says what would have been", async (t) => {
  withSetting(t, "");
  const { mock: log } = t.mock.method(console, "warn", () => {});
  const unreadable = () => Response.json({ detail: "x" }, { status: 403 });

  assert.equal((await viaProductDemo(fakeDidit(19).env)).status, 200);
  assert.equal(log.callCount(), 0);
  assert.equal((await viaProductDemo(fakeDidit(20).env)).status, 200);
  assert.equal((await viaCatalogue(fakeDidit(20).env)).status, 200);
  assert.equal((await viaProductDemo(fakeDidit(0, unreadable).env)).status, 200);
  assert.equal((await viaCatalogue(fakeDidit(0).env, SESSION)).status, 200);
  assert.deepEqual(
    log.calls.map((call) => call.arguments),
    [
      ["multi_factor_limit used_up refused=no"],
      ["multi_factor_limit used_up refused=no"],
      ["multi_factor_limit unreadable status=403 refused=no"],
      ["catalogue_workflow_not_listed"],
    ],
  );
});

test("a setting that is not a whole number is the default", () => {
  for (const value of [undefined, "", " ", "abc", "-1", "2.5", "1e3", "99999999"])
    assert.equal(dailyStarts(value), 20, String(value));
  assert.equal(dailyStarts(" 40 "), 40);
});

test("when today's sessions cannot be read, the start is refused", async () => {
  const unreadable = [
    () => Response.json({ detail: "x" }, { status: 500 }),
    () => Response.json({ detail: "x" }, { status: 429 }),
    () => new Response("<html>", { status: 200 }),
    () => Response.json({ count: 0 }),
    () => {
      throw new Error("timeout");
    },
  ];

  for (const list of unreadable) {
    const api = fakeDidit(0, list);
    const answer = await viaProductDemo(api.env);

    assert.equal(answer.status, 503);
    assert.deepEqual(answer.body, { error: SENTENCE });
    assert.equal(api.posts(), 0);
  }
});

test("the workflow's id in capitals meets the same limit", async () => {
  assert.equal((await viaCatalogue(fakeDidit(20).env, WORKFLOW.toUpperCase())).status, 429);
});

test("an id no page of the site starts is refused before Didit is asked and stays out of logs", async (t) => {
  const { mock: log } = t.mock.method(console, "warn", () => {});
  // The API reads every one of the first six as this workflow; the last could be a version's own id.
  const ids = [
    `uuid:${WORKFLOW}`,
    `urn:uuid:${WORKFLOW}`,
    `{${WORKFLOW}}`,
    WORKFLOW.replaceAll("-", ""),
    WORKFLOW.replace("4", "\uff14"),
    [WORKFLOW],
    SESSION,
  ];

  for (const id of ids) {
    const api = fakeDidit(0);
    const answer = await viaCatalogue(api.env, id);

    assert.equal(answer.status, 400, String(id));
    assert.deepEqual(answer.body, { error: "Invalid workflow_id." });
    assert.equal(api.calls.length, 0, String(id));
  }
  assert.deepEqual(log.calls.map((call) => call.arguments), ids.map(() => ["catalogue_workflow_not_listed"]));
});

test("every workflow a page starts through /api/verification is accepted", async () => {
  const listed = DEMOS.map((entry) => entry.workflowId).filter((id) => id && id !== WORKFLOW);

  for (const id of [...listed, ACCS_ESTIMATION_WORKFLOW_ID, ACCS_VERIFICATION_WORKFLOW_ID, IBETA_WORKFLOW_ID])
    assert.equal((await viaCatalogue(fakeDidit(0).env, id)).status, 200, id);
});

test("every other workflow starts without a count", async () => {
  const api = fakeDidit(500);

  assert.equal((await viaCatalogue(api.env, OTHER)).status, 200);
  assert.deepEqual(api.calls.map((call) => call.method), ["POST"]);
});

test("both catalogues launch the workflow the budget guards, and the build passes the setting on", () => {
  assert.equal(demo.workflow, WORKFLOW);
  assert.equal(DEMOS.filter((entry) => entry.workflowId === WORKFLOW).length, 1);
  // Amplify hands the server only the variables the build writes to .env.
  assert.match(readFileSync("amplify.yml", "utf8"), /grep -e MULTI_FACTOR_DAILY_STARTS >> \.env/);
});
