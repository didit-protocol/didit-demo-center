import type { ProductDemo } from "@/lib/product-demos/define";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Clock3, CodeXml } from "lucide-react";

import { CodeBlock } from "./code-block";

import {
  availability,
  AVAILABILITY_LABEL,
  familyLabel,
  sessionCurl,
} from "@/lib/product-demos/define";
import { docs } from "@/lib/docs";
import { diditUrls } from "@/lib/didit/config";

/** A module glyph in the demo's DS v4 category colour. */
export function Glyph({
  demo,
  size = 22,
}: {
  demo: Pick<ProductDemo, "icon" | "glyph">;
  size?: number;
}) {
  return (
    <i
      aria-hidden
      className={`pd-glyph g-${demo.glyph}`}
      style={{
        width: size,
        height: size,
        maskImage: `url(/icons/modules/${demo.icon}.svg)`,
        WebkitMaskImage: `url(/icons/modules/${demo.icon}.svg)`,
      }}
    />
  );
}

export { DemoHeader as TopBar } from "@/components/hub/demo-header";

export function Crumbs() {
  return (
    <nav aria-label="Breadcrumb" className="pd-crumbs">
      <Link href="/#product-demos">
        <ArrowLeft aria-hidden size={16} /> All product demos
      </Link>
    </nav>
  );
}

export function Intro({
  demo,
  result,
}: {
  demo: ProductDemo;
  result?: string;
}) {
  const status = AVAILABILITY_LABEL[availability(demo)];

  return (
    <>
      <Link
        className="pd-eyebrow"
        href={`/?family=${demo.family}#product-demos`}
      >
        <Glyph demo={demo} size={22} />
        {familyLabel(demo.family)} · {demo.area}
      </Link>
      <h1>{demo.title}</h1>
      <p className="pd-lede">{result ?? demo.lede}</p>
      {!result && (
        <div className="pd-meta">
          <Status kind={status.kind} label={status.page} />
          {demo.mode === "sample" ? (
            <span>No data sent</span>
          ) : demo.workflow ? (
            <>
              <span>
                <Clock3 aria-hidden size={16} /> {demo.time.long}
              </span>
              <span>Free in the sandbox</span>
            </>
          ) : null}
        </div>
      )}
    </>
  );
}

export function ApiLink({ primary = false }: { primary?: boolean }) {
  return (
    <a className={`pd-btn ${primary ? "is-pri" : "is-sec"}`} href="#api-call">
      <CodeXml aria-hidden size={18} />
      View API example
    </a>
  );
}

function formatBody(body: string) {
  // Some examples use form fields instead of JSON.
  return body.startsWith("{")
    ? JSON.stringify(JSON.parse(body), null, 2)
    : body;
}

export function HowItWorks({ steps }: { steps: ProductDemo["steps"] }) {
  return (
    <section aria-labelledby="how-it-works" className="pd-section pd-how">
      <h2 id="how-it-works">How it works</h2>
      <ol className="pd-steps">
        {steps.map((step, index) => (
          <li key={step.title}>
            <span aria-hidden className="pd-n">
              {index + 1}
            </span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Details({ demo }: { demo: ProductDemo }) {
  const fixture = demo.mode === "sample" ? demo.fixture : null;
  const request = fixture?.request;
  const example = request
    ? [
        `${request.method} ${diditUrls.api}${request.path}`,
        request.body && formatBody(request.body),
      ]
        .filter(Boolean)
        .join("\n\n")
    : sessionCurl(
        diditUrls.api,
        demo.mode === "live" && demo.requiresPortrait,
      ).join("\n");

  return (
    <>
      <HowItWorks steps={demo.steps} />
      <section
        aria-labelledby="api-heading"
        className="pd-section pd-api"
        id="api-call"
        tabIndex={-1}
      >
        <div>
          <h2 id="api-heading">API example</h2>
          <p>
            {fixture
              ? "Compare the sample request with the decision your application would receive."
              : "Create a session on your server with your workflow ID. Pass the session URL to the web SDK to open verification."}
          </p>
          <ul aria-label="Products" className="pd-tags">
            {demo.tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
          <a
            className="pd-guide"
            href={docs(demo.docsPath)}
            rel="noreferrer"
            target="_blank"
          >
            {demo.title} documentation <ArrowUpRight aria-hidden size={16} />
          </a>
        </div>
        <div
          aria-label={
            fixture
              ? "The request and the response"
              : "The call behind this demo"
          }
          className="pd-code"
          role="group"
        >
          <CodeBlock
            code={example}
            title={fixture ? "Request" : "Create a session · cURL"}
          />
          {fixture ? (
            <CodeBlock code={formatBody(fixture.response)} title="Response" />
          ) : (
            <CodeBlock
              code={
                'import { DiditSdk } from "@didit-protocol/sdk-web"\n\nawait DiditSdk.shared.startVerification({ url })'
              }
              title="Open verification · JavaScript"
            />
          )}
        </div>
      </section>
    </>
  );
}

export function Status({
  kind,
  label,
}: {
  kind: "ok" | "rev" | "no" | "neu" | "line";
  label: string;
}) {
  return <span className={`pd-status is-${kind}`}>{label}</span>;
}
