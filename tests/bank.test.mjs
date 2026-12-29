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
    connectionIds: ["c1"],
  });
  assert.deepEqual(config.parseFrameMessage(msg("exit", { reason: "cancelled" })), { kind: "exit", reason: "cancelled" });
  assert.equal(config.parseFrameMessage(msg("success", {}, 2)), null);
  assert.equal(config.parseFrameMessage({ type: "other" }), null);
  assert.equal(config.parseFrameMessage("x"), null);
});

function recorder(answer, key = "k-123") {
  const calls = [];
  const env = {
    apiBase: "https://api.test",
    apiKey: key,
    fetch: async (url, init) => {
      calls.push({ url, init });
      const { status, body } = answer(url, init);

      return new Response(status === 204 ? null : JSON.stringify(body), { status });
    },
  };

  return { calls, env };
}

test("creating a link sends the demo's vendor_data and allowed origin, then asks for the frame id", async () => {
  const { calls, env } = recorder((url) =>
    url.endsWith("/v3/bank/links/")
      ? { status: 201, body: { id: UUID, url: "https://verify.staging.didit.me/bank/link/abcdefgh12345", client_token: "blt_abcdefghijklmnopqrst" } }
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
  assert.deepEqual(sent.data, ["accounts", "balances", "transactions"]);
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
      return { status: 200, body: { items: [{ id: account, type: "current", currency: "EUR", identifiers: { iban: "ES9121000418450200051332" }, holder_name: "Ana Perez" }] } };
    }
    if (url.includes("/balances/")) return { status: 200, body: { balances: [{ type: "available", amount: "10.00", currency: "EUR" }] } };

    return { status: 200, body: { items: [{ id: "t1", amount: "-2.50", currency: "EUR", direction: "debit", description: "Coffee", effective_date: "2026-12-01" }] } };
  });
  const answer = await server.readConnection(UUID, ALICE, env);

  assert.equal(answer.status, 200);
  assert.equal(answer.body.accounts[0].holder_name, "Ana Perez");
  assert.equal(answer.body.accounts[0].iban_last4, "1332");
  assert.equal(JSON.stringify(answer.body).includes("ES9121000418450200051332"), false);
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

const decision = (steps, status = "Approved") => ({
  status: 200,
  body: { vendor_data: `bank-demo-${ALICE}-9`, status, bank_verifications: steps },
});

test("a workflow decision is summarised from the documented bank_verifications shape, for its owner only", async () => {
  const { env } = recorder(() =>
    decision([
      {
        node_id: "feature_bank_verification",
        status: "Approved",
        method: "open_banking",
        ownership: { result: "match", method: "exact" },
        connection: { institution_name: "Test Bank" },
        account: { iban_masked: "ES91 **** 1332" },
        financial_data: { balances: null, transactions: null, income: { monthly: 1 }, not_collected: ["transactions"] },
      },
    ]),
  );
  const own = await server.readBankSession(UUID, ALICE, env);
  const step = own.body.steps[0];

  assert.equal(own.body.terminal, true);
  assert.equal(step.method, "open_banking");
  assert.equal(step.ownership_result, "match");
  assert.equal(step.institution, "Test Bank");
  assert.equal(step.account, "ES91 **** 1332");
  assert.deepEqual(step.collected, ["income"]);
  assert.deepEqual(step.not_collected, ["transactions"]);
  assert.equal((await server.readBankSession(UUID, BOB, env)).status, 404);
});

test("a terminal workflow with no bank step, and one with two, are both answered", async () => {
  const none = recorder(() => decision([], "Declined"));
  const two = recorder(() => decision([{ status: "Approved", method: "account_lookup" }, { status: "Declined", method: "open_banking" }]));
  const running = recorder(() => decision([], "In Progress"));

  const a = await server.readBankSession(UUID, ALICE, none.env);
  const b = await server.readBankSession(UUID, ALICE, two.env);
  const c = await server.readBankSession(UUID, ALICE, running.env);

  assert.equal(a.status, 200);
  assert.deepEqual([a.body.terminal, a.body.steps.length], [true, 0]);
  assert.equal(b.body.steps.length, 2);
  assert.deepEqual([c.body.terminal, c.body.steps.length], [false, 0]);
});

const sandboxAnswer = (url) =>
  url.endsWith("/v3/bank/links/")
    ? { status: 201, body: { id: UUID, url: "https://verify.staging.didit.me/bank/link/abcdefgh12345" } }
    : url.endsWith("/cancel/")
      ? { status: 200, body: {} }
      : { status: 200, body: { session_id: UUID, url: "https://verify.didit.me/x" } };

