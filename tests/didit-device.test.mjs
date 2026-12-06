import assert from "node:assert/strict";
import test from "node:test";

import { getDeviceFingerprintPayload } from "@didit-protocol/signals";

import { readDevice } from "../lib/didit/browser.ts";

test("readDevice preserves details from the installed Signals SDK without an automation verdict", async (t) => {
  const storage = new Map();

  t.mock.method(navigator, "userAgent", () => "Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0.0.0", { getter: true });
  const browserGlobals = {
    window: {},
    document: { cookie: "" },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  };
  for (const [key, value] of Object.entries(browserGlobals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }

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
