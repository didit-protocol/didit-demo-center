// How often one visitor address may start a demo that runs a real check.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, globSync } from "node:fs";

await import("./helpers/register.mjs");

process.env.API_KEY = "test-api-key";
process.env.NEXT_PUBLIC_IS_STAGING = "true";

const { NextRequest } = await import("next/server");
const { createLimiter } = await import("../lib/visitor-limit.ts");
const verification = await import("../app/api/verification/route.ts");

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
  assert.match((await refused.json()).error, /Wait a few minutes/);
  assert.equal(calls, 10);
});

test("every route that starts a verification or a bank connection is limited", () => {
  const starts =
    /sessions\.create\(|createCatalogueSession\(|createCaptchaSession\(|startSession\(|handleStartKyb\(|createBankSession\(|createBankLink\(/;
  const routes = globSync("app/api/**/route.ts").filter((file) => starts.test(readFileSync(file, "utf8")));

  assert.equal(routes.length, 10, routes.join("\n"));
  for (const file of routes) {
    const source = readFileSync(file, "utf8");
    const check = source.indexOf("tooManyStarts(");

    assert.ok(check > 0 && check < source.search(starts), `${file} starts one without the limit`);
  }
});
