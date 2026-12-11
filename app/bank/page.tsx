import { Metadata } from "next";
import Link from "next/link";

import "@/styles/demos/bank.css";

import { BankDemoPage } from "@/components/bank/bank-demo-page";
import { siteConfig } from "@/config/site";
import { DOC_PATHS, docs } from "@/lib/docs";
import { HUB_AND_INDUSTRY_DEMOS } from "@/lib/seo";

export const metadata: Metadata = {
  title: HUB_AND_INDUSTRY_DEMOS.bank.title,
  description: HUB_AND_INDUSTRY_DEMOS.bank.description,
  alternates: { canonical: "/bank" },
};

export default function BankPage() {
  return (
    <div className="bk">
      <header className="bk-nav">
        <Link href="/">Didit Demo Center</Link>
        <span aria-hidden>/</span>
        <b>Bank Verification</b>
      </header>
      <main className="bk-main">
        <p className="bk-eyebrow">Demo Center · Sandbox</p>
        <h1>Bank Verification and Bank Link, embedded.</h1>
        <p className="bk-lede">
          This demo uses Didit Bank Verification and Bank Link: connect one or
          several banks in an embedded iframe, then see the verified holder,
          accounts, balances and recent transactions Didit returns. Read about{" "}
          <a href={`${siteConfig.links.website}/products/bank-verification`} rel="noreferrer" target="_blank">
            Didit Bank Verification
          </a>{" "}
          and its{" "}
          <a href={docs(DOC_PATHS.bankVerification)} rel="noreferrer" target="_blank">
            pricing and API guide
          </a>
          .
        </p>
        <BankDemoPage />
      </main>
    </div>
  );
}