test("the sandbox check is per credential, sends no Bank Link registration and never caches a doubt", async () => {
  const sandbox = recorder(sandboxAnswer, "sandbox-key");
  const created = await server.createBankSession("https://demos.didit.me", UUID, ALICE, sandbox.env, () => "abc");
  const probe = JSON.parse(sandbox.calls[0].init.body);

  assert.equal(created.status, 200);
  assert.equal("redirect_url" in probe, false);
  assert.equal("allowed_origins" in probe, false);
  assert.deepEqual(probe.sandbox, { switches: [] });

  // A live key in the same process is verified on its own, not waved through.
  const live = recorder(
    (url) => (url.endsWith("/v3/bank/links/") ? { status: 400, body: { code: "invalid_request", field: "sandbox", message: "The request is not valid." } } : sandboxAnswer(url)),
    "live-key",
  );
  const refused = await server.createBankSession("https://demos.didit.me", UUID, ALICE, live.env, () => "abc");

  assert.equal(refused.status, 403);
  assert.equal(live.calls.some((call) => call.url.endsWith("/v3/session/")), false);

  // A configuration or upstream error is not "live": it is asked again.
  const broken = recorder(() => ({ status: 500, body: { detail: "boom" } }), "other-key");
  const unknown = await server.createBankSession("https://demos.didit.me", UUID, ALICE, broken.env, () => "abc");

  assert.equal(unknown.status, 503);
  assert.equal(broken.calls.some((call) => call.url.endsWith("/v3/session/")), false);
});

test("an empty or ambiguous probe answer never approves or refuses a workflow", async () => {
  for (const [key, answer] of [
    ["empty-204", { status: 204, body: null }],
    ["no-url", { status: 201, body: { id: UUID } }],
    ["blank-url", { status: 201, body: { id: UUID, url: " " } }],
    ["docs-url", { status: 201, body: { id: UUID, url: "https://docs.didit.me/" } }],
    ["retryable", { status: 400, body: { code: "invalid_request", field: "sandbox", message: "The request is not valid.", retry_after: 2 } }],
    ["docs-bank-path", { status: 201, body: { id: UUID, url: "https://docs.didit.me/bank/link/integration/overview" } }],
    ["extra-detail", { status: 400, body: { code: "invalid_request", field: "sandbox", message: "The request is not valid.", detail: "Invalid switch." } }],
    ["bad-switch", { status: 400, body: { code: "invalid_request", field: "sandbox", message: "Invalid choice for switches." } }],
    ["other-400", { status: 400, body: { code: "invalid_request", field: "redirect_url" } }],
    ["sandbox-word", { status: 400, body: { detail: "sandbox is mentioned here" } }],
  ]) {
    const run = recorder((url) => (url.endsWith("/v3/bank/links/") ? answer : sandboxAnswer(url)), key);
    const result = await server.createBankSession("https://demos.didit.me", UUID, ALICE, run.env, () => "abc");

    assert.equal(result.status, 503, key);
    assert.equal(run.calls.some((call) => call.url.endsWith("/v3/session/")), false, key);
  }
});

test("a frame lookup that could not be made is a 503, a refused code is a 410", async () => {
  const down = recorder(() => ({ status: 503, body: {} }));
  const gone = recorder(() => ({ status: 200, body: { valid: false, frame_id: null, allowed_origins: [] } }));

  const refused = recorder(() => ({ status: 410, body: {} }));

  assert.equal((await server.frameForResume("rsc_abcdefgh.ijklmnop", refused.env)).status, 410);
  assert.equal((await server.frameForResume("rsc_abcdefgh.ijklmnop", down.env)).status, 503);
  assert.equal((await server.frameForResume("rsc_abcdefgh.ijklmnop", gone.env)).status, 410);
});

test("only the explicit final statuses are terminal", async () => {
  for (const [status, terminal] of [["Resubmitted", false], ["Awaiting User", false], ["In Progress", false], ["In Review", true], ["Kyc Expired", true]]) {
    const run = recorder(() => decision([{ status: "Approved", method: "open_banking" }], status));

    assert.equal((await server.readBankSession(UUID, ALICE, run.env)).body.terminal, terminal, status);
  }
});

