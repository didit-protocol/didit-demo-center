// demos.didit.me/llms.txt lists every indexable demo for AI answer engines,
// from the same pages as the sitemap, and only on production (CLAUDE.md,
// "Every page stays findable and quotable"). Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";

await import("./helpers/register.mjs");

const { PRODUCTION_URL } = await import("../config/site.ts");
const { HUB_AND_INDUSTRY_DEMOS, indexablePages, indexablePaths } = await import("../lib/seo.ts");
const { llmsResponse, llmsTxt } = await import("../lib/llms.ts");
const { PRODUCT_DEMOS } = await import("../lib/product-demos/demos.ts");
const { GET } = await import("../app/llms.txt/route.ts");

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

test("each product demo in llms.txt links its docs.didit.me guide", () => {
  const body = llmsTxt();
  for (const demo of PRODUCT_DEMOS) {
    assert.ok(body.includes(`(https://docs.didit.me/${demo.docsPath})`), demo.id);
  }
});

test("the counts in the llms.txt summary come from the page list", () => {
  assert.match(llmsTxt(), new RegExp(`: 4 fictional businesses .* and ${PRODUCT_DEMOS.length} product demos that`));
});

test("staging llms.txt answers 404 and lists none of the demos", async () => {
  const response = llmsResponse(STAGING_URL);
  assert.equal(response.status, 404);
  const body = await response.text();
  for (const urlPath of indexablePaths().filter((p) => p !== "/")) assert.ok(!body.includes(urlPath), urlPath);
  assert.ok(!body.includes("demos.didit.me") && !body.includes("staging"));
});

test("the /llms.txt route serves this deployment's llms.txt", async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.equal(await response.text(), llmsTxt());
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
