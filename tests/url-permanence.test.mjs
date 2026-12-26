// Every demos.didit.me URL that was published keeps working, and crawlers see
// the real pages (CLAUDE.md, "URLs are permanent"). didit.me, the docs and
// search results link these paths and the legacy `/?demo=<id>` links, so a
// renamed or removed page must keep its URL through a permanent redirect.
// data/published-urls.json is append-only. Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

await import("./helpers/register.mjs");

const { PRODUCT_DEMOS, routeForLegacy } = await import("../lib/product-demos/demos.ts");
const { PRIVATE_PATHS, indexablePaths } = await import("../lib/seo.ts");
const { default: robots } = await import("../app/robots.ts");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const published = JSON.parse(readFileSync(path.join(ROOT, "data/published-urls.json"), "utf8"));
const demoIds = new Set(PRODUCT_DEMOS.map((demo) => demo.id));

/**
 * True when the module at `file` exports a callable GET, the only method a
 * browser or crawler sends. The module is imported, so a handler declared as
 * GET but exported under another name does not count.
 */
async function exportsGet(file) {
  const route = await import(pathToFileURL(file).href);
  return typeof route.GET === "function";
}

/**
 * True when `urlPath` is served under `root`, through the (site) route group
 * too. A page path needs its page.tsx; only a file path such as /llms.txt
 * (a dot in its last segment) may be a route handler instead, and that
 * handler must answer GET.
 */
async function served(urlPath, root = ROOT) {
  const productDemo = urlPath.match(/^\/product-demos\/([^/]+)$/);
  if (productDemo) {
    return existsSync(path.join(root, "app/product-demos/[id]/page.tsx")) && demoIds.has(productDemo[1]);
  }
  const isFile = /\.[a-z0-9]+$/i.test(urlPath.split("/").pop());
  for (const dir of ["app", "app/(site)"]) {
    if (!isFile) {
      if (existsSync(path.join(root, dir, urlPath, "page.tsx"))) return true;
      continue;
    }
    const route = path.join(root, dir, urlPath, "route.ts");
    if (existsSync(route) && (await exportsGet(route))) return true;
  }
  return false;
}

test("a published page needs its page; only a file path may be a GET route handler", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "url-permanence-"));
  const write = (file, source) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), source);
  };
  try {
    write("app/fintech/route.ts", "export function GET() { return new Response('ok'); }\n");
    assert.equal(await served("/fintech", root), false, "a route handler stood in for a page");
    write("app/post-only.txt/route.ts", "export function POST() { return new Response('ok'); }\n");
    assert.equal(await served("/post-only.txt", root), false, "a POST-only handler served a published file");
    write("app/renamed.txt/route.ts", "function GET() { return new Response('ok'); }\nexport { GET as POST };\n");
    assert.equal(await served("/renamed.txt", root), false, "a GET exported under another name served a published file");
    write("app/not-callable.txt/route.ts", "export const GET = 'ok';\n");
    assert.equal(await served("/not-callable.txt", root), false, "a GET that is not a function served a published file");
    write("app/llms.txt/route.ts", "export function GET() { return new Response('ok'); }\n");
    assert.equal(await served("/llms.txt", root), true);
    write("app/fintech/page.tsx", "export default function Page() { return null; }\n");
    assert.equal(await served("/fintech", root), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("every published path still has its page", async () => {
  const lost = [];
  for (const urlPath of published.paths) if (!(await served(urlPath))) lost.push(urlPath);
  assert.deepEqual(lost, [], "keep these pages, or redirect them permanently to their closest equivalent");
});

test("every product demo is in the published list", () => {
  const missing = PRODUCT_DEMOS.map((demo) => `/product-demos/${demo.id}`).filter(
    (urlPath) => !published.paths.includes(urlPath),
  );
  assert.deepEqual(missing, [], "add these paths to data/published-urls.json");
});

test("every legacy /?demo= link still reaches a product demo", async () => {
  for (const legacyId of published.legacyDemoIds) {
    const target = routeForLegacy(legacyId);
    assert.ok(target && (await served(target)), `/?demo=${legacyId} no longer reaches a page`);
  }
});

test("the sitemap lists the hub, the industry demos and every product demo, never a moved path", async () => {
  const paths = indexablePaths();
  for (const urlPath of ["/", "/fintech", "/igaming", "/marketplace", "/crypto-exchange"]) {
    assert.ok(paths.includes(urlPath), urlPath);
  }
  for (const demo of PRODUCT_DEMOS) assert.ok(paths.includes(`/product-demos/${demo.id}`), demo.id);
  assert.ok(!paths.includes("/modules") && !paths.includes("/product-demos"));
  for (const urlPath of paths) assert.ok(await served(urlPath), `the sitemap lists ${urlPath}, which has no page`);
});

test("production robots welcome every crawler, keep flow plumbing out and advertise the sitemap", () => {
  assert.deepEqual(robots(), {
    rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    sitemap: "https://demos.didit.me/sitemap.xml",
  });
});

test("the biometric evaluation harness is off the sitemap and stays crawlable so its noindex is read", () => {
  const paths = indexablePaths();

  for (const urlPath of ["/biometric-evaluation", "/biometric-evaluation/result"]) {
    assert.ok(!paths.includes(urlPath), `${urlPath} is in the sitemap`);
    assert.ok(!PRIVATE_PATHS.some((blocked) => urlPath.startsWith(blocked)), `${urlPath} is blocked from crawling`);
    assert.ok(published.paths.includes(urlPath), `${urlPath} is not in the published list`);
  }
});

test("both biometric evaluation pages keep their noindex directive", () => {
  for (const file of ["app/(site)/biometric-evaluation/page.tsx", "app/(site)/biometric-evaluation/result/page.tsx"]) {
    const source = readFileSync(path.join(ROOT, file), "utf8");

    assert.match(source, /robots:\s*\{\s*index:\s*false/, `${file} lost its noindex`);
  }
});
