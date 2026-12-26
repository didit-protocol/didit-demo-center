import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronRight } from "lucide-react";

import { DemoFooter } from "./demo-footer";
import { IdentityArt } from "./identity-art";
import { WebsiteDots } from "./website-dots";
import { DemoSearch } from "./demo-search";

import { BankScreen } from "@/components/bank/bank-screen";
import { TopBar } from "@/components/product-demos/parts";
import { ProductDemosSection } from "@/components/product-demos/product-demos-section";
import { DEMOS } from "@/lib/didit/demos";
import { productCard } from "@/lib/product-demos/card";
import { PRODUCT_DEMOS } from "@/lib/product-demos/demos";
import {
  AVAILABILITY_LABEL,
  familyCounts,
  familyLabel,
  productDemoRoute,
} from "@/lib/product-demos/define";
import { siteConfig } from "@/config/site";
import { DOC_LINKS } from "@/lib/docs";

const cards = PRODUCT_DEMOS.map(productCard);
const featured = [
  {
    id: "age",
    title: "Age estimation",
    href: "/try-age-estimation",
    copy: "Find out how old you look with a selfie.",
    keywords: "face selfie camera age check",
  },
  {
    id: "identity",
    title: "Identity verification",
    href: "/product-demos/core-kyc",
    copy: "Scan an ID and match it to your selfie.",
  },
  {
    id: "bank",
    title: "Bank verification",
    href: "/bank",
    copy: "Check who owns a bank account.",
    keywords: "bank link open banking IBAN account balance",
  },
];

const industries: Record<string, { images: string[]; copy: string }> = {
  "aurora-play": {
    images: ["/demos/aurora/ap-hero.webp"],
    copy: "Check a player’s age before their first bet and catch repeat bonus claims.",
  },
  alder: {
    images: ["/demos/alder/alder-card.webp"],
    copy: "Open a bank account and approve a large transfer with a selfie.",
  },
  northmarket: {
    images: [
      "/demos/northmarket/nm-camera.webp",
      "/demos/northmarket/nm-lamp.webp",
      "/demos/northmarket/nm-bag.webp",
    ],
    copy: "Verify a seller’s business and its owners before the first payout.",
  },
  kestrel: {
    images: ["/demos/kestrel/coins.png"],
    copy: "Screen a wallet and see what happens when a withdrawal hits a sanctions rule.",
  },
};

const searchItems = [
  ...featured
    .filter((item) => item.id !== "identity")
    .map(({ title, href, keywords }) => ({
      title,
      href,
      keywords: keywords ?? "",
      detail: "Featured demo",
    })),
  ...PRODUCT_DEMOS.map((demo, i) => ({
    title: demo.title,
    href: productDemoRoute(demo),
    detail: AVAILABILITY_LABEL[cards[i].status].page,
    keywords: [
      familyLabel(demo.family),
      demo.area,
      demo.legacyId,
      ...demo.tags,
      demo.blurb,
      demo.id === "core-kyc" ? "identity verification document passport" : "",
      demo.family === "business" ? "KYB" : "",
    ].join(" "),
  })),
  ...DEMOS.map((demo) => ({
    title: demo.brand.name,
    href: demo.route,
    keywords: demo.copy.tagline + " " + industries[demo.id].copy,
    detail: demo.industry,
  })),
];

export function Hub() {
  return (
    <div className="hub pdh" data-testid="hub">
      <TopBar home />
      <main>
        <section aria-labelledby="hub-title" className="hub-hero">
          <WebsiteDots />
          <h1 id="hub-title">
            See Didit <em>in action.</em>
          </h1>
          <p>Try identity verification and fraud checks in your browser.</p>
          <DemoSearch items={searchItems} />
        </section>

        <div className="hub-in">
          <section aria-label="Featured demos" className="hub-featured">
            {featured.map((item) => (
              <Link
                key={item.id}
                className="hub-feature"
                href={item.href}
                id={item.id}
                prefetch={false}
              >
                <div aria-hidden className={`hub-art art-${item.id}`}>
                  {item.id === "age" ? (
                    <div className="age-examples">
                      {["left", "center", "right"].map((pose, i) => (
                        <figure key={pose}>
                          <img
                            alt=""
                            src={`/try-age-estimation/handheld-${pose}.webp`}
                          />
                          <figcaption>{[34, 29, 19][i]} years</figcaption>
                        </figure>
                      ))}
                    </div>
                  ) : item.id === "identity" ? (
                    <IdentityArt />
                  ) : (
                    <div className="bank-examples">
                      <BankScreen compact screen="picker" />
                      <BankScreen compact screen="verified" />
                    </div>
                  )}
                </div>
                <div className="hub-caption">
                  <h2>{item.title}</h2>
                  <p>{item.copy}</p>
                  <span className="hub-arrow">
                    <ArrowRight aria-hidden size={19} />
                  </span>
                </div>
              </Link>
            ))}
          </section>

          <ProductDemosSection cards={cards} counts={familyCounts(cards)} />

          <section
            aria-labelledby="industry-title"
            className="hub-section"
            id="demos"
          >
            <h2 id="industry-title">Industry demos</h2>
            <p>
              Step into a fictional app and follow each Didit decision in the
              live feed.
            </p>
            <div className="hub-industries">
              {DEMOS.map((demo) => (
                <Link
                  key={demo.id}
                  className="hub-industry"
                  href={demo.route}
                  prefetch={false}
                >
                  <div aria-hidden className="hub-window">
                    {industries[demo.id].images.map((src) => (
                      <img key={src} alt="" loading="lazy" src={src} />
                    ))}
                  </div>
                  <div className="hub-caption">
                    <h3>
                      {demo.industry} <span>· {demo.brand.name}</span>
                    </h3>
                    <p>{industries[demo.id].copy}</p>
                    <span className="hub-arrow">
                      <ArrowRight aria-hidden size={19} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
            <details id="how">
              <summary>
                How do industry demos work?
                <ChevronRight aria-hidden size={18} />
              </summary>
              <p>
                Sign up, verify your identity and try a transaction with
                simulated money. Open Didit live to see which checks ran, then
                switch to the console view to inspect the request, response and
                rules behind each decision.
              </p>
            </details>
          </section>

          <section className="hub-build" id="integrate">
            <div>
              <h2>Build your own flow</h2>
              <p>
                Choose your checks in the Didit Console and connect them to your
                app.
              </p>
            </div>
            <a className="pd-btn is-pri" href={siteConfig.links.console}>
              Start free <ChevronRight aria-hidden size={16} />
            </a>
            <a className="pd-btn is-sec" href={DOC_LINKS.quickStart}>
              Read the docs <ArrowUpRight aria-hidden size={16} />
            </a>
          </section>
        </div>
      </main>
      <DemoFooter />
    </div>
  );
}