test("a resumed frame carries the code, never the token", () => {
  const url = new URL(
    config.frameAddress({ origin: "https://verify.didit.me", frameId: "frm_abc12345", resumeCode: "rsc_x.y", parentOrigin: "https://demos.didit.me", instanceId: "i-1" }),
  );

  assert.match(url.hash, /resume_code=rsc_x\.y/);
  assert.match(url.hash, /resume=1/);
  assert.equal(url.hash.includes("t="), false);
});

test("a resume code is checked before the frame policy is asked", async () => {
  const { calls, env } = recorder(() => ({ status: 200, body: { valid: true, frame_id: "frm_abcdefgh12" } }));

  assert.equal((await server.frameForResume("../../x", env)).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await server.frameForResume("rsc_abcdefgh.ijklmnop", env)).body.frame_id, "frm_abcdefgh12");
});

test("the bank window handoff is read from the frame's messages", () => {
  const msg = (name, data) => ({ type: `didit:bank_link:${name}`, v: 1, data });

  assert.deepEqual(config.parseFrameMessage(msg("open_bank", { request_id: "r1" })), { kind: "open_bank", requestId: "r1" });
  assert.deepEqual(config.parseFrameMessage(msg("bank_url", { request_id: "r1", url: "https://bank.example/x" })), {
    kind: "bank_url",
    requestId: "r1",
    url: "https://bank.example/x",
  });
  assert.equal(config.parseFrameMessage(msg("bank_url", { request_id: "r1", url: "javascript:alert(1)" })).kind, "other");
  assert.equal(config.parseFrameMessage(msg("bank_url", { request_id: "r1", url: "http://bank.example" })).kind, "other");
  assert.equal(config.parseFrameMessage(msg("redirect_request", { request_id: "r1", resume_code: "rsc_0b9c4f1e6a2d4e8b9f317c5d2e1a8b40.7Hq3Zx9Wd2Lm5Tn8Vc1Ks4Pa6Rb0Uv3" })).resumeCode.startsWith("rsc_"), true);
  assert.equal(config.parseFrameMessage(msg("redirect_request", { request_id: "r1", resume_code: "nope" })).resumeCode, null);
  assert.deepEqual(config.parseFrameMessage(msg("success", { link_id: "l", connection_ids: ["c1", "c2"] })).connectionIds, ["c1", "c2"]);

  const reply = config.popupStateMessage("r1", "blocked");

  assert.deepEqual(reply.data, { request_id: "r1", state: "blocked" });
  assert.equal(reply.type, "didit:bank_link:popup_state");

  const address = new URL(
    config.resumeAddress({ origin: "https://verify.didit.me", resumeCode: "rsc_x", instanceId: "i-1", returnTo: "https://demos.didit.me/bank" }),
  );

  assert.equal(address.pathname, "/bank/link/");
  assert.equal(address.search, "");
  assert.match(address.hash, /resume_code=rsc_x/);
});

test("only events a redeeming frame sends count as progress", () => {
  const msg = (name) => ({ type: `didit:bank_link:${name}`, v: 1, data: {} });

  assert.equal(config.parseFrameMessage(msg("consent_shown")).kind, "progress");
  assert.equal(config.parseFrameMessage(msg("opened")).kind, "progress");
  assert.equal(config.parseFrameMessage({ type: "didit:ready" }).kind, "ready");
  assert.equal(config.parseFrameMessage(msg("error")).kind, "other");
  assert.equal(config.parseFrameMessage(msg("something_new")).kind, "other");
});

test("only redemption proof spends the saved resume code, and a refresh before it retries the same code", () => {
  for (const kind of ["ready", "other"]) assert.equal(config.spendsResumeCode(kind), false, kind);
  for (const kind of ["progress", "success", "exit", "close"]) assert.equal(config.spendsResumeCode(kind), true, kind);
  // `didit:ready` then a refresh: the record is still there, so the same code is looked up again.
  assert.equal(config.spendsResumeCode(config.parseFrameMessage({ type: "didit:ready" }).kind), false);
  assert.equal(config.spendsResumeCode(config.parseFrameMessage({ type: "didit:bank_link:opened", v: 1, data: {} }).kind), true);
});

test("a hosted Bank Link address is the configured origin and one link token", () => {
  const origin = "https://verify.didit.me";

  assert.ok(config.hostedLinkUrl(`${origin}/bank/link/abcdefgh12345`, origin));
  for (const bad of [
    "https://docs.didit.me/bank/link/integration/overview",
    "https://docs.didit.me/",
    `${origin}/`,
    `${origin}/bank/link/integration/overview`,
    `${origin}/bank/link/abcdefgh12345/extra`,
    "http://verify.didit.me/bank/link/abcdefgh12345",
    "https://verify.staging.didit.me/bank/link/abcdefgh12345",
    "https://evil.example/bank/link/abcdefgh12345",
    " ",
    null,
  ]) {
    assert.equal(config.hostedLinkUrl(bad, origin), null, String(bad));
  }
});

