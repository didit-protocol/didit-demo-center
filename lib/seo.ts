/**
 * What search engines and AI crawlers may index on demos.didit.me
 * (CLAUDE.md, "URLs are permanent"). No `@/` imports: `npm test` loads it
 * straight from Node.
 */
import { docs } from "./docs";
import { PRODUCT_DEMOS } from "./product-demos/demos";

/** Flow plumbing, not pages: hosted-flow returns, Didit Authentication and the API. */
export const PRIVATE_PATHS = [
  "/api/",
  "/auth/",
  "/verification/callback",
  "/ibeta/callback",
  "/accs/callback",
  "/didit-captcha/callback",
];

/** An indexable page: its path and the title and description its metadata uses. */
export interface IndexablePage {
  path: string;
  title: string;
  description: string;
  /** The docs.didit.me guide for the product a demo shows. */
  docs?: string;
}

/**
 * The hub and the four industry demos. Their pages read `title` and
 * `description` from here, so page metadata, the sitemap and llms.txt agree.
 */
export const HUB_AND_INDUSTRY_DEMOS = {
  hub: {
    path: "/",
    title: "Didit Demo Center: four real products, Didit inside each one",
    description:
      "A casino, a bank, a marketplace and a crypto exchange running Didit end to end: sign-up, verification, transactions and fraud, live on the sandbox.",
  },
  fintech: {
    path: "/fintech",
    title: "Fintech demo: Alder",
    description:
      "A fictional neobank running Didit end to end: a passkey sign-up, KYC and AML before the IBAN, a 5,000 EUR transfer to a new payee confirmed with a passkey and released by a selfie, and an account takeover blocked at sign-in.",
  },
  igaming: {
    path: "/igaming",
    title: "iGaming demo: Aurora Play",
    description:
      "A fictional casino and sportsbook running Didit end to end: a passkey sign-up, an age check before the first bet, deposits held for an ID check at 2,000 EUR and bonus abuse caught by the device.",
  },
  marketplace: {
    path: "/marketplace",
    title: "Marketplace demo: Northmarket",
    description:
      "A fictional resale marketplace running Didit end to end: a passkey seller sign-up, KYB with each owner's ID before the first payout, a 1,497 EUR order waiting for a buyer age check and a second shop on the same device paused.",
  },
  cryptoExchange: {
    path: "/crypto-exchange",
    title: "Crypto exchange demo: Kestrel",
    description:
      "A fictional crypto exchange running Didit end to end: a passkey sign-up, KYC and AML before the first deposit, deposits screened by the sending wallet, a Travel Rule withdrawal with a selfie and a sanctioned wallet declined.",
  },
} as const satisfies Record<string, IndexablePage>;

/** Every product demo page, with the title and blurb its metadata uses and its docs guide. */
export function productDemoPages(): IndexablePage[] {
  return PRODUCT_DEMOS.map((demo) => ({
    path: `/product-demos/${demo.id}`,
    title: demo.title,
    description: demo.blurb,
    docs: docs(demo.docsPath),
  }));
}

/** Every indexable page. Moved paths (/modules, /product-demos) redirect and stay out. */
export function indexablePages(): IndexablePage[] {
  return [...Object.values(HUB_AND_INDUSTRY_DEMOS), ...productDemoPages()];
}

/** Every indexable path: what app/sitemap.ts and app/llms.txt list. */
export function indexablePaths(): string[] {
  return indexablePages().map((page) => page.path);
}
