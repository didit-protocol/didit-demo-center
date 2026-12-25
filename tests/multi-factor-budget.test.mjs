// The multi-factor demo's daily limit, for all visitors together. Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("./helpers/register.mjs");

process.env.NEXT_PUBLIC_IS_STAGING = "true";
process.env.API_KEY = "test-api-key";
delete process.env.MULTI_FACTOR_DAILY_STARTS;

const { dailyStarts, overDailyBudget } = await import("../lib/multi-factor-budget.ts");
const { MULTI_FACTOR_WORKFLOW_ID: WORKFLOW } = await import("../lib/multi-factor-workflow.ts");
const { startSession } = await import("../lib/product-demos/server.ts");
const { createCatalogueSession } = await import("../lib/didit/catalogue.ts");
const { getProductDemo } = await import("../lib/product-demos/demos.ts");
const { DEMOS } = await import("../lib/demos.ts");

const OTHER = "fd4b5757-478f-426f-8cc0-787ed5ea70c6";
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

        return Response.json({ session_id: OTHER, url: "https://verify.test/x" }, { status: 201 });
      }
      if (list) return list();
      const offset = Number(searchParams.get("offset"));

      return Response.json({
        count: Math.min(started, 100),
        results: started > offset ? [{ session_id: OTHER }] : [],
      });
    },
  };

  return { env, calls, posts: () => calls.filter((call) => call.method === "POST").length };
}

function withSetting(t, value) {
  process.env.MULTI_FACTOR_DAILY_STARTS = value;
  t.after(() => delete process.env.MULTI_FACTOR_DAILY_STARTS);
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

test("it reads this workflow's sessions since midnight UTC", async () => {
  const api = fakeDidit(0);

  assert.equal(await overDailyBudget(WORKFLOW, api.env, new Date("2026-12-25T23:59:59-03:00")), null);
  assert.deepEqual(api.calls, [
    {
      method: "GET",
      pathname: "/v3/sessions/",
      query: { workflow_id: WORKFLOW, date_from: "2026-12-26", limit: "1", offset: "19" },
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

test("another spelling of the workflow id is still the multi-factor workflow", async () => {
  for (const id of [WORKFLOW.toUpperCase(), WORKFLOW.replaceAll("-", ""), `{${WORKFLOW}}`, `urn:uuid:${WORKFLOW}`, [WORKFLOW]])
    assert.equal((await viaCatalogue(fakeDidit(20).env, id)).status, 429, String(id));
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
