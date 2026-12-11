// The Bank Verification demo (/bank): what a visitor may ask for, the frame
// address and which frame messages are accepted. Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";

await import("./helpers/register.mjs");

process.env.NEXT_PUBLIC_IS_STAGING = "true";
process.env.API_KEY = "test-api-key";

const config = await import("../lib/bank/config.ts");
const server = await import("../lib/bank/server.ts");
const visitorLib = await import("../lib/bank/visitor.ts");

const ALICE = "a".repeat(32);
const BOB = "b".repeat(32);

const UUID = "6f1c2a9e-4b7d-4c3e-9a10-2b5d8e7f0c11";

test("a link request is validated and mapped to a country code", () => {
  const ok = config.parseLinkRequest({ access: "one_time", country: "ES", end_user_email: "a@b.co" });

  assert.equal(ok.ok, true);
  assert.equal(ok.value.alpha3, "ESP");
  assert.equal(config.parseLinkRequest({}).value.access, "ongoing");
  assert.equal(config.parseLinkRequest({ country: "auto" }).value.alpha3, null);
  assert.equal(config.parseLinkRequest({ access: "forever" }).ok, false);
  assert.equal(config.parseLinkRequest({ country: "ZZ" }).ok, false);
  assert.equal(config.parseLinkRequest({ end_user_email: "nope" }).ok, false);
});

test("a body that is not a JSON object is refused", () => {
  for (const body of [null, [], "x", 3]) assert.equal(config.parseLinkRequest(body).ok, false);
});

test("the visitor cookie is signed and bound to the key", () => {
  const value = visitorLib.visitorCookieValue(ALICE, "key");

  assert.equal(visitorLib.readVisitor(value, "key"), ALICE);
  assert.equal(visitorLib.readVisitor(value, "other-key"), null);
  assert.equal(visitorLib.readVisitor(`${BOB}.${value.split(".")[1]}`, "key"), null);
  assert.equal(visitorLib.readVisitor("garbage", "key"), null);
  assert.equal(visitorLib.readVisitor(undefined, "key"), null);
});

test("the frame address keeps the token in the fragment", () => {
  const url = config.frameAddress({
    origin: "https://verify.didit.me",
    frameId: "frm_abc12345",
    token: "blt_secretsecretsecret",
    parentOrigin: "https://demos.didit.me",
    instanceId: "i-1",
  });

  assert.equal(new URL(url).search, "");
  assert.match(new URL(url).hash, /t=blt_secretsecretsecret/);
  assert.equal(new URL(url).pathname, "/bank/frame/frm_abc12345");
});

test("only well-formed frame messages are read", () => {
  const msg = (name, data, v = 1) => ({ type: `didit:bank_link:${name}`, v, data });

  assert.deepEqual(config.parseFrameMessage(msg("success", { link_id: "l1", connection_id: "c1" })), {
    kind: "success",
    linkId: "l1",
    connectionId: "c1",
  });
  assert.deepEqual(config.parseFrameMessage(msg("exit", { reason: "cancelled" })), { kind: "exit", reason: "cancelled" });
  assert.equal(config.parseFrameMessage(msg("success", {}, 2)), null);
  assert.equal(config.parseFrameMessage({ type: "other" }), null);
  assert.equal(config.parseFrameMessage("x"), null);
});

function recorder(answer) {
  const calls = [];
  const env = {
    apiBase: "https://api.test",
    apiKey: "k-123",
    fetch: async (url, init) => {
      calls.push({ url, init });
      const { status, body } = answer(url, init);

      return new Response(JSON.stringify(body), { status });
    },
  };

  return { calls, env };
}

test("creating a link sends the demo's vendor_data and allowed origin, then asks for the frame id", async () => {
  const { calls, env } = recorder((url) =>
    url.endsWith("/v3/bank/links/")
      ? { status: 201, body: { id: UUID, url: "https://verify.test.didit.me/bank/link/x", client_token: "blt_abcdefghijklmnopqrst" } }
      : { status: 200, body: { valid: true, frame_id: "frm_abcdefgh12" } },
  );
  const request = config.parseLinkRequest({ access: "ongoing", country: "GB" }).value;
  const answer = await server.createBankLink(request, "https://demos.didit.me", ALICE, env, () => "abc");
  const sent = JSON.parse(calls[0].init.body);

  assert.equal(answer.status, 200);
  assert.equal(sent.vendor_data, `bank-demo-${ALICE}-abc`);
  assert.equal(sent.end_user.reference, ALICE);
  assert.deepEqual(sent.allowed_origins, ["https://demos.didit.me"]);
  assert.equal(sent.country, "GBR");
  assert.deepEqual(sent.sandbox, { switches: [] });
  assert.equal(calls[0].init.headers["x-api-key"], "k-123");
  assert.equal(calls[1].init.headers["x-api-key"], undefined);
  assert.equal(answer.body.frame_id, "frm_abcdefgh12");
  assert.equal(JSON.stringify(answer.body).includes("k-123"), false);
});

