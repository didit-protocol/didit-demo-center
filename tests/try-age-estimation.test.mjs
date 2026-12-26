import test from "node:test";
import assert from "node:assert/strict";

await import("./helpers/register.mjs");

const originalAgeKey = process.env.DIDIT_AGE_API_KEY;
const originalKey = process.env.API_KEY;
const originalFetch = globalThis.fetch;
// Never allow a real credential or network request in these tests.
delete process.env.DIDIT_AGE_API_KEY;
delete process.env.API_KEY;
let upstream = () => { throw new Error("Unexpected upstream call"); };
globalThis.fetch = (...args) => upstream(...args);
const { GET, POST } = await import("../app/api/demo/age/route.ts");
const { diditUrls } = await import("../lib/didit/config.ts");

function request(body = new Uint8Array([0xff, 0xd8, 0xff, 0x01]), headers = {}) {
  return new Request("https://demos.example/api/demo/age", {
    method: "POST",
    headers: {
      origin: "https://demos.example",
      "content-type": "image/jpeg",
      "x-forwarded-for": "8.8.8.8",
      ...headers,
    },
    body,
    ...(body instanceof ReadableStream ? { duplex: "half" } : {}),
  });
}

async function expectResponse(response, status, body) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), body);
}

test.after(() => {
  globalThis.fetch = originalFetch;
  if (originalAgeKey === undefined) delete process.env.DIDIT_AGE_API_KEY;
  else process.env.DIDIT_AGE_API_KEY = originalAgeKey;
  if (originalKey === undefined) delete process.env.API_KEY;
  else process.env.API_KEY = originalKey;
});

test("configuration and request protections reject before contacting Didit", async () => {
  await expectResponse(GET(), 503, { ready: false });
  await expectResponse(await POST(request()), 503, { code: "ERR_NOT_CONFIGURED" });
  process.env.API_KEY = "test-fallback";
  await expectResponse(GET(), 200, { ready: true });
  process.env.DIDIT_AGE_API_KEY = "test-age-key";
  await expectResponse(await POST(request(undefined, { origin: "https://other.example" })), 403, { code: "ERR_ORIGIN" });
  await expectResponse(await POST(request(undefined, { "sec-fetch-site": "cross-site" })), 403, { code: "ERR_ORIGIN" });
  await expectResponse(await POST(request(undefined, { "content-type": "image/png" })), 415, { code: "ERR_MEDIA_TYPE" });
  await expectResponse(await POST(request(undefined, { "content-length": "2097153" })), 413, { code: "ERR_TOO_LARGE" });
  // Next normalizes the request URL to localhost for a 127.0.0.1 preview.
  const local = (origin) => new Request("http://localhost:3000/api/demo/age", {
    method: "POST",
    headers: { origin, host: "127.0.0.1:3000", "content-type": "text/plain" },
  });
  await expectResponse(await POST(local("http://127.0.0.1:3000")), 415, { code: "ERR_MEDIA_TYPE" });
  await expectResponse(await POST(local("http://127.0.0.1:3218")), 403, { code: "ERR_ORIGIN" });
  const oversized = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(2097153));
      controller.close();
    },
  });
  await expectResponse(await POST(request(oversized)), 413, { code: "ERR_TOO_LARGE" });
  await expectResponse(await POST(request(new Uint8Array([1, 2, 3]))), 422, { code: "ERR_SELFIE" });
});

test("upstream receives a non-persisted JPEG request and only age is returned", async () => {
  process.env.DIDIT_AGE_API_KEY = "test-age-key";
  let calls = 0;
  upstream = async (url, options) => {
    calls++;
    assert.equal(url, `${diditUrls.api}/v3/age-estimation/`);
    assert.equal(options.headers["x-api-key"], "test-age-key");
    assert.equal(options.cache, "no-store");
    assert.equal(new Headers(options.headers).has("content-type"), false);
    assert.equal(options.method, "POST");
    assert.equal(options.body.get("save_api_request"), "false");
    assert.equal(options.body.get("face_liveness_score_decline_threshold"), "30");
    assert.equal(options.body.get("age_estimation_decline_threshold"), "0");
    const image = options.body.get("user_image");
    assert.equal(image.type, "image/jpeg");
    assert.deepEqual([...new Uint8Array(await image.arrayBuffer())], [0xff, 0xd8, 0xff, 1]);
    return Response.json({ age_estimation: { status: "Approved", score: 99, age_estimation: 28.7 }, sensitive: "omit" });
  };
  await expectResponse(await POST(request(undefined, { "x-forwarded-for": "8.8.4.4" })), 200, { age: 29 });
  assert.equal(calls, 1);
});

test("rejects invalid results and maps upstream errors", async () => {
  process.env.DIDIT_AGE_API_KEY = "test-age-key";
  let index = 0;
  const fresh = () => request(undefined, { "x-forwarded-for": `1.1.1.${++index}` });
  for (const result of [
    null,
    { status: "Declined", score: 99, age_estimation: 25 },
    { status: "Approved", score: 30, age_estimation: 25 },
    { status: "Approved", score: "99", age_estimation: 25 },
    { status: "Approved", score: 99, age_estimation: -1 },
    { status: "Approved", score: 99, age_estimation: 121 },
    { status: "Approved", score: 99, age_estimation: "25" },
  ]) {
    upstream = async () => Response.json({ age_estimation: result });
    await expectResponse(await POST(fresh()), 422, { code: "ERR_SELFIE" });
  }
  for (const [status, expected, code] of [
    [400, 422, "ERR_SELFIE"], [422, 422, "ERR_SELFIE"],
    [429, 429, "ERR_RATE_LIMITED"], [500, 502, "ERR_UPSTREAM"],
  ]) {
    upstream = async () => new Response(null, { status });
    await expectResponse(await POST(fresh()), expected, { code });
  }
  upstream = async () => { throw new Error("offline"); };
  await expectResponse(await POST(fresh()), 502, { code: "ERR_UPSTREAM" });
});

