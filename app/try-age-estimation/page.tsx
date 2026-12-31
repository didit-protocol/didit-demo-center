import type { Metadata } from "next";

import AgeCheck from "@/components/try-age-estimation/AgeCheck";
import { HUB_AND_INDUSTRY_DEMOS } from "@/lib/seo";

export const metadata: Metadata = {
  title: { absolute: HUB_AND_INDUSTRY_DEMOS.selfie.title },
  description: HUB_AND_INDUSTRY_DEMOS.selfie.description,
  alternates: { canonical: "/try-age-estimation" },
};

export default function Page() {
  return <AgeCheck />;
}
