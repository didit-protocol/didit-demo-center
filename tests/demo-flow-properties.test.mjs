import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import "./helpers/register.mjs";

process.env.API_KEY = "fixture-key";
process.env.NEXT_PUBLIC_IS_STAGING = "true";
delete process.env.DIDIT_PUBLISHABLE_KEY;

const { POST, GET } =
  await import("../app/api/product-demos/[id]/session/route.ts");
const { NextRequest } = await import("next/server");
const { productCard } = await import("../lib/product-demos/card.ts");
const { FAMILIES, familyCounts } = await import("../lib/product-demos/define.ts");
const { PRODUCT_DEMOS } = await import("../lib/product-demos/demos.ts");
const { VISITOR_COOKIE } = await import("../lib/product-demos/server.ts");
const { buildWithdrawalPayload, parseAmount, randomWallets } =
  await import("../lib/crypto-exchange/transactions.ts");

test("hub product cards preserve family totals and expose duration only for live workflows", () => {
  const familyIds = FAMILIES.map((family) => family.id);

  fc.assert(
    fc.property(
      fc.subarray(PRODUCT_DEMOS),
      (subset) => {
        const cards = subset.map(productCard);
        const counts = familyCounts(cards);

        assert.equal(counts.all, cards.length);
        assert.equal(
          familyIds.reduce((sum, family) => sum + counts[family], 0),
          cards.length,
        );
        for (const card of cards) {
          assert.equal(card.duration !== null, card.status === "live");
          assert.deepEqual(Object.keys(card).sort(), [
            "blurb",
            "duration",
            "family",
            "glyph",
            "icon",
            "id",
            "status",
            "title",
          ]);
        }
      },
    ),
  );
});

test("unknown product demo IDs are rejected with 404 and zero upstream calls", async (t) => {
  const knownIds = new Set(PRODUCT_DEMOS.map((demo) => demo.id));
  const upstream = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected upstream call");
  });

  await fc.assert(
    fc.asyncProperty(
      fc.stringMatching(/^[a-z0-9-]{1,32}$/),
      async (unknownId) => {
        fc.pre(!knownIds.has(unknownId));
        upstream.mock.resetCalls();
        const res = await POST(
          new NextRequest(
            `http://localhost/api/product-demos/${unknownId}/session`,
            {
              method: "POST",
              body: JSON.stringify({}),
            },
          ),
          { params: Promise.resolve({ id: unknownId }) },
        );
        assert.equal(res.status, 404);
        assert.equal(upstream.mock.callCount(), 0);
      },
    ),
    { numRuns: 50 },
  );
});

test("withdrawal presets preserve the amount, asset and selected destination on the transfer", () => {
  fc.assert(
    fc.property(
      fc.constantFrom("BTC", "ETH"),
      fc.constantFrom("own-wallet", "address"),
      fc.integer({ min: 1, max: 500 }),
      fc.uint8Array({ minLength: 20, maxLength: 20 }),
      (asset, destination, cents, bytes) => {
        const address = randomWallets(() => bytes)[asset];
        const amount = parseAmount((cents / 100).toFixed(2));
        assert.equal(amount, String(cents / 100));
        const tx = buildWithdrawalPayload({
          txnId: "fixture",
          fullName: "Demo Person",
          beneficiaryName: "",
          amount,
          asset,
          destination,
          address,
        });
        assert.equal(tx.details.amount, amount);
        assert.equal(tx.details.currency, asset);
        assert.equal(tx.counterparty.paymentMethod.accountId, address);
        assert.equal(tx.travelRule.beneficiaryData.wallet_address, address);
        assert.equal(
          tx.counterparty.paymentMethod.type,
          destination === "own-wallet" ? "unhosted_wallet" : "crypto_wallet",
        );
      },
    ),
  );
});

test("product routes create only published live sessions and return the decision only to their visitor", async (t) => {
  let created;
  let sessionId;
  let visitors = 0;
  const upstream = t.mock.method(globalThis, "fetch", async (_url, init) => {
    if (init.method === "POST") {
      created = JSON.parse(init.body);
      return Response.json(
        { session_id: sessionId, url: "https://example.test/verify" },
        { status: 201 },
      );
    }
    return Response.json({
      session_id: sessionId,
      vendor_data: created.vendor_data,
      status: "Approved",
    });
  });

  await fc.assert(
    fc.asyncProperty(fc.uuid(), fc.uuid(), async (id, stranger) => {
      fc.pre(id !== stranger);
      sessionId = id;
      for (const demo of PRODUCT_DEMOS) {
        upstream.mock.resetCalls();
        const base = `http://localhost/api/product-demos/${demo.id}/session`;
        const context = { params: Promise.resolve({ id: demo.id }) };
        const started = await POST(
          new NextRequest(base, {
            method: "POST",
            // Every start is another visitor: one address may start only so many a minute.
            headers: {
              "x-forwarded-for": `9.${(visitors >> 16) & 255}.${(visitors >> 8) & 255}.${visitors++ & 255}`,
            },
            body: JSON.stringify({
              portrait: "data:image/png;base64,AAAA",
              workflow_id: stranger,
              vendor_data: stranger,
            }),
          }),
          context,
        );
        if (demo.mode === "sample" || !demo.workflow) {
          assert.equal(started.status, demo.mode === "sample" ? 404 : 409);
          assert.equal(upstream.mock.callCount(), 0);
          continue;
        }
        assert.equal(started.status, 200);
        assert.equal(upstream.mock.callCount(), 1);
        assert.equal(created.workflow_id, demo.workflow);
        assert.notEqual(created.vendor_data, stranger);
        const read = (visitor) =>
          GET(
            new NextRequest(`${base}?sessionId=${id}`, {
              headers: { cookie: `${VISITOR_COOKIE}=${visitor}` },
            }),
            context,
          );
        const owner = started.cookies.get(VISITOR_COOKIE).value;
        const mine = await read(owner);
        assert.equal(mine.status, 200);
        assert.equal((await mine.json()).decision.session_id, id);
        const theirs = await read(stranger.replaceAll("-", ""));
        assert.equal(theirs.status, 404);
        assert.equal("decision" in (await theirs.json()), false);
      }
    }),
    { numRuns: 20 },
  );
});
