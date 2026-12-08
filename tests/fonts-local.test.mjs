// Every font is served from the repository, so `next build` makes no request
// to Google Fonts (DID-13404: that fetch failed 3 of 4 production builds).
// Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import ts from "typescript";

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
    const css = file.endsWith(".css");

    if (!css && !text.includes("next/font/local")) continue;
    for (const [, rel] of text.matchAll(/["'(]([^"'()]+\.woff2)["')]/g)) {
      // Remote URLs are the test above's.
      if (/^[a-z]+:/i.test(rel)) continue;
      // In CSS, Next.js serves a root-relative URL from public/. next/font/local
      // only takes a path relative to the module that calls it, so a leading
      // "/" there fails the build even when public/ has the file.
      if (rel.startsWith("/") && !css) {
        missing.push(
          `${path.relative(ROOT, file)} -> ${rel} (next/font/local needs a module-relative path)`,
        );
        continue;
      }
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
test("the root layout imports Inter's on-demand subsets", () => {
  const file = path.join(ROOT, "app", "layout.tsx");
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.TSX,
  );
  // Only a side-effect import (`import "x.css"`) loads the stylesheet: a
  // commented-out one does not, and a type-only or named import is erased or
  // means something else. Either quote style is fine.
  const imports = source.statements
    .filter((node) => ts.isImportDeclaration(node) && !node.importClause)
    .map((node) => node.moduleSpecifier.text);

  assert.ok(
    imports.includes("@/styles/fonts/inter/subsets.css"),
    "app/layout.tsx does not import @/styles/fonts/inter/subsets.css",
  );
});

// Each subset Google served on demand: a range only that subset covers, and
// the file its face must point to. A missing face, or a face pointing to
// another subset's file, fails here.
const INTER_SUBSETS = {
  "cyrillic-ext": "U+0460-052F",
  cyrillic: "U+0400-045F",
  "greek-ext": "U+1F00-1FFF",
  greek: "U+0370-0377",
  vietnamese: "U+0102-0103",
  "latin-ext": "U+0100-02BA",
};

test("every on-demand Inter subset has its own face and file", () => {
  const subsets = fs.readFileSync(
    path.join(FONTS_DIR, "inter", "subsets.css"),
    "utf8",
  );
  // PostCSS sees only real rules, so a commented-out face does not count.
  const faces = [];

  postcss.parse(subsets).walkAtRules("font-face", (rule) => {
    const decl = (prop) =>
      rule.nodes.find((node) => node.type === "decl" && node.prop === prop)
        ?.value ?? "";

    faces.push({
      // Only a matching pair of outer quotes is syntax: "Inter'" names
      // another family.
      family: decl("font-family").replace(/^(["'])(.*)\1$/, "$2"),
      // The browser uses the first source it can load, so the subset's file
      // must come first (a local() fallback before it would win).
      src: decl("src")
        .split(/,(?![^(]*\))/)[0]
        .trim()
        .match(
          /^url\((["']?)([^"')]+)\1\)(?:\s+format\(["']?woff2["']?\))?$/,
        )?.[2],
      range: decl("unicode-range"),
    });
  });

  assert.equal(faces.length, Object.keys(INTER_SUBSETS).length);
  for (const [subset, range] of Object.entries(INTER_SUBSETS)) {
    const face = faces.find((f) => f.range.split(/\s*,\s*/).includes(range));

    assert.ok(face, `no Inter face covers ${range} (${subset})`);
    assert.equal(face.family, "Inter", `${subset} face is not Inter`);
    assert.equal(
      face.src,
      `./Inter-${subset}-wght.woff2`,
      `${subset} face points to ${face.src}`,
    );
    assert.ok(
      fs.existsSync(path.join(FONTS_DIR, "inter", face.src)),
      `${face.src} is missing`,
    );
  }
});
