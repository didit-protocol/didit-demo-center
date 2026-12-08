import { Metadata } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";

import "@/styles/demos/live.css";
import "@/styles/demos/alder.css";

import { AlderDemo } from "@/components/fintech/alder-demo";
import { HUB_AND_INDUSTRY_DEMOS } from "@/lib/seo";

/** Alder's own type: the bank's brand, never Didit's. */
const manrope = localFont({
  src: "../../styles/fonts/manrope/Manrope-latin-wght.woff2",
  variable: "--font-manrope",
  display: "swap",
  declarations: [{ prop: "font-family", value: "Manrope" }],
  weight: "400 800",
});

export const metadata: Metadata = {
  title: HUB_AND_INDUSTRY_DEMOS.fintech.title,
  description: HUB_AND_INDUSTRY_DEMOS.fintech.description,
  alternates: { canonical: "/fintech" },
};

export default function FintechPage() {
  return (
    <div className={manrope.variable} style={{ display: "contents" }}>
      <Suspense>
        <AlderDemo />
      </Suspense>
    </div>
  );
}
