import assert from "node:assert/strict";
import { readFileSync, readlinkSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

test("agent instructions have one canonical file of at most 2 KB", () => {
  assert.equal(readlinkSync("CLAUDE.md"), "AGENTS.md");
  assert.ok(statSync("AGENTS.md").size <= 2000);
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
    for (const file of readdirSync(dir, { recursive: true })) {
      if (!/\.(?:[cm]?[jt]sx?|json|mdx?|txt|html|svg|css)$/i.test(file))
        continue;
      const path = join(dir, file);
      if (upstream.test(readFileSync(path, "utf8"))) hits.push(path);
    }
  }
  assert.deepEqual(hits, []);
});
