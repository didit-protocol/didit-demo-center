import assert from "node:assert/strict";
import test from "node:test";

import { getDeviceFingerprintPayload } from "@didit-protocol/signals";

import { readDevice } from "../lib/didit/browser.ts";

test("readDevice preserves details from the installed Signals SDK without an automation verdict", async (t) => {
  const storage = new Map();

  t.mock.method(navigator, "userAgent", () => "Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0.0.0", { getter: true });
  t.mock.property(globalThis, "localStorage", {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  });

  const restore = [];
  for (const [key, value] of Object.entries({ window: {}, document: { cookie: "" } })) {
    Object.defineProperty(globalThis, key, { value, configurable: true });
    restore.push(key);
  }
  t.after(() => restore.forEach((key) => delete globalThis[key]));

  const summary = await readDevice();
  const payload = await getDeviceFingerprintPayload();

  assert.ok(payload);
  assert.equal("bot" in payload, false);
  assert.deepEqual(summary, {
    persistentId: payload.persistentId,
    firstVisit: true,
    browser: "Chrome",
    os: "Linux",
  });
  assert.deepEqual(await readDevice(), { ...summary, firstVisit: false });
});

test("readDevice still returns null when the SDK cannot produce a fingerprint", async () => {
  assert.equal(await getDeviceFingerprintPayload(), null);
  assert.equal(await readDevice(), null);
});