test("an upstream credential failure is a 502, never a visitor refusal", async () => {
  const { env } = recorder(() => ({ status: 401, body: { detail: "bad key" } }));

  assert.equal((await server.readBankLink(UUID, ALICE, env)).status, 502);
  assert.equal((await server.readConnection(UUID, ALICE, env)).status, 502);
  assert.equal((await server.readBankSession(UUID, ALICE, env)).status, 502);
});

test("the resume record survives didit:ready and a remount retries the same code until redemption", async () => {
  const resume = await import("../lib/bank/resume.ts");
  const data = new Map();
  const store = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
  };
  const code = "rsc_0b9c4f1e6a2d4e8b9f317c5d2e1a8b40.7Hq3Zx9Wd2Lm5Tn8Vc1Ks4Pa6Rb0Uv3";

  resume.saveResumeRecord({ origin: "https://verify.didit.me", instanceId: "i-1", code, linkId: "l-1" }, store);

  // The frame says it is ready, then the page is refreshed before redemption.
  resume.onFrameEvent(config.parseFrameMessage({ type: "didit:ready" }).kind, store);
  resume.onFrameEvent(config.parseFrameMessage({ type: "didit:bank_link:error", v: 1, data: { code: "network" } }).kind, store);

  const remounted = resume.readResumeRecord(store);

  assert.equal(remounted.code, code);
  assert.equal(remounted.instanceId, "i-1");

  // The remounted modal asks the frame lookup with that same code, not a new link.
  const { calls, env } = recorder(() => ({ status: 200, body: { valid: true, frame_id: "frm_abcdefgh12" } }));
  const answer = await server.frameForResume(remounted.code, env);

  assert.equal(answer.status, 200);
  assert.equal(JSON.parse(calls[0].init.body).resume_code, code);
  assert.equal(calls.some((call) => call.url.endsWith("/v3/bank/links/")), false);

  // Redemption proof spends the record.
  resume.onFrameEvent(config.parseFrameMessage({ type: "didit:bank_link:accounts_selected", v: 1, data: { count: 1 } }).kind, store);
  assert.equal(resume.readResumeRecord(store), null);
});

test("a fresh modal after didit:ready looks the saved code up and never creates a link", async () => {
  const resume = await import("../lib/bank/resume.ts");
  const { startFrame, initialResumeLive, FrameStartError } = await import("../lib/bank/frame-start.ts");
  const data = new Map();
  const store = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
  };
  const code = "rsc_0b9c4f1e6a2d4e8b9f317c5d2e1a8b40.7Hq3Zx9Wd2Lm5Tn8Vc1Ks4Pa6Rb0Uv3";
  const requests = [];
  const fetcher = (answer) => async (url, init) => {
    requests.push({ url, body: init?.body ? JSON.parse(init.body) : null });

    return new Response(JSON.stringify(answer.body), { status: answer.status });
  };

  resume.saveResumeRecord({ origin: "https://verify.didit.me", instanceId: "i-1", code, linkId: "l-1" }, store);
  // The first modal gets didit:ready and is torn down by a refresh.
  resume.onFrameEvent(config.parseFrameMessage({ type: "didit:ready" }).kind, store);

  // The modal starts from storage itself, not from what a caller hands it.
  // The exact initializer the modal runs decides it is a resumed hop.
  assert.equal(initialResumeLive(store, null), true);

  const started = await startFrame({
    storage: store,
    expectedOrigin: "https://verify.didit.me",
    resumeLive: initialResumeLive(store, null),
    params: { access: "ongoing", country: "auto" },
    parentOrigin: "https://demos.didit.me",
    fetcher: fetcher({ status: 200, body: { frame_id: "frm_abcdefgh12" } }),
    newInstanceId: () => "new-instance",
  });

  assert.deepEqual(requests.map((r) => r.url), ["/api/bank/frames"]);
  assert.equal(requests[0].body.resume_code, code);
  assert.equal(started.linkId, null);
  assert.equal(started.instanceId, "i-1");
  assert.match(new URL(started.src).hash, /resume_code=rsc_/);

  // A refused code is final, a lookup that could not be made is not.
  await assert.rejects(
    startFrame({ storage: store, expectedOrigin: "https://verify.didit.me", resumeLive: initialResumeLive(store, null), params: {}, parentOrigin: "https://demos.didit.me", fetcher: fetcher({ status: 410, body: { error: "gone" } }), newInstanceId: () => "x" }),
    (error) => error instanceof FrameStartError && error.retire === true,
  );
  await assert.rejects(
    startFrame({ storage: store, expectedOrigin: "https://verify.didit.me", resumeLive: initialResumeLive(store, null), params: {}, parentOrigin: "https://demos.didit.me", fetcher: fetcher({ status: 503, body: { error: "later" } }), newInstanceId: () => "x" }),
    (error) => error instanceof FrameStartError && error.retire === false,
  );
  assert.equal(requests.some((r) => r.url === "/api/bank/links"), false);

  // Without a resume record the modal creates a link.
  const fresh = await startFrame({
    storage: { getItem: () => null },
    expectedOrigin: "https://verify.didit.me",
    resumeLive: initialResumeLive({ getItem: () => null }, null),
    params: { access: "ongoing", country: "auto" },
    parentOrigin: "https://demos.didit.me",
    fetcher: fetcher({ status: 200, body: { link_id: "l-2", origin: "https://verify.didit.me", frame_id: "frm_abcdefgh12", client_token: "blt_abcdefghijklmnopqrst", parent_origin: "https://demos.didit.me" } }),
    newInstanceId: () => "n-1",
  });

  assert.equal(fresh.linkId, "l-2");
  assert.equal(requests.at(-1).url, "/api/bank/links");
});

