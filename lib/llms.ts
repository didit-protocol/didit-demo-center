/**
 * demos.didit.me/llms.txt (https://llmstxt.org): the demos for AI answer
 * engines, built from the same pages as the sitemap (`indexablePages()`), so a
 * demo added to the sitemap is listed here too. Production only, like
 * app/robots.ts: staging answers 404. No `@/` imports: `npm test` loads it
 * straight from Node.
 */
import { PRODUCTION_URL } from "../config/site";

import { type IndexablePage, indexablePages } from "./seo";

const WEBSITE = "https://didit.me";
const DOCS = "https://docs.didit.me";

function line(page: IndexablePage, origin: string): string {
  const url = new URL(page.path, origin).toString();
  const guide = page.docs
    ? ` Guide: [${page.title} documentation](${page.docs})`
    : "";

  return `- [${page.title}](${url}): ${page.description}${guide}`;
}

/** The llms.txt document for `origin`, listing every indexable page. */
export function llmsTxt(origin: string = PRODUCTION_URL): string {
  const pages = indexablePages();
  const products = pages.filter((page) =>
    page.path.startsWith("/product-demos/"),
  );
  const hub = pages.filter((page) => page.path === "/");
  const selfie = pages.filter((page) => page.path === "/try-age-estimation");
  const bank = pages.filter((page) => page.path === "/bank");
  const industries = pages.filter(
    (page) =>
      page.path !== "/" &&
      !products.includes(page) &&
      !bank.includes(page) &&
      !selfie.includes(page),
  );

  return [
    "# Didit Demo Center",
    "",
    `> Demos of Didit identity verification, authentication, business verification and transaction monitoring: ${industries.length} fictional businesses running Didit end to end, and ${products.length} product demos.`,
    "",
    "Each industry demo walks through sign-up, verification, transactions and fraud on the Didit sandbox. Each product demo's line below says what it shows.",
    "",
    "## Industry demos",
    "",
    ...hub.map((page) => line(page, origin)),
    ...industries.map((page) => line(page, origin)),
    "",
    "## Selfie age estimation",
    "",
    ...selfie.map((page) => line(page, origin)),
    "",
    "## Bank Verification",
    "",
    ...bank.map((page) => line(page, origin)),
    "",
    "## Product demos",
    "",
    ...products.map((page) => line(page, origin)),
    "",
    "## Didit",
    "",
    `- [Didit website](${WEBSITE}): identity verification, AML screening, authentication and fraud prevention.`,
    `- [Didit pricing](${WEBSITE}/pricing): Didit's public prices.`,
    `- [Didit documentation](${DOCS}): API reference, SDKs and integration guides.`,
    "",
  ].join("\n");
}

/** GET /llms.txt for the site served at `siteUrl`: 404 anywhere but production. */
export function llmsResponse(siteUrl: string): Response {
  if (siteUrl !== PRODUCTION_URL) {
    return new Response("Not found\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new Response(llmsTxt(siteUrl), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
