"use client";

import type { ConsoleTab } from "@/lib/didit/console";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ImageUp, Loader2, X } from "lucide-react";

import { ApiLink, Crumbs, Details, Glyph, Intro, Status } from "./parts";
import { VerificationPreview } from "./verification-preview";

import { ConsoleView } from "@/components/didit-live/console-view";
import { DiditRing } from "@/components/didit-live/icons";
import { LiveFeed } from "@/components/didit-live/live-feed";
import { openVerification } from "@/lib/didit/browser";
import { docs } from "@/lib/docs";
import { useDidit } from "@/lib/didit/provider";
import { WarmFlow } from "@/lib/didit/warm-flow";
import { useLive } from "@/lib/didit/use-live";
import {
  EXAMPLE_WORKFLOW_ID,
  type LiveDemo as Live,
  availability,
} from "@/lib/product-demos/define";
import {
  type DecisionView,
  consolePage,
  decisionEvents,
  readDecision,
  sessionEvent,
} from "@/lib/product-demos/decision";

type Phase = "intro" | "starting" | "verifying" | "reading" | "result";

const STATUS_KIND = {
  approved: "ok",
  review: "rev",
  declined: "no",
  pending: "neu",
} as const;

const MAX_PORTRAIT = 2 * 1024 * 1024;

function clock(at: number) {
  return new Date(at).toLocaleTimeString("en-GB", { hour12: false });
}

async function readJson(response: Response) {
  return (await response.json().catch(() => ({}))) as Record<string, unknown>;
}