test("a storage that lost the code falls back to the validated in-memory one, never to a new link", async () => {
  const { startFrame, initialResumeLive } = await import("../lib/bank/frame-start.ts");
  const code = "rsc_0b9c4f1e6a2d4e8b9f317c5d2e1a8b40.7Hq3Zx9Wd2Lm5Tn8Vc1Ks4Pa6Rb0Uv3";
  // setItem threw on quota, so the record exists without a code (or not at all).
  const lost = { getItem: () => JSON.stringify({ origin: "https://verify.didit.me", instanceId: "i-1", code: null, linkId: "l-1" }) };
  const memory = { origin: "https://verify.didit.me", instanceId: "i-1", code, linkId: "l-1" };
  const urls = [];
  const fetcher = async (url, init) => {
    urls.push({ url, body: init?.body ? JSON.parse(init.body) : null });

    return new Response(JSON.stringify({ frame_id: "frm_abcdefgh12" }), { status: 200 });
  };

  assert.equal(initialResumeLive(lost, memory), true);

  const started = await startFrame({ storage: lost, fallback: memory, expectedOrigin: "https://verify.didit.me", resumeLive: true, params: {}, parentOrigin: "https://demos.didit.me", fetcher, newInstanceId: () => "x" });

  assert.equal(started.linkId, null);
  assert.deepEqual(urls.map((u) => u.url), ["/api/bank/frames"]);
  assert.equal(urls[0].body.resume_code, code);

  // Once the code is refused for good, the fallback is not used again.
  await startFrame({ storage: lost, fallback: memory, expectedOrigin: "https://verify.didit.me", resumeLive: false, params: {}, parentOrigin: "https://demos.didit.me", fetcher: async (url) => { urls.push({ url }); return new Response(JSON.stringify({ link_id: "l-2", origin: "https://verify.didit.me", frame_id: "frm_abcdefgh12", client_token: "blt_abcdefghijklmnopqrst", parent_origin: "https://demos.didit.me" }), { status: 200 }); }, newInstanceId: () => "n" });
  assert.equal(urls.at(-1).url, "/api/bank/links");
});

test("a resume record naming any other origin is rejected before a frame address is built", async () => {
  const { startFrame, FrameStartError } = await import("../lib/bank/frame-start.ts");
  const code = "rsc_0b9c4f1e6a2d4e8b9f317c5d2e1a8b40.7Hq3Zx9Wd2Lm5Tn8Vc1Ks4Pa6Rb0Uv3";
  const calls = [];
  const fetcher = async (url) => { calls.push(url); return new Response("{}", { status: 200 }); };
  const evil = { origin: "https://evil.example", instanceId: "i-1", code, linkId: "l-1" };
  const stored = { getItem: () => JSON.stringify(evil) };

  for (const input of [{ storage: stored }, { storage: null, fallback: evil }]) {
    await assert.rejects(
      startFrame({ ...input, expectedOrigin: "https://verify.didit.me", resumeLive: true, params: {}, parentOrigin: "https://demos.didit.me", fetcher, newInstanceId: () => "x" }),
      (error) => error instanceof FrameStartError && error.retire === true,
    );
  }
  assert.equal(calls.length, 0);
});

