// How often one visitor address may start a demo that runs a real check.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, globSync } from "node:fs";

await import("./helpers/register.mjs");

process.env.API_KEY = "test-api-key";
process.env.NEXT_PUBLIC_IS_STAGING = "true";

const { NextRequest } = await import("next/server");
const { createLimiter, startLimit } = await import("../lib/visitor-limit.ts");
const verification = await import("../app/api/verification/route.ts");
const captcha = await import("../app/api/didit-captcha/session/route.ts");
const productDemo = await import("../app/api/product-demos/[id]/session/route.ts");
const { handleStartKyb } = await import("../lib/marketplace/server.ts");
const { createBankSession } = await import("../lib/bank/server.ts");
const { startSession } = await import("../lib/product-demos/server.ts");
const { PRODUCT_DEMOS } = await import("../lib/product-demos/demos.ts");
const { RECORDED, fakeApi, fixture, makeEnv, seller, stateWith } = await import("./marketplace-helpers.mjs");

const from = (address) =>
  new Request("http://localhost:3000/", { headers: address ? { "x-forwarded-for": address } : {} });

let calls = 0;

globalThis.fetch = async () => {
  calls += 1;

  return Response.json({ session_id: "11111111-2222-3333-4444-555555555555", url: "https://verify.didit.me/x" });
};

test("each window refuses by itself and says how long to wait", () => {
  const take = createLimiter([{ ms: 60_000, max: 2 }, { ms: 3_600_000, max: 3 }]);
  const visitor = from("9.9.9.9");

  assert.equal(take(visitor, 0), 0);
  assert.equal(take(visitor, 1_000), 0);
  assert.equal(take(visitor, 2_000), 58, "the minute frees with its oldest call");
  assert.equal(take(visitor, 60_000), 0, "a refused call was not counted");
  assert.equal(take(visitor, 200_000), 3_400, "now the hour is used up");
  assert.equal(take(visitor, 3_600_000), 0);
});

test("with both windows used up the wait is the longer one", () => {
  const take = createLimiter([{ ms: 60_000, max: 10 }, { ms: 3_600_000, max: 100 }]);
  const visitor = from("9.9.9.9");

  for (let minute = 0; minute < 10; minute++)
    for (let i = 0; i < 10; i++) assert.equal(take(visitor, minute * 60_000), 0);
  const wait = take(visitor, 9 * 60_000);

  assert.equal(wait, 3_060);
  assert.equal(take(visitor, 9 * 60_000 + wait * 1000), 0, "following the advice works");
});

test("a visitor is kept as a hash and forgotten after the longest window", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const attempts = new Map();
  const take = createLimiter([{ ms: 60_000, max: 1 }], attempts);

  assert.equal(take(from("9.9.9.9")), 0);
  assert.equal(attempts.size, 1);
  assert.doesNotMatch([...attempts.keys()].join(), /9\.9\.9\.9/);
  t.mock.timers.tick(30_000);
  assert.equal(take(from("8.8.8.8")), 0);
  t.mock.timers.tick(30_000);
  assert.equal(attempts.size, 1, "the first is gone, the second is not");
  t.mock.timers.tick(60_000);
  assert.equal(attempts.size, 0);
});

test("one address never uses up another's, and a made-up leading hop changes nothing", () => {
  const take = createLimiter([{ ms: 60_000, max: 1 }]);

  assert.equal(take(from("9.9.9.9"), 0), 0);
  assert.equal(take(from("8.8.8.8"), 0), 0);
  assert.ok(take(from("1.2.3.4, 9.9.9.9"), 0) > 0);
});

test("the eleventh verification in a minute is refused before Didit is called", async () => {
  const start = () =>
    verification.POST(
      new NextRequest("http://localhost:3000/api/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "9.9.9.9" },
        body: JSON.stringify({ workflow_id: "w", callback: "https://demos.didit.me/" }),
      }),
    );

  for (let i = 0; i < 10; i++) assert.equal((await start()).status, 200);
  assert.equal(calls, 10);
  const refused = await start();

  assert.equal(refused.status, 429);
  assert.ok(Number(refused.headers.get("retry-after")) > 0);
  assert.equal(
    (await refused.json()).error,
    "Too many demos were started from your network. Try again in 1 minute.",
  );
  assert.equal(calls, 10);
});

