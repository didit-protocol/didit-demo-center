import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// The website previews are standalone HTML documents. Resolve their local
// styles and scripts, including relative URLs inside embedded phone screens.
const root = "public/media/kiku";
const entries = new Set<string>();

for (const name of readdirSync(root, { recursive: true, encoding: "utf8" })) {
  if (!name.endsWith(".html")) continue;
  const html = readFileSync(join(root, name), "utf8");
  const documentUrl = new URL(name, "https://didit.me/media/kiku/");
  const base = new URL(
    html.match(/<base href="([^"]+)"/)?.[1] ?? "",
    documentUrl,
  );

  for (const [, file] of html.matchAll(/(?:src|href)="([^"]+\.(?:css|js))"/g)) {
    const url = new URL(file, base);

    if (url.origin === documentUrl.origin) entries.add("public" + url.pathname);
  }
}

export default {
  entry: [
    ...entries,
    // Loaded by the website controller and age capture worker at runtime.
    "public/media/kiku/f/product-videos/biometric-authentication/logo-sticks.js",
    "public/try-age-estimation/detector/worker.js",
    "public/try-age-estimation/detector/tiny-face-detector.js",
    "public/try-age-estimation/logo-sticks.js",
  ],
};
