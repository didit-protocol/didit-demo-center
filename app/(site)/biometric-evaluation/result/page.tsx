import type { Metadata } from "next";

import { EvaluationResult } from "@/components/biometric-evaluation/evaluation-result";

export const metadata: Metadata = {
  title: "Biometric evaluation result | Didit demos",
  description:
    "The outcome of a biometric evaluation run: Accepted or Not accepted, with the liveness and face match scores and the transaction log of this browser.",
  robots: { index: false, follow: true },
  alternates: { canonical: "/biometric-evaluation/result" },
};

export default function BiometricEvaluationResultPage() {
  return <EvaluationResult />;
}