test("a stored resume survives a 503 retry with its link, and only a brand-new link replaces the held one", async () => {
  const { startFrame, replacedLink, successLinkId, initialResumeLive } = await import("../lib/bank/frame-start.ts");
  const record = { origin: "https://verify.didit.me", instanceId: "i", code: "rsc_abcdefgh.ijklmnop", linkId: "l-1" };
  const stored = { getItem: () => JSON.stringify(record) };
  const answers = [{ status: 503, body: { error: "later" } }, { status: 200, body: { frame_id: "frm_abcdefgh12" } }];
  const urls = [];
  const fetcher = async (url) => {
    urls.push(url);
    const answer = answers.shift();

    return new Response(JSON.stringify(answer.body), { status: answer.status });
  };
  const start = () =>
    startFrame({ storage: stored, expectedOrigin: "https://verify.didit.me", resumeLive: initialResumeLive(stored, null), params: {}, parentOrigin: "https://demos.didit.me", fetcher, newInstanceId: () => "x" });
  let held = "l-1"; // the modal initialised it from the stored record
  let discards = 0;

  await assert.rejects(start(), (error) => error.retire === false);
  const second = await start();

  // A failed start and a resumed start replace nothing; the held link is kept.
  if (replacedLink(held, second)) discards += 1;
  assert.equal(discards, 0);
  assert.equal(second.linkId, null);
  assert.deepEqual(urls, ["/api/bank/frames", "/api/bank/frames"]);
  assert.equal(replacedLink("l-1", null), null);
  // Only a new link that differs from the held one replaces it.
  assert.equal(replacedLink("l-1", { linkId: "l-2" }), "l-1");
  assert.equal(replacedLink("l-1", { linkId: "l-1" }), null);
  assert.equal(replacedLink(null, { linkId: "l-2" }), null);
  // A success without link_id still delivers the held link.
  assert.equal(successLinkId(null, held), "l-1");
  assert.equal(successLinkId("l-9", held), "l-9");
});

test("a modal holds the stored link only when the stored hop carries a resume code", async () => {
  const { initialHeldLink } = await import("../lib/bank/frame-start.ts");
  const record = (code) => ({ getItem: () => JSON.stringify({ origin: "https://verify.didit.me", instanceId: "i", code, linkId: "l-1" }) });

  assert.equal(initialHeldLink(record("rsc_abcdefgh.ijklmnop"), null), "l-1");
  // A record without a code is an unrelated pending handoff: not this modal's link.
  assert.equal(initialHeldLink(record(null), null), null);
  assert.equal(initialHeldLink({ getItem: () => null }, null), null);
  assert.equal(initialHeldLink(record(null), { linkId: "l-7" }), "l-7");
});

test("a one-bank run tracks only its winning id through partial failure, refresh and retry", async () => {
  const { normalizeRunIds } = await import("../lib/bank/runs.ts");
  const run = { seq: 2, linkId: "l-2", multi: false, ids: normalizeRunIds(["B1", "B2"], false) };

  assert.deepEqual(run.ids, ["B2"]);
  // Partial failure: B2's read failed and is kept; B1 was never read or tracked.
  run.ids = run.ids.filter((id) => id === "B2");
  assert.deepEqual(run.ids, ["B2"]);
  // A refresh stores and re-reads the run: still only B2, however often.
  const reloaded = JSON.parse(JSON.stringify(run));

  assert.deepEqual(normalizeRunIds(reloaded.ids, reloaded.multi), ["B2"]);
  assert.deepEqual(normalizeRunIds(normalizeRunIds(["B1", "B2"], false), false), ["B2"]);
  // A retry fetches B2 only, so B1 can never replace it.
  assert.deepEqual(normalizeRunIds(reloaded.ids, false), ["B2"]);
  // Several banks and undecided runs keep every id.
  assert.deepEqual(normalizeRunIds(["B1", "B2"], true), ["B1", "B2"]);
  assert.deepEqual(normalizeRunIds(["B1", "B2"], undefined), ["B1", "B2"]);
  assert.deepEqual(normalizeRunIds([], false), []);
});
