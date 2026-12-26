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

test("a trusted CloudFront viewer keeps one limit across ports and rotating proxies", async (t) => {
  const previous = process.env.DIDIT_AGE_TRUST_CLOUDFRONT;
  t.after(() => {
    if (previous === undefined) delete process.env.DIDIT_AGE_TRUST_CLOUDFRONT;
    else process.env.DIDIT_AGE_TRUST_CLOUDFRONT = previous;
  });
  process.env.DIDIT_AGE_TRUST_CLOUDFRONT = "true";
  process.env.DIDIT_AGE_API_KEY = "test-age-key";
  let calls = 0;
  upstream = async () => {
    calls++;
    return Response.json({ age_estimation: { status: "Approved", score: 99, age_estimation: 25 } });
  };
  const attempt = (viewer, i) => POST(request(undefined, {
    "cloudfront-viewer-address": `${viewer}:${40000 + i}`,
    "x-forwarded-for": `192.0.2.${i}, ${viewer}, 203.0.113.${i}, 10.0.0.1`,
    "x-real-ip": `192.0.2.${i}`,
  }));
  for (let i = 1; i <= 10; i++) {
    await expectResponse(await attempt("198.51.100.1", i), 200, { age: 25 });
  }
  await expectResponse(await attempt("198.51.100.1", 11), 429, { code: "ERR_RATE_LIMITED" });
  await expectResponse(await attempt("198.51.100.2", 1), 200, { age: 25 });
  assert.equal(calls, 11);
});

test("only trust a single viewer endpoint on configured origins", async (t) => {
  const { clientAddress } = await import("../app/api/demo/age/client-address.ts");
  const previous = process.env.DIDIT_AGE_TRUST_CLOUDFRONT;
  t.after(() => {
    if (previous === undefined) delete process.env.DIDIT_AGE_TRUST_CLOUDFRONT;
    else process.env.DIDIT_AGE_TRUST_CLOUDFRONT = previous;
  });
  const address = (value) => clientAddress(request(undefined, { "cloudfront-viewer-address": value }));
  delete process.env.DIDIT_AGE_TRUST_CLOUDFRONT;
  assert.equal(address("192.0.2.1:1234"), "8.8.8.8");
  process.env.DIDIT_AGE_TRUST_CLOUDFRONT = "true";
  assert.equal(address("[2001:db8::1]:443"), "2001:db8::1");
  assert.equal(address("2001:db8::1:443"), "2001:db8::1");
  for (const value of ["", "192.0.2.1", "10.0.0.1:443", "192.0.2.1:70000", "192.0.2.1:443, 192.0.2.2:443"]) {
    assert.equal(address(value), "unknown");
  }
});
