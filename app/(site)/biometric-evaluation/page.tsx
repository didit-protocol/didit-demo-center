import type { Metadata } from "next";

import { EvaluationRun } from "@/components/biometric-evaluation/evaluation-run";

export const metadata: Metadata = {
  title: "Biometric evaluation | Didit demos",
  description:
    "Enrol a subject with a reference photo, then run live captures with active liveness and a 1:1 face match, and read each result as Accepted or Not accepted.",
  robots: { index: false, follow: true },
  alternates: { canonical: "/biometric-evaluation" },
};

export default function BiometricEvaluationPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-10">
      <EvaluationRun />
    </div>
  );
}
