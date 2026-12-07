// Every font is served from the repository, so `next build` makes no request
// to Google Fonts (DID-13404: that fetch failed 3 of 4 production builds).
// Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
// vendor/ holds the didit.me chrome and design system that Next.js compiles
// too, so a sync that brings a Google font import in must fail here.
const SOURCE_DIRS = ["app", "components", "config", "lib", "styles", "vendor"];
const GOOGLE_FONTS = /next\/font\/google|fonts\.(googleapis|gstatic)\.com/;
const FONTS_DIR = path.join(ROOT, "styles", "fonts");

const sourceFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx|js|jsx|mjs|cjs|css)$/.test(entry.name) ? [full] : [];
  });

const files = SOURCE_DIRS.map((dir) => path.join(ROOT, dir))
  .filter((dir) => fs.existsSync(dir))
  .flatMap(sourceFiles);

test("no source file loads a font from Google Fonts", () => {
  const offenders = files
    .filter((file) => GOOGLE_FONTS.test(fs.readFileSync(file, "utf8")))
    .map((file) => path.relative(ROOT, file));

  assert.deepEqual(offenders, []);
});

test("every local font file a source file names exists", () => {
  const missing = [];

  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");

    if (!text.includes("next/font/local") && !file.endsWith(".css")) continue;
    for (const [, rel] of text.matchAll(/["'(]([^"'()]+\.woff2)["')]/g)) {
      // Next.js serves a root-relative URL from public/; any other path is
      // relative to the file that names it. Remote URLs are the test above's.
      if (/^[a-z]+:/i.test(rel)) continue;
      const target = rel.startsWith("/")
        ? path.join(ROOT, "public", rel)
        : path.resolve(path.dirname(file), rel);

      if (!fs.existsSync(target)) {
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

// Inter's cyrillic, greek, vietnamese and latin-ext faces live in a plain
// stylesheet; without its import in the root layout, Russian chrome text
// would fall back to a system font while every file above still exists.
test("the root layout loads Inter's on-demand subsets", () => {
  const layout = fs.readFileSync(path.join(ROOT, "app", "layout.tsx"), "utf8");
  const subsets = fs.readFileSync(
    path.join(FONTS_DIR, "inter", "subsets.css"),
    "utf8",
  );
  const faces = [...subsets.matchAll(/@font-face\s*{([^}]*)}/g)].map(
    ([, body]) => body,
  );

  assert.match(layout, /import "@\/styles\/fonts\/inter\/subsets\.css";/);
  for (const range of ["U+0400-045F", "U+0370-0377", "U+0102-0103"]) {
    assert.ok(
      faces.some(
        (body) => /font-family:\s*"Inter"/.test(body) && body.includes(range),
      ),
      `no Inter face covers ${range}`,
    );
  }
});
