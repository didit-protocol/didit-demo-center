import type {
  RuleState,
  SampleDemo as Sample,
  Verdict,
} from "@/lib/product-demos/define";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowDown,
  CircleCheck,
  CircleSlash,
  ArrowUpRight,
} from "lucide-react";

import { VerificationPreview } from "./verification-preview";
import { ApiLink, Crumbs, Details, Intro, Status } from "./parts";

import { docs } from "@/lib/docs";

/*
 * The ProductDemoSample board: a fixture decision with the rules behind it,
 * the request and the response, and the industry demo that runs it live.
 * Nothing is sent from this page.
 */

const VERDICT: Record<Verdict, { kind: "ok" | "rev" | "no"; label: string }> = {
  approved: { kind: "ok", label: "Approved" },
  review: { kind: "rev", label: "In review" },
  declined: { kind: "no", label: "Declined" },
};

const RULE: Record<RuleState, { kind: "ok" | "rev" | "no"; label: string }> = {
  passed: { kind: "ok", label: "Passed" },
  hit: { kind: "rev", label: "Hit" },
  declined: { kind: "no", label: "Declined" },
};

function RuleIcon({ state }: { state: RuleState }) {
  if (state === "passed")
    return <CircleCheck aria-hidden className="pd-ri is-ok" size={20} />;
  if (state === "declined")
    return <CircleSlash aria-hidden className="pd-ri is-no" size={20} />;

  return <AlertTriangle aria-hidden className="pd-ri is-rev" size={20} />;
}

export function SampleDemo({ demo }: { demo: Sample }) {
  const { fixture } = demo;
  const verdict = VERDICT[fixture.verdict];

  return (
    <div data-mode="sample" data-testid="product-demo">
      <Crumbs />
      <div className="pd-hero">
        <div className="pd-copy">
          <Intro demo={demo} />
          <div className="pd-cta">
            <a className="pd-btn is-pri" href="#sample-decision">
              View sample decision <ArrowDown aria-hidden size={17} />
            </a>
            <ApiLink />
          </div>
        </div>
        <VerificationPreview demo={demo} />
      </div>
      <div className="pd-section pd-example" id="sample-decision" tabIndex={-1}>
        <div>
          <h2>Sample decision</h2>
          <p>
            {demo.industry?.note ??
              "Explore the checks behind this result using sample data."}
          </p>
          {demo.industry ? (
            <Link className="pd-btn is-sec" href={demo.industry.route}>
              Open the {demo.industry.name} demo{" "}
              <ArrowRight aria-hidden size={17} />
            </Link>
          ) : (
            <a
              className="pd-btn is-sec"
              href={docs(demo.docsPath)}
              rel="noreferrer"
              target="_blank"
            >
              API reference <ArrowUpRight aria-hidden size={17} />
            </a>
          )}
        </div>
        <div className="pd-stage pd-sample-stage">
          <section aria-label="Sample decision" className="pd-card pd-sample">
            <header className="pd-card-h">
              <b>{demo.title}</b>
              <span>{fixture.ref}</span>
            </header>
            <div className="pd-sample-head">
              <strong>{fixture.headline}</strong>
              <div>
                <Status kind={verdict.kind} label={verdict.label} />
                {fixture.score ? (
                  <span className="pd-score">
                    {fixture.score.label} <b>{fixture.score.value}</b>
                  </span>
                ) : null}
              </div>
            </div>
            <ul className="pd-rules">
              {fixture.rules.map((rule) => (
                <li key={rule.title}>
                  <RuleIcon state={rule.state} />
                  <div>
                    <b>{rule.title}</b>
                    <span>{rule.detail}</span>
                  </div>
                  <span className={`is-${RULE[rule.state].kind}`}>
                    {RULE[rule.state].label}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <Details demo={demo} />
    </div>
  );
}
