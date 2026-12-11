import Link from "next/link";
import { ArrowRight, Landmark } from "lucide-react";

import "@/styles/demos/bank.css";

/** The hub's card for the Bank Verification demo (/bank). */
export function BankHubSection() {
  return (
    <section aria-labelledby="bank-hub-title" className="hub-sec" id="bank">
      <div className="hub-in">
        <Link className="bk-hub" href="/bank">
          <span className="bk-ico bk-ico-lg">
            <Landmark aria-hidden size={24} />
          </span>
          <span className="bk-hub-x">
            <span className="bk-badge">New</span>
            <b id="bank-hub-title">Bank Verification</b>
            <span>
              Instant bank verification, ongoing account data and
              multi-institution sharing, in an embedded iframe on the Didit
              sandbox.
            </span>
          </span>
          <span className="bk-hub-go">
            Try it <ArrowRight aria-hidden size={16} />
          </span>
        </Link>
      </div>
    </section>
  );
}
