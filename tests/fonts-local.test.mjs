// Every font is served from the repository, so `next build` makes no request
// to Google Fonts (DID-13404: that fetch failed 3 of 4 production builds).
// Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE_DIRS = ["app", "components", "config", "lib"];
const FONTS_DIR = path.join(ROOT, "styles", "fonts");

const sourceFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx|js|jsx|mjs)$/.test(entry.name) ? [full] : [];
  });

const files = SOURCE_DIRS.map((dir) => path.join(ROOT, dir))
  .filter((dir) => fs.existsSync(dir))
  .flatMap(sourceFiles);

test("no source file loads a font from Google Fonts", () => {
  const offenders = files
    .filter((file) =>
      fs.readFileSync(file, "utf8").includes("next/font/google"),
    )
    .map((file) => path.relative(ROOT, file));

  assert.deepEqual(offenders, []);
});

test("every local font file a source file names exists", () => {
  const missing = [];

  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");

    if (!text.includes("next/font/local")) continue;
    for (const [, rel] of text.matchAll(/["']([^"']+\.woff2)["']/g)) {
      if (!fs.existsSync(path.resolve(path.dirname(file), rel))) {
        missing.push(`${path.relative(ROOT, file)} -> ${rel}`);
      }
    }
  }

  assert.deepEqual(missing, []);
});

test("every vendored font family keeps its license next to it", () => {
  const families = fs
    .readdirSync(FONTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  assert.ok(
    families.length >= 7,
    `expected 7 families, found ${families.length}`,
  );
  for (const family of families) {
    assert.ok(
      fs.existsSync(path.join(FONTS_DIR, family, "OFL.txt")),
      `${family} has no OFL.txt`,
    );
  }
});
