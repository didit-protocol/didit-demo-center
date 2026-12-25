import { Metadata } from "next";

import "@/styles/demos/product-demos.css";
import "@/styles/demos/product-page.css";
import "@/styles/demos/bank.css";

import { DemoFooter } from "@/components/hub/demo-footer";
import { Crumbs, TopBar } from "@/components/product-demos/parts";
import { BankDemoPage } from "@/components/bank/bank-demo-page";
import { HUB_AND_INDUSTRY_DEMOS } from "@/lib/seo";

export const metadata: Metadata = {
  title: HUB_AND_INDUSTRY_DEMOS.bank.title,
  description: HUB_AND_INDUSTRY_DEMOS.bank.description,
  alternates: { canonical: "/bank" },
};

export default function BankPage() {
  return (
    <div className="bk pd pd-product g-txn">
      <TopBar />
      <main className="pd-main">
        <Crumbs />
        <BankDemoPage />
      </main>
      <DemoFooter />
    </div>
  );
}
