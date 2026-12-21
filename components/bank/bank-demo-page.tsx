"use client";

import * as React from "react";
import {
  ArrowRight,
  ChevronDown,
  Landmark,
  SlidersHorizontal,
} from "lucide-react";

import {
  BankLinkIframeModal,
  clearResumeRecord,
  readResumeRecord,
  saveResumeRecord,
  type BankResume,
} from "./bank-link-iframe-modal";
import {
  BankConnected,
  BankSyncing,
  BankWorkflowResult,
  type BankConnection,
  type WorkflowResult,
} from "./bank-results";
import { BankPreview, BankDetails } from "./bank-preview";

import { ApiLink, Status } from "@/components/product-demos/parts";
import { siteConfig } from "@/config/site";
import { openVerification } from "@/lib/didit/browser";
import { BANK_COUNTRIES, hostedOrigin } from "@/lib/bank/config";
import { normalizeRunIds } from "@/lib/bank/runs";

type Mode = "link" | "workflow";
type Access = "ongoing" | "one_time";

const SETTINGS_KEY = "didit-bank-demo-settings";

interface Settings {
  mode: Mode;
  access: Access;
  country: string;
  /** A workflow whose decision is still being waited for. */
  workflowId: string | null;
}

function savedSettings(): Partial<Settings> {
  try {
    const value = JSON.parse(
      window.sessionStorage.getItem(SETTINGS_KEY) ?? "null",
    );

    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function saveSettings(settings: Settings) {
  try {
    window.sessionStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable.
  }
}

const isUuidLike = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

async function readJson(url: string) {
  try {
    const response = await fetch(url, { cache: "no-store" });
    const data = await response.json().catch(() => null);

    return { ok: response.ok, status: response.status, data };
  } catch {
    // Offline or blocked: status 0 is retryable, never "not found".
    return { ok: false, status: 0, data: null };
  }
}

/** A refusal that will not change on a retry (not found, not yours, gone). */
/**
 * A refusal about the record itself that will not change on a retry. A 401 is
 * the server's own credential failing, a 408 or 429 is transient: those retry.
 */
const isDefinite = (status: number) =>
  status >= 400 && status < 500 && ![401, 408, 429].includes(status);

type Settled =
  | { kind: "connections"; ids: string[] }
  | { kind: "syncing" }
  | { kind: "unfinished" }
  | { kind: "transient" }
  | { kind: "ended"; message: string };

/** The connections a link produced; a finished link may need a moment to settle. */
async function settleLink(linkId: string, known: string[]): Promise<Settled> {
  if (known.length) return { kind: "connections", ids: known };

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const { ok, status, data } = await readJson(
      `/api/bank/links/${encodeURIComponent(linkId)}`,
    );

    if (!ok) {
      // Only a definite answer ends the link; a 429 or 5xx is asked again.
      return isDefinite(status)
        ? { kind: "ended", message: "That bank link could not be found." }
        : { kind: "transient" };
    }
    if (data?.connection_id) {
      return { kind: "connections", ids: [data.connection_id as string] };
    }

    const state = typeof data?.status === "string" ? data.status : null;

    if (state === "failed" || state === "cancelled" || state === "expired") {
      return {
        kind: "ended",
        message: "The link ended before a bank was connected.",
      };
    }
    // Only a completed link is worth waiting for.
    if (state !== "completed") return { kind: "unfinished" };
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  return { kind: "syncing" };
}

const KEPT_KEY = "didit-bank-demo-connections";

/** One finished or running Bank Link, in the order it was started. */
interface Run {
  seq: number;
  linkId: string;
  /** The connections it produced; empty until its link is settled. */
  ids: string[];
  /** A read of it failed (an HTTP or network error) and waits for a retry. */
  failed?: boolean;
  /** Its link finished but the connection is still settling: not an error. */
  pending?: boolean;
  /** Whether one bank or several was allowed when it first committed. */
  multi?: boolean;
}

interface Kept {
  /** Connections shown, plus shown ones not read back yet. */
  shown: string[];
  /** Runs not yet shown, oldest first. */
  runs: Run[];
  /** The run whose result is shown (0: restored from before), and the last one started. */
  shownSeq: number;
  seq: number;
  multiple: boolean;
}

/** What a full-page bank hop or a refresh must bring back. */
function keepConnections(kept: Kept) {
  try {
    window.sessionStorage.setItem(KEPT_KEY, JSON.stringify(kept));
  } catch {
    // Storage can be unavailable.
  }
}

function keptConnections(): Kept {
  const strings = (value: unknown) =>
    Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string")
      : [];

  try {
    const value = JSON.parse(window.sessionStorage.getItem(KEPT_KEY) ?? "null");

    if (value && typeof value === "object") {
      const runs: Run[] = (Array.isArray(value.runs) ? value.runs : []).flatMap(
        (run: Record<string, unknown>) =>
          typeof run?.linkId === "string" && typeof run.seq === "number"
            ? [
                {
                  seq: run.seq,
                  linkId: run.linkId,
                  ids: normalizeRunIds(
                    strings(run.ids),
                    typeof run.multi === "boolean" ? run.multi : undefined,
                  ),
                  failed: run.failed === true,
                  pending: run.pending === true,
                  multi: typeof run.multi === "boolean" ? run.multi : undefined,
                },
              ]
            : [],
      );

      return {
        shown: strings(value.shown),
        runs,
        shownSeq: typeof value.shownSeq === "number" ? value.shownSeq : 0,
        seq: Math.max(
          typeof value.seq === "number" ? value.seq : 0,
          ...runs.map((run) => run.seq),
        ),
        multiple: value.multiple !== false,
      };
    }
  } catch {
    // Falls through to nothing kept.
  }

  return { shown: [], runs: [], shownSeq: 0, seq: 0, multiple: true };
}

type Fetched =
  | { kind: "ok"; connection: BankConnection }
  | { kind: "gone" }
  | { kind: "retry" };

async function fetchConnection(id: string): Promise<Fetched> {
  const { ok, status, data } = await readJson(
    `/api/bank/connections/${encodeURIComponent(id)}`,
  );

  if (ok && data?.institution)
    return { kind: "ok", connection: data as BankConnection };

  return isDefinite(status) ? { kind: "gone" } : { kind: "retry" };
}

export function BankDemoPage() {
  const [mode, setMode] = React.useState<Mode>("link");
  const [access, setAccess] = React.useState<Access>("ongoing");
  const [multiple, setMultipleState] = React.useState(true);
  const [email, setEmail] = React.useState("");
  const [country, setCountry] = React.useState("auto");
  const [modal, setModal] = React.useState(false);
  const [resume, setResume] = React.useState<
    (BankResume & { code: string }) | null
  >(null);
  const [connections, setConnections] = React.useState<BankConnection[]>([]);
  const [workflow, setWorkflow] = React.useState<WorkflowResult | null>(null);
  const [workflowId, setWorkflowId] = React.useState<string | null>(null);
  // Independent counters: one read finishing never clears another's indicator.
  const [connectionReads, setConnectionReads] = React.useState(0);
  const [workflowChecks, setWorkflowChecks] = React.useState(0);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [starting, setStarting] = React.useState(false);
  // True once the stored choices are applied: nothing is written before that.
  const [hydrated, setHydrated] = React.useState(false);
  const [outstanding, setOutstanding] = React.useState(0);
  const [pendingRuns, setPendingRuns] = React.useState(0);
  // The first read of what a previous visit left is still going.
  const [restoring, setRestoring] = React.useState(true);

  const opener = React.useRef<HTMLElement | null>(null);
  const resultHeading = React.useRef<HTMLHeadingElement>(null);
  const multipleRef = React.useRef(true);
  const shownRef = React.useRef<BankConnection[]>([]);
  // Shown ids not read back yet stay here until each read resolves.
  const lostRef = React.useRef<string[]>([]);
  // Runs not shown yet, oldest first; seq grows with every run started.
  const runsRef = React.useRef<Run[]>([]);
  const seqRef = React.useRef(0);
  // The newest run whose result is shown: an older run can never replace it.
  const shownSeqRef = React.useRef(0);
  // False after unmount: a page that is gone must not write storage or state.
  const mountedRef = React.useRef(false);

  const linkMode = mode === "link";
  const emailValid =
    !linkMode || !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  // Connect waits for the first restore too, so a new run never races it.
  const syncing = connectionReads > 0 || workflowChecks > 0;
  const busy = starting || syncing || modal || restoring;
  const reading = starting || syncing || restoring;
  const canStart = emailValid && !busy;
  // Unread ids are failures only once no read is in flight.
  const canRetry = !reading && outstanding > 0;
  // A workflow still waiting is its own state, never a connection failure.
  const workflowPending = !reading && !!workflowId;

  const params = React.useMemo(
    () => ({
      access,
      country,
      ...(email ? { end_user_email: email } : {}),
    }),
    // Read when the modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modal],
  );

  // The choices a full-page bank return must find again; written only after
  // the stored ones were applied.
  React.useEffect(() => {
    if (hydrated) saveSettings({ mode, access, country, workflowId });
  }, [hydrated, mode, access, country, workflowId]);

  /** Saves what a full-page hop or a refresh must bring back. */
  function persist() {
    if (!mountedRef.current) return;
    keepConnections({
      shown: [...shownRef.current.map((item) => item.id), ...lostRef.current],
      runs: runsRef.current,
      shownSeq: shownSeqRef.current,
      seq: seqRef.current,
      multiple: multipleRef.current,
    });
    setOutstanding(
      lostRef.current.length +
        runsRef.current.filter((run) => run.failed).length,
    );
    setPendingRuns(
      runsRef.current.filter((run) => run.pending && !run.failed).length,
    );
  }

  function setMultiple(value: boolean) {
    multipleRef.current = value;
    setMultipleState(value);
    persist();
  }

  function show(next: BankConnection[]) {
    shownRef.current = next;
    setConnections(next);
    persist();
  }

  /** A run is tracked from the moment its link exists until it is shown or ends. */
  function trackRun(linkId: string): Run {
    const kept = runsRef.current.find((run) => run.linkId === linkId);

    if (kept) return kept;

    seqRef.current += 1;

    const run: Run = { seq: seqRef.current, linkId, ids: [] };

    runsRef.current = [...runsRef.current, run];
    persist();

    return run;
  }

  function releaseRun(linkId: string) {
    runsRef.current = runsRef.current.filter((run) => run.linkId !== linkId);
    persist();
  }

  /** Puts focus back on the button that was clicked, or on the result when it is gone. */
  function returnFocus() {
    window.setTimeout(() => {
      const target = opener.current;

      (target &&
      document.contains(target) &&
      !(target as HTMLButtonElement).disabled
        ? target
        : resultHeading.current
      )?.focus();
    }, 0);
  }

  /** Reads earlier connections back; an id a newer result retired is dropped, whatever the toggle says now. */
  async function restoreShown(ids: string[]) {
    const answers = await Promise.all(ids.map(fetchConnection));

    if (!mountedRef.current) return;

    // A newer single-bank result clears `lostRef`: only ids still in it apply.
    const live = ids.filter((id) => lostRef.current.includes(id));
    const found = answers.flatMap((a, index) =>
      a.kind === "ok" && live.includes(ids[index]) ? [a.connection] : [],
    );
    const again = live.filter(
      (id) => answers[ids.indexOf(id)].kind === "retry",
    );

    lostRef.current = [
      ...lostRef.current.filter((id) => !ids.includes(id)),
      ...again,
    ];
    if (found.length) {
      show([
        ...shownRef.current.filter(
          (item) => !found.some((f) => f.id === item.id),
        ),
        ...found,
      ]);
    } else {
      persist();
    }
    if (again.length) setNotice("Some earlier connections could not be read.");
  }

  /** Reads a run's connections and shows them; one bank allowed retires only older runs. */
  async function commitRun(run: Run) {
    const answers = await Promise.all(run.ids.map(fetchConnection));

    if (!mountedRef.current) return;
    // Released meanwhile, or beaten by a newer result already shown.
    if (!runsRef.current.some((item) => item.linkId === run.linkId)) return;
    const found = answers.flatMap((a) =>
      a.kind === "ok" ? [a.connection] : [],
    );
    const again = run.ids.filter((_, index) => answers[index].kind === "retry");
    const gone = answers.filter((a) => a.kind === "gone").length;

    run.ids = again;
    run.failed = again.length > 0;
    run.pending = false;
    if (found.length) {
      // Decided once, when the run first commits, and kept for its retries.
      const runMulti = run.multi ?? multipleRef.current;
      const previous = shownSeqRef.current;

      run.multi = runMulti;
      shownSeqRef.current = Math.max(previous, run.seq);
      if (runMulti || run.seq < previous) {
        // Several banks allowed, or an older run finishing late: merge, and
        // never replace the newer result.
        show([
          ...shownRef.current.filter(
            (item) => !found.some((f) => f.id === item.id),
          ),
          ...found,
        ]);
      } else {
        // One bank for this run: its latest connection stands alone, replacing
        // every older result (a retry of the same run yields [B2], not [B1, B2]);
        // older unread banks and older runs are retired, newer runs stay.
        if (run.seq > previous) {
          lostRef.current = [];
          runsRef.current = runsRef.current.filter(
            (item) => item.seq >= run.seq,
          );
        }
        show(found.slice(-1));
      }
    }
    if (!again.length)
      runsRef.current = runsRef.current.filter((item) => item !== run);
    persist();
    if (again.length) setNotice("The connection could not be read.");
    else if (gone && !found.length) {
      setNotice("The connection from this run can no longer be read.");
    }
  }

  /** Settles a run's link into connections, then shows them. */
  async function resolveRun(
    linkId: string,
    known: string[],
    onlyTracked = false,
  ) {
    // A retry or restore never brings back a run a newer result retired.
    if (onlyTracked && !runsRef.current.some((run) => run.linkId === linkId))
      return;

    const run = trackRun(linkId);

    // One or many is decided now, so a one-bank run only ever tracks its winner.
    run.multi ??= multipleRef.current;
    if (known.length && !run.ids.length) {
      run.ids = normalizeRunIds(known, run.multi);
      persist();
    }
    if (!run.ids.length) {
      const settled = await settleLink(linkId, []);

      if (!mountedRef.current) return;
      // A run a newer result retired meanwhile publishes nothing, not even a failure.
      if (!runsRef.current.includes(run)) return;
      if (settled.kind === "ended" || settled.kind === "unfinished") {
        releaseRun(linkId);
        setNotice(
          settled.kind === "ended"
            ? settled.message
            : "The bank connection was not finished. Connect again when you are ready.",
        );

        return;
      }
      if (settled.kind === "transient" || settled.kind === "syncing") {
        // The run stays tracked and is asked again: no second consent.
        // Still settling is pending, not an error; only a failed request is.
        run.failed = settled.kind === "transient";
        run.pending = settled.kind === "syncing";
        persist();
        setNotice(
          settled.kind === "syncing"
            ? "The bank is connected, but its data is not ready yet."
            : "The connection could not be checked right now.",
        );

        return;
      }
      // Saved before it is read, so a refresh while its data loads loses nothing.
      run.ids = normalizeRunIds(settled.ids, run.multi);
      persist();
    }
    await commitRun(run);
  }

  async function load(linkId: string, known: string[]) {
    setConnectionReads((n) => n + 1);
    setNotice(null);
    try {
      await resolveRun(linkId, known);
    } catch {
      setNotice("The connection could not be read. Check your connection.");
    } finally {
      setConnectionReads((n) => n - 1);
    }
  }

  /** Back from a full-page bank hop, a workflow callback or a refresh. */
  React.useEffect(() => {
    mountedRef.current = true;
    // Everything stored is applied first, synchronously, before any write.
    const kept = keptConnections();
    const settings = savedSettings();
    const query = new URLSearchParams(window.location.search);
    const code = query.get("didit_resume");
    const sessionId = query.get("verificationSessionId");
    const callbackId = sessionId && isUuidLike(sessionId) ? sessionId : null;
    const waitingId =
      typeof settings.workflowId === "string" && isUuidLike(settings.workflowId)
        ? settings.workflowId
        : null;

    multipleRef.current = kept.multiple;
    setMultipleState(kept.multiple);
    lostRef.current = kept.shown;
    runsRef.current = kept.runs;
    seqRef.current = kept.seq;
    shownSeqRef.current = kept.shownSeq;

    const choices = {
      mode: callbackId
        ? "workflow"
        : settings.mode === "workflow"
          ? "workflow"
          : "link",
      access: settings.access === "one_time" ? "one_time" : "ongoing",
      country: typeof settings.country === "string" ? settings.country : "auto",
      workflowId: callbackId ?? waitingId,
    } as const;

    setMode(choices.mode);
    setAccess(choices.access);
    setCountry(choices.country);
    setWorkflowId(choices.workflowId);
    // A callback's session id is saved before it leaves the address bar.
    if (callbackId) saveSettings(choices);

    if (code || sessionId) {
      query.delete("didit_resume");
      query.delete("verificationSessionId");
      query.delete("status");
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${query.toString() ? `?${query}` : ""}`,
      );
    }

    // A blocked-popup hop returns with ?didit_resume=: the code stays on record
    // until the frame redeems it, then the frame reopens at the step after the bank.
    const record = readResumeRecord();
    const withCode = code
      ? record
        ? { ...record, code }
        : null
      : record?.code
        ? { ...record, code: record.code }
        : null;

    if (withCode && hostedOrigin(withCode.origin)) {
      saveResumeRecord(withCode);
      setResume(withCode as BankResume & { code: string });
      setModal(true);
    } else if (code) {
      setNotice(
        "That bank step could not be resumed. Connect again when you are ready.",
      );
    }
    setHydrated(true);

    // What to restore is fixed now, before the first await: a run opened
    // later (by the resumed modal) is never picked up by this loop.
    const toRestore = [...kept.runs];

    void (async () => {
      setConnectionReads((n) => n + 1);

      try {
        if (kept.shown.length) await restoreShown(kept.shown);

        // Every run is read again, oldest first; the one being resumed in the
        // frame waits for that frame. A newer result always beats an older run.
        for (const run of toRestore) {
          if (withCode && run.linkId === withCode.linkId) continue;
          await resolveRun(run.linkId, run.ids, true);
        }
        if (choices.workflowId) await readWorkflow(choices.workflowId);
      } catch {
        setNotice(
          "Earlier connections could not be restored. Check your connection.",
        );
      } finally {
        setConnectionReads((n) => n - 1);
        setRestoring(false);
      }
    })();

    return () => {
      mountedRef.current = false;
    };
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function retryAll() {
    // Fixed before the first await: a run opened meanwhile is not this retry's.
    const lost = [...lostRef.current];
    const runs = [...runsRef.current];

    setConnectionReads((n) => n + 1);
    setNotice(null);
    try {
      // Only what is still outstanding is attempted, oldest first.
      if (lost.length) await restoreShown(lost);
      for (const run of runs) {
        // The run the open frame is redeeming is that frame's to finish.
        if (modal && resume && run.linkId === resume.linkId) continue;
        await resolveRun(run.linkId, run.ids, true);
      }
    } catch {
      setNotice("The connections could not be read. Check your connection.");
    } finally {
      setConnectionReads((n) => n - 1);
    }
  }

  /** The decision of one workflow run: its status and every bank step that ran. */
  async function readWorkflow(sessionId: string) {
    setWorkflowChecks((n) => n + 1);
    setNotice(null);
    try {
      const { ok, status, data } = await readJson(
        `/api/bank/sessions/${encodeURIComponent(sessionId)}`,
      );

      if (!ok && isDefinite(status)) {
        // Another browser or account started it: waiting will not change that.
        setWorkflowId(null);
        setNotice(
          "This workflow can only be read in the browser or account that started it.",
        );

        return;
      }
      if (!ok || !data) {
        setWorkflowId(sessionId);
        setNotice("The workflow decision is not available yet.");

        return;
      }
      if ((data.steps ?? []).length || data.terminal !== false) {
        setWorkflow(data as WorkflowResult);
      }
      if (data.terminal === false) {
        // Still running: later steps can appear, so it stays refreshable.
        setWorkflowId(sessionId);
        setNotice("The workflow is still running. Refresh in a moment.");
      } else {
        setWorkflowId(null);
      }
    } finally {
      setWorkflowChecks((n) => n - 1);
    }
  }

  /** The visitor stops waiting for the workflow's decision. */
  function dismissWorkflow() {
    setWorkflowId(null);
    setNotice(null);
  }

  async function connect(event?: React.MouseEvent<HTMLButtonElement>) {
    if (!canStart) return;
    // The clicked button itself: Safari does not focus a button on click.
    opener.current =
      event?.currentTarget ?? (document.activeElement as HTMLElement | null);
    setNotice(null);
    setResume(null);
    if (linkMode) {
      // A workflow still waiting for its decision is not this modal's to touch.
      setModal(true);

      return;
    }
    // The workflow already waiting is kept until a new session replaces it.
    setStarting(true);
    try {
      const response = await fetch("/api/bank/sessions", { method: "POST" });
      const data = await response.json().catch(() => null);

      if (!mountedRef.current) return;
      if (!response.ok) throw new Error(data?.error ?? "Session failed.");
      if (data?.fallback === "bank_link") {
        setMode("link");
        setNotice(
          "No Bank workflow is configured here. Standalone Bank Link is selected: set its options and connect.",
        );

        return;
      }

      const result = await openVerification(
        data.url,
        () => !mountedRef.current,
      );

      // The page may be gone by the time the SDK finishes: write nothing then.
      if (!mountedRef.current) return;

      if (result.type !== "completed") {
        setNotice(
          result.type === "cancelled"
            ? "Workflow Bank Verification was cancelled."
            : "Workflow Bank Verification did not finish.",
        );

        return;
      }
      // Saved before its decision is awaited, like a callback's id, so a
      // refresh in between still finds it.
      const sessionId = String(data.session_id);

      // Only now does the new session replace the one waiting (and its result).
      if (sessionId !== workflowId) setWorkflow(null);
      setWorkflowId(sessionId);
      saveSettings({ mode, access, country, workflowId: sessionId });
      await readWorkflow(sessionId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Session failed.");
    } finally {
      setStarting(false);
    }
  }

  const connected = connections.length > 0;

  const hasResult = linkMode ? connected : !!workflow;

  return (
    <>
      <div className="pd-hero">
        <div className="pd-copy">
          <a
            className="pd-eyebrow"
            href={siteConfig.links.website + "/products/bank-verification/"}
            rel="noreferrer"
            target="_blank"
          >
            <Landmark aria-hidden size={21} /> Open banking · Didit Bank
            Verification
          </a>
          <h1>Bank verification</h1>
          <p className="pd-lede">
            {linkMode
              ? "Connect a test account with Didit Bank Link to verify the account holder and review balances and recent transactions."
              : "Run bank verification inside a Didit workflow and review the decision for each verification step."}
          </p>
          <div className="pd-meta">
            <Status kind="ok" label="Live demo" />
            <span>Sandbox</span>
            <span>Choose Test Bank</span>
          </div>
          <details className="bk-settings">
            <summary>
              <SlidersHorizontal aria-hidden size={17} />
              <span>Demo settings</span>
              <small>
                {!emailValid
                  ? "Check email"
                  : linkMode
                    ? access === "ongoing"
                      ? "Bank Link · Ongoing"
                      : "Bank Link · One-time"
                    : "Workflow"}
              </small>
              <ChevronDown aria-hidden size={16} />
            </summary>
            <div className="bk-options">
              <fieldset className="bk-field" disabled={busy}>
                <legend>Verification mode</legend>
                <div className="bk-seg">
                  {(["link", "workflow"] as const).map((value) => (
                    <label key={value}>
                      <input
                        checked={mode === value}
                        name="bank-mode"
                        type="radio"
                        onChange={() => setMode(value)}
                      />
                      <span>{value === "link" ? "Bank Link" : "Workflow"}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {linkMode ? (
                <>
                  <fieldset className="bk-field" disabled={busy}>
                    <legend>Account access</legend>
                    <div className="bk-seg">
                      {(["ongoing", "one_time"] as const).map((value) => (
                        <label key={value}>
                          <input
                            checked={access === value}
                            name="bank-access"
                            type="radio"
                            onChange={() => setAccess(value)}
                          />
                          <span>
                            {value === "ongoing" ? "Ongoing" : "One-time"}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="bk-switch">
                    <span>
                      <label htmlFor="bk-multi">
                        Allow multiple institutions
                      </label>
                      <small>
                        {multiple
                          ? "Keep each connected bank in your results."
                          : "Only show the most recent bank."}
                      </small>
                    </span>
                    <input
                      checked={multiple}
                      disabled={busy}
                      id="bk-multi"
                      role="switch"
                      type="checkbox"
                      onChange={(event) => setMultiple(event.target.checked)}
                    />
                  </div>

                  <label className="bk-field">
                    <span className="bk-label">
                      Email for Bank Link (optional)
                    </span>
                    <input
                      aria-invalid={!emailValid}
                      autoComplete="email"
                      className="bk-input"
                      disabled={busy}
                      placeholder="name@example.com"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                    {!emailValid ? (
                      <small className="bk-err">
                        Enter a valid email address.
                      </small>
                    ) : null}
                  </label>

                  <label className="bk-field">
                    <span className="bk-label">Country</span>
                    <select
                      className="bk-input"
                      disabled={busy}
                      value={country}
                      onChange={(event) => setCountry(event.target.value)}
                    >
                      {BANK_COUNTRIES.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.id === "auto"
                            ? "Choose in Bank Link"
                            : item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <p>The workflow determines which bank details to request.</p>
              )}
            </div>
          </details>
          <div className="pd-cta">
            <button
              className="pd-btn is-pri"
              data-testid="bank-connect"
              disabled={!canStart}
              type="button"
              onClick={connect}
            >
              {starting
                ? "Starting…"
                : !linkMode
                  ? "Start workflow"
                  : connected && multiple
                    ? "Connect another bank"
                    : "Connect bank account"}
              <ArrowRight aria-hidden size={18} />
            </button>
            <ApiLink />
          </div>
          {notice ? (
            <p className="bk-notice" role="status">
              {notice}
            </p>
          ) : null}
          {canRetry ? (
            <p className="bk-notice" role="status">
              Some connections could not be read.{" "}
              <button
                className="bk-link"
                disabled={syncing}
                type="button"
                onClick={() => void retryAll()}
              >
                Retry
              </button>
            </p>
          ) : null}
          {!reading && pendingRuns > 0 ? (
            <p className="bk-notice" role="status">
              A bank connection is still being set up.{" "}
              <button
                className="bk-link"
                disabled={syncing}
                type="button"
                onClick={() => void retryAll()}
              >
                Check again
              </button>
            </p>
          ) : null}
          {workflowPending ? (
            <p className="bk-notice" role="status">
              The workflow decision is still pending.{" "}
              <button
                className="bk-link"
                disabled={syncing}
                type="button"
                onClick={() => void readWorkflow(workflowId as string)}
              >
                Check again
              </button>{" "}
              <button
                className="bk-link"
                type="button"
                onClick={dismissWorkflow}
              >
                Dismiss
              </button>
            </p>
          ) : null}
        </div>
        {syncing || hasResult ? (
          <section aria-labelledby="bk-live" className="bk-card">
            <h2 ref={resultHeading} id="bk-live" tabIndex={-1}>
              Live result
            </h2>
            {syncing ? (
              <BankSyncing />
            ) : linkMode ? (
              <BankConnected connections={connections} />
            ) : (
              workflow && <BankWorkflowResult result={workflow} />
            )}
          </section>
        ) : (
          <BankPreview />
        )}
      </div>
      <BankDetails access={access} country={country} linkMode={linkMode} />
      {modal ? (
        <BankLinkIframeModal
          params={params}
          resume={resume}
          onClose={(linkId) => {
            clearResumeRecord();
            setModal(false);
            // Closing gives up only the link this very modal opened.
            if (linkId) releaseRun(linkId);
            returnFocus();
          }}
          onCreated={(linkId) => {
            trackRun(linkId);
          }}
          onDiscard={(linkId) => releaseRun(linkId)}
          onSuccess={(result) => {
            setModal(false);
            returnFocus();
            if (result.linkId) void load(result.linkId, result.connectionIds);
          }}
        />
      ) : null}
    </>
  );
}
