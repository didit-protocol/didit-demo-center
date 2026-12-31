// demos.didit.me/llms.txt lists every indexable demo for AI answer engines,
// from the same pages as the sitemap, and only on production (CLAUDE.md,
// "Every page stays findable and quotable"). Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

await import("./helpers/register.mjs");

const { PRODUCTION_URL } = await import("../config/site.ts");
const { HUB_AND_INDUSTRY_DEMOS, indexablePages, indexablePaths } = await import("../lib/seo.ts");
const { llmsResponse, llmsTxt } = await import("../lib/llms.ts");
const { PRODUCT_DEMOS } = await import("../lib/product-demos/demos.ts");

const STAGING_URL = "https://demos.staging.didit.me";

test("production llms.txt lists every indexable path with its title and description", async () => {
  const response = llmsResponse(PRODUCTION_URL);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/plain/);
  const body = await response.text();

  assert.match(body, /^# Didit Demo Center\n\n> /);
  for (const page of indexablePages()) {
    const url = new URL(page.path, PRODUCTION_URL).toString();
    assert.ok(body.includes(`- [${page.title}](${url}): ${page.description}`), page.path);
  }
  assert.equal(body.match(/^- \[.*\]\(https:\/\/demos\.didit\.me\//gm).length, indexablePaths().length);
  assert.ok(!/\/modules|\/product-demos\)|\/ibeta|\/accs|\/api\//.test(body), "lists a moved or private path");
});

test("each product demo's own llms.txt line links its docs.didit.me guide", () => {
  const lines = llmsTxt().split("\n");
  for (const demo of PRODUCT_DEMOS) {
    const url = new URL(`/product-demos/${demo.id}`, PRODUCTION_URL).toString();
    const entry = lines.filter((line) => line.startsWith(`- [${demo.title}](${url}): `));
    assert.equal(entry.length, 1, `${demo.id} has one line`);
    assert.ok(entry[0].endsWith(` Guide: [${demo.title} documentation](https://docs.didit.me/${demo.docsPath})`), demo.id);
  }
});

test("llms.txt makes no universal product or pricing claim", () => {
  const body = llmsTxt();
  assert.ok(!/single Didit product|each show a single|runs a real hosted Didit session or shows a sample/.test(body));
  assert.ok(!/per-check prices|every product/.test(body), "the pricing link promises a billing unit");
});

test("the counts in the llms.txt summary come from the page list", () => {
  assert.match(llmsTxt(), new RegExp(`: 4 fictional businesses .* and ${PRODUCT_DEMOS.length} product demos\.$`, "m"));
});

test("staging llms.txt answers 404 and lists none of the demos", async () => {
  const response = llmsResponse(STAGING_URL);
  assert.equal(response.status, 404);
  const body = await response.text();
  for (const urlPath of indexablePaths().filter((p) => p !== "/")) assert.ok(!body.includes(urlPath), urlPath);
  assert.ok(!body.includes("demos.didit.me") && !body.includes("staging"));
});

/** GET /llms.txt in a fresh Node process with NEXT_PUBLIC_IS_STAGING set to `staging`. */
function routeIn(staging) {
  const script = `
    await import(${JSON.stringify(new URL("./helpers/register.mjs", import.meta.url).href)});
    const { GET } = await import(${JSON.stringify(new URL("../app/llms.txt/route.ts", import.meta.url).href)});
    const response = GET();
    process.stdout.write(JSON.stringify({ status: response.status, body: await response.text() }));
  `;
  const output = execFileSync(
    process.execPath,
    ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--input-type=module", "-e", script],
    { encoding: "utf8", env: { ...process.env, NEXT_PUBLIC_IS_STAGING: staging } },
  );
  return JSON.parse(output);
}

test("the /llms.txt route answers 200 with every demo on production", () => {
  const { status, body } = routeIn("false");
  assert.equal(status, 200);
  assert.equal(body, llmsTxt());
  for (const urlPath of indexablePaths()) assert.ok(body.includes(`(${new URL(urlPath, PRODUCTION_URL)})`), urlPath);
});

test("the /llms.txt route answers 404 with no demo on staging", () => {
  const { status, body } = routeIn("true");
  assert.equal(status, 404);
  for (const urlPath of indexablePaths().filter((p) => p !== "/")) assert.ok(!body.includes(urlPath), urlPath);
});

test("every indexable page has a unique title and a unique 120 to 160 character description", () => {
  const pages = indexablePages();
  for (const page of pages) {
    assert.ok(page.description.length >= 120 && page.description.length <= 160, `${page.path}: ${page.description.length} characters`);
  }
  assert.equal(new Set(pages.map((page) => page.title)).size, pages.length, "duplicate title");
  assert.equal(new Set(pages.map((page) => page.description)).size, pages.length, "duplicate description");
});

test("each product demo page takes its meta description from the demo's description", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../app/product-demos/[id]/page.tsx", import.meta.url), "utf8");
  assert.ok(source.includes("description: demo.description"));
});

test("the hub and industry pages take their metadata from the shared page list", async () => {
  const pages = {
    hub: "../app/page.tsx",
    fintech: "../app/fintech/page.tsx",
    igaming: "../app/igaming/page.tsx",
    marketplace: "../app/marketplace/page.tsx",
    cryptoExchange: "../app/crypto-exchange/page.tsx",
  };
  const { readFileSync } = await import("node:fs");
  for (const [key, file] of Object.entries(pages)) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.ok(source.includes(`HUB_AND_INDUSTRY_DEMOS.${key}.title`), `${file} title`);
    assert.ok(source.includes(`HUB_AND_INDUSTRY_DEMOS.${key}.description`), `${file} description`);
    assert.ok(source.includes(`canonical: "${HUB_AND_INDUSTRY_DEMOS[key].path}"`), `${file} canonical`);
  }
});

test("a live product demo that cannot start is described as a preview", () => {
  for (const demo of PRODUCT_DEMOS.filter((d) => d.mode === "live" && !d.workflow)) {
    assert.match(demo.description, /\bpreview\b/, `${demo.id} promises a result it cannot show`);
  }
});

test("no product demo description claims a certification or a result its demo does not show", () => {
  for (const demo of PRODUCT_DEMOS) {
    assert.ok(!/ISO\/?(IEC)?\s*27566/.test(demo.description), `${demo.id} names ISO/IEC 27566`);
    assert.ok(!/age band|only learns|verified portrait|then verifies each/.test(demo.description), demo.id);
  }
});