export function LiveDemo({ demo }: { demo: Live }) {
  const { device } = useDidit();
  const live = useLive(`product-${demo.id}`);
  const [phase, setPhase] = React.useState<Phase>("intro");
  const [error, setError] = React.useState<string | null>(null);
  const [session, setSession] = React.useState<{
    id: string;
    vendorData: string;
    view: DecisionView;
  } | null>(null);
  const [portrait, setPortrait] = React.useState<{
    data: string;
    name: string;
  } | null>(null);
  const [consoleOpen, setConsoleOpen] = React.useState(false);
  const [tab, setTab] = React.useState("person");
  const [retryId, setRetryId] = React.useState<string | null>(null);
  const [readingFile, setReadingFile] = React.useState(false);
  const decisionRef = React.useRef<HTMLElement>(null);
  const launchRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (phase === "result") decisionRef.current?.focus();
  }, [phase]);
  const busy =
    phase === "starting" || phase === "verifying" || phase === "reading";
  const blocked =
    availability(demo) !== "live" || (demo.requiresPortrait && !portrait);

  /** Reads the decision, waiting a little while Didit finishes it. */
  const finish = React.useCallback(
    async (sessionId: string) => {
      setPhase("reading");
      setError(null);
      setRetryId(null);
      try {
        let body: Record<string, unknown> = {};

        for (let attempt = 0; attempt < 6; attempt += 1) {
          const response = await fetch(
            `/api/product-demos/${demo.id}/session?sessionId=${encodeURIComponent(sessionId)}`,
            { cache: "no-store" },
          );

          body = await readJson(response);
          if (
            !response.ok ||
            !body.decision ||
            typeof body.decision !== "object"
          ) {
            setRetryId(sessionId);
            setError(String(body.error ?? "The decision could not be read."));
            setPhase("intro");

            return;
          }
          const status = String((body.decision as { status?: string }).status);

          if (!["In Progress", "Not Started"].includes(status)) break;
          await new Promise((resolve) => window.setTimeout(resolve, 1500));
        }
        const decision = body.decision as Record<string, unknown>;
        const view = readDecision(decision);

        for (const event of decisionEvents(demo, sessionId, view))
          live.push(event);
        setSession({
          id: sessionId,
          vendorData: String(decision.vendor_data ?? ""),
          view,
        });
        setPhase("result");
      } catch {
        setError(
          "We couldn’t load your decision. Check your connection and try again.",
        );
        setRetryId(sessionId);
        setPhase("intro");
      }
    },
    [demo, live],
  );

  // The hosted flow's redirect (a phone, or a full-page return) lands here.
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("verificationSessionId");

    if (!sessionId) return;
    window.history.replaceState(null, "", window.location.pathname);
    void finish(sessionId);
    // Once, on the first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function start() {
    if (blocked || busy || readingFile) return;
    setRetryId(null);
    try {
      setPhase("starting");
      setError(null);
      const response = await fetch(`/api/product-demos/${demo.id}/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(portrait ? { portrait: portrait.data } : {}),
      });
      const body = await readJson(response);

      if (
        !response.ok ||
        typeof body.url !== "string" ||
        typeof body.sessionId !== "string"
      ) {
        setError(String(body.error ?? "The session could not be created."));
        setPhase("intro");

        return;
      }
      const sessionId = String(body.sessionId);

      live.push(sessionEvent(demo, sessionId));
      setPhase("verifying");
      const result = await openVerification(body.url);

      if (result.type === "completed")
        return finish(result.session?.sessionId ?? sessionId);
      setPhase("intro");
      setError(
        result.type === "cancelled"
          ? "You closed the verification before it finished. Start again whenever you like."
          : "The verification stopped before it finished. Try again.",
      );
    } catch {
      setPhase("intro");
      setError(
        "We couldn’t open verification. Check your connection and try again.",
      );
    }
  }

  function choosePortrait(file: File | undefined) {
    if (!file) return;
    setError(null);
    setPortrait(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type))
      return setError("Choose a JPEG, PNG or WebP photo.");
    if (file.size > MAX_PORTRAIT)
      return setError("The photo must be 2 MB or smaller.");
    const reader = new FileReader();

    setReadingFile(true);
    reader.onloadend = () => setReadingFile(false);
    reader.onerror = () =>
      setError("We couldn’t read this photo. Try a different one.");
    reader.onload = () => {
      setError(null);
      setPortrait({ data: String(reader.result), name: file.name });
    };
    reader.readAsDataURL(file);
  }

  function again() {
    setSession(null);
    setConsoleOpen(false);
    setTab("person");
    setPhase("intro");
    requestAnimationFrame(() => launchRef.current?.focus());
  }

  const integration = [
    "// the server creates the session for the signed-in user",
    `const { url } = await didit.sessions.create({ workflowId: "${EXAMPLE_WORKFLOW_ID}", vendorData: user.id })`,
    "// the browser opens the verification modal",
    "await startVerification({ url })",
  ];

  const tabs: ConsoleTab[] = React.useMemo(() => {
    if (!session) return [];
    const ours = live.events
      .filter((event) => event.id.endsWith(session.id))
      .slice()
      .reverse();
    const page = consolePage(demo, session.view, {
      vendorData: session.vendorData,
      device: device ? `${device.browser} on ${device.os}` : null,
      timeline: ours.map((event) => ({
        tone: event.tone as "ver",
        title: event.title,
        detail: event.detail,
        at: clock(event.at),
      })),
    });

    return [
      {
        id: "person",
        label: "Person",
        tone: "auth",
        note: `This is your Didit console. The ${demo.title.toLowerCase()} session you just ran is already here, with every check.`,
        page,
      },
      {
        id: "transaction",
        label: "Transaction",
        tone: "txn",
        note: "Transactions appear here when a demo sends them.",
        page: null,
        empty:
          "This demo sends no transactions. The Alder and Kestrel demos do.",
      },
      {
        id: "verification",
        label: "Verification",
        tone: "ver",
        note: `The ${demo.title.toLowerCase()} session, with every check Didit ran.`,
        page: { ...page, kind: "verification", section: "Sessions" },
      },
      {
        id: "device",
        label: "Device",
        tone: "sig",
        note: "The device and network this session ran on.",
        page: device
          ? {
              kind: "device",
              section: "Devices",
              record: device.persistentId.slice(0, 12),
              head: {
                title: `${device.browser} on ${device.os}`,
                id: device.persistentId.slice(0, 12),
                meta: [device.firstVisit ? "First seen today" : "Seen before"],
              },
              kpis: session.view.network
                ? [
                    {
                      label: "Network",
                      value: session.view.network.label.split(" · ")[0],
                    },
                  ]
                : [],
              blocks: [],
              side: {
                title: "Details",
                pairs: [
                  ["Browser", device.browser],
                  ["System", device.os],
                  ["Environment", "Sandbox"],
                ],
              },
              linked: [],
              nav: [{ label: "All devices" }],
            }
          : null,
        empty: "Device details are unavailable.",
      },
    ];
  }, [demo, device, live.events, session]);

  const view = phase === "result" ? session?.view : null;

  const result = view
    ? view.status === "pending"
      ? "The session is still pending. You can check for an updated decision below."
      : "Review the decision and open the console to see each check in your session."
    : undefined;

  return (
    <div data-mode="live" data-phase={phase} data-testid="product-demo">
      {demo.workflow && <WarmFlow />}
      <Crumbs />
      <div className="pd-hero">
        <div className="pd-copy">
          <Intro demo={demo} result={result} />
          {view && session ? (
            <>
              <section
                ref={decisionRef}
                aria-label="Decision"
                className="pd-card pd-decision"
                data-testid="decision"
                tabIndex={-1}
              >
                <header className="pd-card-h">
                  <span className="pd-tile">
                    <Glyph demo={demo} size={20} />
                  </span>
                  <b>Decision</b>
                  <Status
                    kind={STATUS_KIND[view.status]}
                    label={view.statusLabel}
                  />
                </header>
                <div className="pd-decision-b">
                  {view.portrait ? (
                    <img
                      alt="Your verification portrait"
                      className="pd-portrait"
                      src={view.portrait}
                    />
                  ) : null}
                  <dl>
                    {view.rows.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </section>
              <div className="pd-cta">
                <button
                  className="pd-btn is-pri"
                  type="button"
                  onClick={() => setConsoleOpen(true)}
                >
                  <DiditRing className="pd-ring" />
                  Open the console view
                </button>
                <button className="pd-btn is-sec" type="button" onClick={again}>
                  Run it again
                </button>
              </div>

              {view.status === "pending" && (
                <button
                  className="pd-guide"
                  type="button"
                  onClick={() => finish(session.id)}
                >
                  Refresh decision
                </button>
              )}
            </>
          ) : (
            <>
              {demo.requiresPortrait && demo.workflow && (
                <div className="pd-upload">
                  <label className="pd-portrait-pick">
                    {portrait ? (
                      <img alt="" src={portrait.data} />
                    ) : (
                      <ImageUp aria-hidden size={22} />
                    )}
                    <span>
                      <b>
                        {portrait ? portrait.name : "Choose a reference photo"}
                      </b>
                      <small>
                        {portrait
                          ? "Choose a different photo"
                          : "JPEG, PNG or WebP up to 2 MB"}
                      </small>
                    </span>
                    <input
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Choose a reference photo"
                      className="sr-only"
                      disabled={busy || readingFile}
                      type="file"
                      onChange={(event) => {
                        choosePortrait(event.currentTarget.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  {portrait && (
                    <button
                      aria-label="Remove photo"
                      disabled={busy}
                      type="button"
                      onClick={() => setPortrait(null)}
                    >
                      <X aria-hidden size={18} />
                    </button>
                  )}
                </div>
              )}
              {demo.requiresPortrait && demo.workflow && (
                <p className="pd-file-note">
                  Didit receives your reference photo when you start the demo.
                </p>
              )}
              <div className="pd-cta">
                {demo.workflow ? (
                  <button
                    ref={launchRef}
                    aria-live="polite"
                    className="pd-btn is-pri"
                    disabled={blocked || busy || readingFile}
                    type="button"
                    onClick={start}
                  >
                    {busy && (
                      <Loader2 aria-hidden className="animate-spin" size={18} />
                    )}
                    {phase === "reading"
                      ? "Reading decision…"
                      : phase === "starting"
                        ? "Starting demo…"
                        : phase === "verifying"
                          ? "Verifying…"
                          : "Start the demo"}
                    {!busy && <ArrowRight aria-hidden size={18} />}
                  </button>
                ) : (
                  <a
                    className="pd-btn is-pri"
                    href={docs(demo.docsPath)}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Read the guide <ArrowUpRight aria-hidden size={18} />
                  </a>
                )}
                <ApiLink />
              </div>
              {demo.id === "age-estimation" && (
                <Link className="pd-guide" href="/try-age-estimation">
                  Try the quick selfie demo <ArrowRight aria-hidden size={16} />
                </Link>
              )}
            </>
          )}
          {error && (
            <div className="pd-error" role="alert">
              {error}
              {retryId && (
                <button type="button" onClick={() => finish(retryId)}>
                  Retry decision
                </button>
              )}
            </div>
          )}
        </div>
        {view ? (
          <div className="pd-stage pd-feed">
            <LiveFeed
              events={live.events}
              integration={integration}
              person="You"
              onConsole={() => setConsoleOpen(true)}
            />
          </div>
        ) : (
          <VerificationPreview demo={demo} />
        )}
      </div>
      <Details demo={demo} />
      <ConsoleView
        app={{ name: "Didit demos", initial: "D" }}
        open={consoleOpen && tabs.length > 0}
        tab={tab}
        tabs={tabs}
        onClose={() => setConsoleOpen(false)}
        onTab={setTab}
      />
    </div>
  );
}
