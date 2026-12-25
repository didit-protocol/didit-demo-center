/**
 * Sync the product illustrations from the Kiku website checkout. Run with
 * node scripts/sync-demo-media.mjs ../fe-didit-website-KikuEdit
 *
 * Each visual runs in its own document so its original CSS variables, IDs,
 * pointer handlers and nested verification screens stay local to the preview.
 * No website navigation, tracking scripts or remote embeds are copied.
 */
import fs from "node:fs";
import path from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { createHash } from "node:crypto";
import { stripTypeScriptTypes } from "node:module";

const root = path.resolve(process.argv[2] ?? "../fe-didit-website-KikuEdit");
const src = (file) => fs.readFileSync(path.join(root, file), "utf8");
const unpack = (file) =>
  brotliDecompressSync(fs.readFileSync(path.join(root, "src/data/kiku", file)));
const index = JSON.parse(src("src/data/kiku/index.json"));
const pages = unpack("pages.br");
const base = "/media/kiku";
const review = base + "/f/website-v6-review";
const scenes = {
  "/solutions/full-kyc-onboarding": [
    "ivh-wrap",
    "idv-next/bento.js",
    "idv-next/iv.js",
  ],
  "/products/liveness": ["lv-hero-v", "lv"],
  "/products/age-estimation": ["aeh-wrap", "ae"],
  "/solutions/age-verification": [
    "av-hero-r",
    "solutions-next/age-verification/av.js",
  ],
  "/products/proof-of-address": ["poh-wrap", "poa"],
  "/products/questionnaires": ["qh-wrap", "qn"],
  "/products/face-search-1ton": ["fs-stage", "fs"],
  "/products/device-ip-analysis": ["dph-wrap", "dp"],
  "/products/biometric-authentication": ["bah-wrap", "ba"],
  "/solutions/biometric-2fa": [
    "bf-hero-r",
    "solutions-next/biometric-2fa/bf.js",
  ],
  "/products/phone-verification": ["pvh-wrap", "pv"],
  "/products/bot-protection": ["bph-wrap", "bp"],
  "/products/business-verification": ["kh-wrap", "kyb"],
  "/products/shareholders-and-ubos": ["kh-wrap ub-wrap", "ub"],
  "/products/transaction-monitoring": ["tm-flow"],
  "/products/wallet-screening": ["wsh-wrap", "ws"],
  "/products/aml-screening": ["ash-wrap"],
};

const seen = new Set();
const origin = "https://didit.me";
function write(url, contents) {
  const file = path.join("public", url);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}