test("a link or connection of another visitor is not readable", async () => {
  const { env } = recorder(() => ({
    status: 200,
    body: { id: UUID, vendor_data: `bank-demo-${ALICE}-1`, environment: "sandbox", connection_id: UUID, institution: {} },
  }));

  assert.equal((await server.readBankLink(UUID, BOB, env)).status, 404);
  assert.equal((await server.readConnection(UUID, BOB, env)).status, 404);
  assert.equal((await server.readBankLink(UUID, null, env)).status, 404);
  assert.equal((await server.readBankLink(UUID, ALICE, env)).status, 200);
  assert.equal((await server.readBankLink("../../v3/users/", ALICE, env)).status, 400);
  assert.equal((await server.readConnection("nope", ALICE, env)).status, 400);
});

test("a live (not sandbox) connection is never shown", async () => {
  const { env } = recorder(() => ({
    status: 200,
    body: { id: UUID, vendor_data: `bank-demo-${ALICE}-1`, environment: "live", institution: {} },
  }));

  assert.equal((await server.readConnection(UUID, ALICE, env)).status, 403);
});

test("a connection is read with its accounts, balances and transactions", async () => {
  const account = "11111111-2222-4333-8444-555555555555";
  const { env } = recorder((url) => {
    if (url.endsWith(`/connections/${UUID}/`)) {
      return { status: 200, body: { id: UUID, vendor_data: `bank-demo-${ALICE}-1`, environment: "sandbox", access: "ongoing", institution: { name: "Test Bank", country: "ESP" } } };
    }
    if (url.endsWith(`/connections/${UUID}/accounts/`)) {
      return { status: 200, body: { items: [{ id: account, type: "current", currency: "EUR", iban_last4: "1234", holder_name: "Ana Perez" }] } };
    }
    if (url.includes("/balances/")) return { status: 200, body: { balances: [{ type: "available", amount: "10.00", currency: "EUR" }] } };

    return { status: 200, body: { items: [{ id: "t1", amount: "-2.50", currency: "EUR", direction: "debit", description: "Coffee", effective_date: "2026-12-01" }] } };
  });
  const answer = await server.readConnection(UUID, ALICE, env);

  assert.equal(answer.status, 200);
  assert.equal(answer.body.accounts[0].holder_name, "Ana Perez");
  assert.equal(answer.body.accounts[0].balances[0].amount, "10.00");
  assert.equal(answer.body.accounts[0].transactions[0].description, "Coffee");
});

test("a failed balance read is marked unavailable, not shown as empty", async () => {
  const account = "11111111-2222-4333-8444-555555555555";
  const { env } = recorder((url) => {
    if (url.endsWith(`/connections/${UUID}/`)) {
      return { status: 200, body: { id: UUID, vendor_data: `bank-demo-${ALICE}-1`, environment: "sandbox", institution: { name: "Test Bank" } } };
    }
    if (url.endsWith("/accounts/")) return { status: 200, body: { items: [{ id: account, type: "current" }] } };

    return { status: 429, body: { detail: "slow down" } };
  });
  const answer = await server.readConnection(UUID, ALICE, env);

  assert.equal(answer.body.accounts[0].balances_unavailable, true);
  assert.equal(answer.body.accounts[0].transactions_unavailable, true);
});

test("a 2xx answer without a body is a 502, never a success", async () => {
  const { env } = recorder(() => ({ status: 200, body: null }));
  const request = config.parseLinkRequest({}).value;

  assert.equal((await server.createBankLink(request, "https://demos.didit.me", ALICE, env)).status, 502);
  assert.equal((await server.readConnection(UUID, ALICE, env)).status, 502);
});

test("a request without a visitor never reaches Didit", async () => {
  const { calls, env } = recorder(() => ({ status: 200, body: {} }));

  for (const read of [server.readBankLink, server.readConnection, server.readBankSession]) {
    assert.equal((await read(UUID, null, env)).status, 404);
  }
  assert.equal(calls.length, 0);
});

test("a malformed balance or transaction list is unavailable, not empty", async () => {
  const account = "11111111-2222-4333-8444-555555555555";
  const { env } = recorder((url) => {
    if (url.endsWith(`/connections/${UUID}/`)) {
      return { status: 200, body: { id: UUID, vendor_data: `bank-demo-${ALICE}-1`, environment: "sandbox", institution: { name: "Test Bank" } } };
    }
    if (url.endsWith("/accounts/")) return { status: 200, body: { items: [{ id: account }] } };

    return { status: 200, body: { unexpected: true } };
  });
  const answer = await server.readConnection(UUID, ALICE, env);

  assert.equal(answer.body.accounts[0].balances_unavailable, true);
  assert.equal(answer.body.accounts[0].transactions_unavailable, true);
});

test("a workflow decision names the connections it produced, for its owner only", async () => {
  const { env } = recorder(() => ({
    status: 200,
    body: { vendor_data: `bank-demo-${ALICE}-9`, status: "Approved", bank_verifications: [{ connection_id: UUID }, { connection_id: "x" }] },
  }));
  const own = await server.readBankSession(UUID, ALICE, env);

  assert.deepEqual(own.body.connection_ids, [UUID]);
  assert.equal((await server.readBankSession(UUID, BOB, env)).status, 404);
});
