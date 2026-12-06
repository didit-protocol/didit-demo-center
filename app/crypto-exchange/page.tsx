import { Metadata } from "next";
import { Suspense } from "react";

import "@/styles/demos/live.css";
import "@/styles/demos/kestrel.css";

import {
  fontKestrelMono,
  fontKestrelSans,
} from "@/components/crypto-exchange/fonts";
import { KestrelDemo } from "@/components/crypto-exchange/kestrel-demo";
import { HUB_AND_INDUSTRY_DEMOS } from "@/lib/seo";

export const metadata: Metadata = {
  title: HUB_AND_INDUSTRY_DEMOS.cryptoExchange.title,
  description: HUB_AND_INDUSTRY_DEMOS.cryptoExchange.description,
  alternates: { canonical: "/crypto-exchange" },
};

export default function CryptoExchangePage() {
  return (
    <div className={`${fontKestrelSans.variable} ${fontKestrelMono.variable}`}>
      <Suspense>
        <KestrelDemo />
      </Suspense>
    </div>
  );
}