function assets(markup, parent) {
  const href = markup.match(/<base href="([^"]+)"/)?.[1];
  const relative = new URL(href ?? "", origin + parent);
  for (const match of markup.matchAll(
    /(?:\b(?:src|poster|data-depth|data-m)=["']|url\(\s*["']?)([^"'()\s]+?\.(?:png|avif|gif|webp|jpe?g|svg|mp4|webm|woff2?|html|css|js))(?:[?#][^"'()\s]*)?["')]/gi,
  )) {
    const url = new URL(match[1], relative);
    if (url.origin === origin) copy(url.pathname);
  }
  for (const [, css] of markup.matchAll(/<link[^>]*href="([^"]+\.css)"/g))
    copy(new URL(css, relative).pathname);
}
function copy(url) {
  if (seen.has(url)) return;
  seen.add(url);
  if (!url.startsWith(base + "/"))
    throw new Error("Unexpected website asset " + url);
  const bytes = fs.readFileSync(path.join(root, "public", url));
  if (url.endsWith(".html")) assets(bytes.toString(), url);
  write(url, bytes);
}

// The website builds its animated payment lanes from the packed payment data
// at render time. Run that same pure transform while syncing.
const flow = src("src/components/kiku/transaction-flow.ts");
const transform = stripTypeScriptTypes(
  flow.slice(flow.indexOf("export function prepareTransactionFlow")),
);
const { prepareTransactionFlow } = await import(
  "data:text/javascript," + encodeURIComponent(transform)
);

for (const [route, [marker, ...controllers]] of Object.entries(scenes)) {
  const [offset, length] = index[route];
  const page = JSON.parse(pages.subarray(offset, offset + length));
  const name = route.split("/").pop();
  const doc = base + "/scenes/" + name + ".html";
  const hero = page.body.split("</section>")[0].replace(/<!--[\s\S]*?-->/g, "");
  const lead = hero.indexOf('<div class="co-lead"');
  const start = hero.search(
    new RegExp('<(?:div|figure) class="' + marker + '"'),
  );
  if (lead < 0 || start <= lead)
    throw new Error("Website layout changed for " + route);
  let html = (hero.slice(0, lead) + hero.slice(start) + "</section>")
    .replace(/<canvas class="co-dots"[^>]*><\/canvas>/g, "")
    .replace(/\saria-labelledby="[^"]+"/, "")
    .replace(/(?:\.\.\/)+landing-next\/(media|assets)\//g, base + "/$1/")
    .replaceAll(
      review + "/landing-next/assets/bento/",
      base + "/assets/bento/",
    )
    .replace(
      'data-depth="media/depth-live.png"',
      'data-depth="' + review + '/products-next/liveness/media/depth-live.png"',
    )
    .replace(/<(?:img|iframe)\b[^>]+>/g, (tag) =>
      tag
        .replace('loading="lazy"', 'loading="eager"')
        // The bento controller reads data-src again when resetting a card.
        .replace(/ data-src="([^"]+)"/, ' src="$1" data-src="$1"'),
    );
  // Keep the Demo Center's supplier-neutral public wording.
  html = html.replace("KvK 00000001", "Registry number 00000001");
  if (name === "wallet-screening")
    html += page.body.match(
      /<script type="application\/json" data-ws-data>[\s\S]*?<\/script>/,
    )[0];
  const styles = [
    base + "/css/base.css",
    base + "/css/shared.css",
    ...page.stylesheets,
  ];
  styles.forEach(copy);
  const head = page.headStyles;
  const headFile =
    base +
    "/css/hero-" +
    createHash("sha256").update(head).digest("hex").slice(0, 10) +
    ".css";
  write(headFile, head);
  styles.push(headFile);
  if (name === "transaction-monitoring") {
    html = prepareTransactionFlow(html);
    if (!html.includes("data-payment-flow"))
      throw new Error("Missing payment lanes");
    styles.push(base + "/css/transaction-flow.css");
    write(styles.at(-1), src("src/components/kiku/transaction-flow.css"));
  }
  assets(html, doc);
  const js = controllers.map(
    (file) =>
      review +
      "/" +
      (file.endsWith(".js")
        ? file
        : "products-next/" + name + "/" + file + ".js"),
  );
  if (name === "full-kyc-onboarding")
    js.unshift(base + "/f/motion-kit/verified-check.js");
  js.forEach(copy);
  const css = styles
    .map((url) => '<link rel="stylesheet" href="' + url + '">')
    .join("\n");
  const scripts = js
    .map((url) => '<script src="' + url + '"></script>')
    .join("\n");
  write(
    doc,
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Didit · ${name}</title>
${css}
<link rel="stylesheet" href="/demos/scene.css">
</head><body data-scene="${name}">
<div class="ln-page" data-kiku-shell><div id="main-content" data-page-hero><div data-detail-page>
${html}</main></div></div></div>
${scripts}
<script src="/demos/scene.js"></script>
</body></html>\n`,
  );
}
// Dependencies loaded dynamically by the phone, bento and status bar styles.
copy(base + "/assets/bento/id-front-ovi.webp");
copy(base + "/assets/bento/id-back-ovi.webp");
copy(base + "/f/product-videos/biometric-authentication/logo-sticks.js");
copy(review + "/landing-next/media/status-bar.svg");
for (const font of ["1dc044f4824f", "85d59a2f40a8"]) {
  copy(review + "/landing-next/media/how/phone/media/" + font + ".woff2");
}
copy(base + "/fonts/DiditGrotesk-English.woff2");
copy(base + "/fonts/DiditGrotesk-Web.woff2");
console.log(
  "Synced",
  Object.keys(scenes).length,
  "website scenes and",
  seen.size,
  "source files.",
);