test("limits repeated requests from the same client", async () => {
  process.env.DIDIT_AGE_API_KEY = "test-age-key";
  upstream = async () => Response.json({ age_estimation: { status: "Approved", score: 99, age_estimation: 25 } });
  for (let i = 0; i < 10; i++) {
    await expectResponse(await POST(request(undefined, { "x-forwarded-for": "9.9.9.9" })), 200, { age: 25 });
  }
  await expectResponse(await POST(request(undefined, { "x-forwarded-for": "9.9.9.9" })), 429, { code: "ERR_RATE_LIMITED" });
});

const SHAPE = "x-address-shape";
const shapeOf = async (headers) => {
  const response = await POST(request(undefined, { "content-type": "text/plain", ...headers }));
  assert.equal(response.status, 415);
  return response;
};

test("a refused input describes the address headers without any address", async () => {
  process.env.DIDIT_AGE_API_KEY = "test-age-key";
  const logged = [];
  const methods = ["log", "info", "warn", "error", "debug"];
  const originals = methods.map((name) => console[name]);
  methods.forEach((name) => { console[name] = (...args) => logged.push(args); });
  try {
    for (const [xff, viewer, expected] of [
      ["198.51.100.7, 203.0.113.9, 10.0.0.1", "198.51.100.7:46532", "entries=3; xff=public,public,internal; viewer=present; same=1"],
      ["198.51.100.7", undefined, "entries=1; xff=public; viewer=missing; same=none"],
      ["", undefined, "entries=0; xff=none; viewer=missing; same=none"],
      // IPv6, in different spellings, with and without brackets.
      ["2001:db8::7, fd00::1", "2001:0DB8:0:0:0:0:0:7:46532", "entries=2; xff=public,internal; viewer=present; same=1"],
      ["2001:db8::7", "[2001:db8::7]:443", "entries=1; xff=public; viewer=present; same=1"],
      ["::ffff:198.51.100.7", "198.51.100.7:443", "entries=1; xff=public; viewer=present; same=1"],
      // Forged by the visitor.
      ["192.0.2.66, 198.51.100.7, 198.51.100.7", "198.51.100.7:443", "entries=3; xff=public,public,public; viewer=present; same=2,3"],
      ["198.51.100.7", "192.0.2.66:443", "entries=1; xff=public; viewer=present; same=none"],
      ["secret-192.0.2.66, , 198.51.100.7:80", "192.0.2.66:443, 198.51.100.7:443", "entries=3; xff=unreadable,unreadable,unreadable; viewer=malformed; same=none"],
      ["198.51.100.7", "198.51.100.7", "entries=1; xff=public; viewer=malformed; same=none"],
      ["198.51.100.7", "198.51.100.7:70000", "entries=1; xff=public; viewer=malformed; same=none"],
      ["198.51.100.7", "", "entries=1; xff=public; viewer=malformed; same=none"],
      // Only the last ten entries of a long chain are described.
      [[...Array(11).fill("192.0.2.66"), "198.51.100.7"].join(","), "198.51.100.7:443", `entries=12; xff=${Array(10).fill("public").join(",")}; viewer=present; same=12`],
    ]) {
      const response = await shapeOf({ "x-forwarded-for": xff, ...(viewer === undefined ? {} : { "cloudfront-viewer-address": viewer }) });
      assert.equal(response.headers.get(SHAPE), expected);
      const answer = JSON.stringify([...response.headers]) + (await response.text());
      assert.doesNotMatch(answer, /\d+\.\d+|[0-9a-f]*:[0-9a-f]*:|db8|secret|46532/i);
    }
  } finally {
    methods.forEach((name, i) => { console[name] = originals[i]; });
  }
  assert.deepEqual(logged, []);
});

test("only an input refused before a check carries the address shape", async () => {
  process.env.DIDIT_AGE_API_KEY = "test-age-key";
  const from = { "x-forwarded-for": "198.51.100.20" };
  const has = async (response, status, expected) => {
    assert.equal(response.status, status);
    assert.equal(response.headers.has(SHAPE), expected);
  };
  upstream = () => { throw new Error("Unexpected upstream call"); };
  await has(await POST(request(undefined, { ...from, "content-type": "image/png" })), 415, true);
  await has(await POST(request(undefined, { ...from, "content-length": "2097153" })), 413, true);
  await has(await POST(request(new Uint8Array(2097153), from)), 413, true);
  await has(await POST(request(null, from)), 422, true);
  await has(await POST(request(new Uint8Array([1, 2, 3]), from)), 422, true);
  await has(await POST(request(undefined, { ...from, origin: "https://other.example" })), 403, false);
  // Refused by the check itself, then accepted: both reached Didit.
  upstream = async () => new Response(null, { status: 422 });
  await has(await POST(request(undefined, from)), 422, false);
  upstream = async () => Response.json({ age_estimation: { status: "Approved", score: 99, age_estimation: 25 } });
  for (let i = 0; i < 6; i++) await has(await POST(request(undefined, from)), 200, false);
  // Over the limit, with a good and with a wrong image.
  await has(await POST(request(undefined, from)), 429, false);
  await has(await POST(request(new Uint8Array([1, 2, 3]), from)), 429, false);
});
