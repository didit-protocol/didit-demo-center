/**
 * What search engines and AI crawlers may index on demos.didit.me
 * (CLAUDE.md, "URLs are permanent"). No `@/` imports: `npm test` loads it
 * straight from Node.
 */
import { DOC_PATHS, docs } from "./docs";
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
    title: "Didit Demo Center | Identity verification and fraud prevention",
    description:
      "Try Didit identity verification, age estimation and bank checks. Explore live demos, sample decisions and four complete industry experiences.",
  },
  selfie: {
    path: "/try-age-estimation",
    title: "How old do you look? | Didit Age Estimation",
    description:
      "Try Didit Age Estimation with one selfie. See an estimated age in years without an account or ID, or view a sample result without using your camera.",
    docs: docs("core-technology/age-estimation/overview"),
  },
  fintech: {
    path: "/fintech",
    title: "Fintech demo: Alder",
    description:
      "Alder, a fictional neobank on Didit: passkey sign-up, KYC and AML before the IBAN, a 5,000 EUR transfer released by a selfie and an account takeover blocked.",
  },
  bank: {
    path: "/bank",
    title: "Bank Verification demo: embedded Bank Link",
    docs: docs(DOC_PATHS.bankLink),
    description:
      "Bank Verification demo: connect one or several banks in an embedded Didit Bank Link iframe and see the holder, accounts, balances and recent transactions live.",
  },
  igaming: {
    path: "/igaming",
    title: "iGaming demo: Aurora Play",
    description:
      "Aurora Play, a fictional casino and sportsbook on Didit: passkey sign-up, an age check before the first bet, ID checks at 2,000 EUR and bonus abuse caught.",
  },
  marketplace: {
    path: "/marketplace",
    title: "Marketplace demo: Northmarket",
    description:
      "Northmarket, a fictional resale marketplace on Didit: passkey seller sign-up, KYB with each owner's ID before payout and a buyer age check on a 1,497 EUR order.",
  },
  cryptoExchange: {
    path: "/crypto-exchange",
    title: "Crypto exchange demo: Kestrel",
    description:
      "Kestrel, a fictional crypto exchange on Didit: passkey sign-up, KYC and AML before deposit, a Travel Rule withdrawal and a sanctioned wallet declined.",
  },
} as const satisfies Record<string, IndexablePage>;

/** Every product demo page, with the title and description its metadata uses and its docs guide. */
export function productDemoPages(): IndexablePage[] {
  return PRODUCT_DEMOS.map((demo) => ({
    path: `/product-demos/${demo.id}`,
    title: demo.title,
    description: demo.description,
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
