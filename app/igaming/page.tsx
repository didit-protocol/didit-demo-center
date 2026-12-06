import { Metadata } from "next";
import { Suspense } from "react";

import "@/styles/demos/live.css";
import "@/styles/demos/aurora.css";

import { AuroraDemo } from "@/components/igaming/aurora-demo";
import { HUB_AND_INDUSTRY_DEMOS } from "@/lib/seo";

export const metadata: Metadata = {
  title: HUB_AND_INDUSTRY_DEMOS.igaming.title,
  description: HUB_AND_INDUSTRY_DEMOS.igaming.description,
  alternates: { canonical: "/igaming" },
};

export default function IgamingPage() {
  return (
    <Suspense>
      <AuroraDemo />
    </Suspense>
  );
}
