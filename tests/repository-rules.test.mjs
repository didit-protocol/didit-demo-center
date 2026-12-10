import assert from "node:assert/strict";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import "./helpers/register.mjs";

const { indexablePaths } = await import("../lib/seo.ts");

test("agent instructions have one canonical file of at most 2 KB", () => {
  assert.equal(lstatSync("AGENTS.md").isFile(), true);
  assert.equal(readlinkSync("CLAUDE.md"), "AGENTS.md");
  assert.equal(
    readFileSync("CLAUDE.md", "utf8"),
    readFileSync("AGENTS.md", "utf8"),
  );
  assert.ok(statSync("AGENTS.md").size <= 2000);
});

test("no layout sets a site-wide canonical URL", () => {
  const layouts = readdirSync("app", { recursive: true }).filter((file) =>
    /(?:^|\/)layout\.tsx$/.test(file),
  );
  assert.ok(layouts.length > 0);
  for (const file of layouts) {
    const code = readFileSync(join("app", file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    assert.doesNotMatch(
      code,
      /\bcanonical\s*:/,
      `app/${file} must not set a site-wide canonical`,
    );
  }
});

test("moved routes use permanentRedirect (308) and indexable paths stay lowercase and hyphenated", () => {
  for (const file of [
    "app/product-demos/page.tsx",
    "app/(site)/modules/page.tsx",
  ]) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /\bpermanentRedirect\s*\(/, file);
    assert.doesNotMatch(source, /(?<![A-Za-z0-9_])redirect\s*\(/, file);
  }

  for (const urlPath of indexablePaths()) {
    if (urlPath === "/") continue;
    assert.match(
      urlPath,
      /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/,
      `${urlPath} must be lowercase and hyphenated`,
    );
    assert.doesNotMatch(
      urlPath,
      /\/(?:20\d\d|v\d+)(?:\/|$)/,
      `${urlPath} must not contain a date or version segment`,
    );
  }
});

// Screening suppliers and registry brands must stay out of public demo copy.
const upstream =
  /\b(?:merkle(?:[ -]?science)?|chainalysis|elliptic|trm(?: labs)?|kvk|kamer van koophandel|companies house|opencorporates)\b/i;
test("public copy accepts company names and rejects upstream brands", () => {
  assert.doesNotMatch(
    "Northwind Trading B.V. · registry number 34567890",
    upstream,
  );
  for (const name of [
    "MerkleScience",
    "MERKLE SCIENCE",
    "KvK Netherlands",
    "Companies House",
  ]) {
    assert.match(name, upstream);
  }
});

function* publicTextFiles(dir) {
  for (const file of readdirSync(dir, { recursive: true })) {
    if (!/\.(?:[cm]?[jt]sx?|json|mdx?|txt|html|svg|css)$/i.test(file))
      continue;
    const path = join(dir, file);
    if (statSync(path).isFile()) yield path;
  }
}

test("brand scan includes static text and source inside a .txt route directory", (t) => {
  const root = mkdtempSync(join(tmpdir(), "brand-scan-"));

  t.after(() => rmSync(root, { recursive: true, force: true }));
  const routeDir = join(root, "llms.txt");

  mkdirSync(routeDir);
  const files = [join(root, "about.txt"), join(routeDir, "route.ts")];

  for (const file of files) writeFileSync(file, "");
  assert.deepEqual([...publicTextFiles(root)].sort(), files.sort());
});

test("public source and static text contain no upstream brands", () => {
  const hits = [];
  for (const dir of [
    "app",
    "components",
    "config",
    "data",
    "i18n",
    "lib",
    "public",
    "vendor",
  ]) {
    for (const path of publicTextFiles(dir)) {
      if (upstream.test(readFileSync(path, "utf8"))) hits.push(path);
    }
  }
  assert.deepEqual(hits, []);
});