test("a refused form uses up no start", async () => {
  const post = (path, address, body) =>
    new NextRequest(`http://localhost:3000${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": address },
      body: JSON.stringify(body),
    });
  const photoDemo = PRODUCT_DEMOS.find((demo) => demo.mode === "live" && demo.requiresPortrait);
  const context = { params: Promise.resolve({ id: photoDemo.id }) };
  const portrait = "data:image/png;base64,aGVsbG8=";
  const cases = [
    ["9.0.0.1", (address, ok) => verification.POST(post("/api/verification", address, ok ? { workflow_id: "w", callback: "/x" } : {}))],
    ["9.0.0.2", (address, ok) => captcha.POST(post("/api/didit-captcha/session", address, ok ? { email: "a@b.co" } : {}))],
    ["9.0.0.3", (address, ok) => productDemo.POST(post("/api/product-demos/x/session", address, ok ? { portrait } : {}), context)],
  ];

  for (const [address, start] of cases) {
    for (let i = 0; i < 11; i++) assert.equal((await start(address, false)).status, 400, address);
    assert.equal((await start(address, true)).status, 200, address);
  }
});

test("a demo without a published workflow uses up no start", async () => {
  const demo = PRODUCT_DEMOS.find((entry) => entry.mode === "live");
  const answer = await startSession({ ...demo, workflow: "" }, "v", {}, undefined, () => assert.fail("counted"));

  assert.equal(answer.status, 409);
});

test("an open business verification is resumed at the limit, a new one is refused", async () => {
  const sid = "7a2d0c4e-1b3f-4e5a-8c6d-9e0f1a2b3c4d";
  const api = fakeApi({
    [`GET /v3/session/${sid}/decision/`]: [
      200,
      { ...fixture("kyb-decision-docs-example"), session_id: sid, status: "In Progress" },
    ],
  });
  const usedUp = startLimit(from("9.0.0.4"));

  for (let i = 0; i < 10; i++) assert.equal(usedUp(), null);
  const start = (shop) =>
    handleStartKyb(makeEnv({ fetch: api.fetch }), stateWith({ sellers: [shop] }), RECORDED.firstShop, {
      origin: null,
      fallbackOrigin: "https://demos.staging.didit.me",
      language: "en",
      admit: usedUp,
    });
  const resumed = await start(seller(RECORDED.firstShop, { sid }));

  assert.equal(resumed.status, 200);
  assert.equal(resumed.body.resumed, true);
  const refused = await start(seller(RECORDED.firstShop));

  assert.equal(refused.status, 429);
  assert.ok(Number(refused.headers["Retry-After"]) > 0);
  assert.ok(!api.calls.some((call) => call.method === "POST"));
});

test("a bank check that may not start here uses up no start", async () => {
  const env = { apiBase: "https://api.test", apiKey: "k", fetch: async () => Response.json({}, { status: 503 }) };
  const answer = await createBankSession("https://demos.didit.me", "w", "v", env, () => "id", () => assert.fail("counted"));

  assert.ok(answer.status >= 400 && answer.status !== 429);
});

test("every route that starts a verification or a bank connection is limited", () => {
  const starts =
    /sessions\.create\(|createCatalogueSession\(|createCaptchaSession\(|startSession\(|handleStartKyb\(|createBankSession\(|createBankLink\(/;
  const routes = globSync("app/api/**/route.ts").filter((file) => starts.test(readFileSync(file, "utf8")));

  assert.equal(routes.length, 10, routes.join("\n"));
  for (const file of routes) {
    const source = readFileSync(file, "utf8");
    // Either the route counts right before it starts one, or it hands the limit to the handler that does.
    const [call] = source.slice(source.search(starts)).split(";", 1);
    const check = source.indexOf("tooManyStarts(");

    assert.ok(
      call.includes("startLimit(") || (check > 0 && check < source.search(starts)),
      `${file} starts one without the limit`,
    );
  }
});
