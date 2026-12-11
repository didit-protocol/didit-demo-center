"use client";

import * as React from "react";
import { Plus } from "lucide-react";

import {
  BankLinkIframeModal,
  clearResumeRecord,
  readResumeRecord,
  saveResumeRecord,
  type BankResume,
} from "./bank-link-iframe-modal";
import {
  BankConnected,
  BankEmpty,
  BankSyncing,
  BankWorkflowResult,
  type BankConnection,
  type WorkflowResult,
} from "./bank-results";

import { openVerification } from "@/lib/didit/browser";
import { BANK_COUNTRIES, hostedOrigin } from "@/lib/bank/config";

type Mode = "link" | "workflow";
type Access = "ongoing" | "one_time";

const PENDING_KEY = "didit-bank-demo-pending";

/** The link whose result is not read yet; it survives a full-page bank hop. */
function keepPending(id: string | null) {
  try {
    if (id) window.sessionStorage.setItem(PENDING_KEY, id);
    else window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Storage can be unavailable; the flow still works inside the frame.
  }
}

function pendingLink(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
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
const isDefinite = (status: number) => status >= 400 && status < 500 && status !== 408 && status !== 429;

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
      return { kind: "ended", message: "The link ended before a bank was connected." };
    }
    // Only a completed link is worth waiting for.
    if (state !== "completed") return { kind: "unfinished" };
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  return { kind: "syncing" };
}

const KEPT_KEY = "didit-bank-demo-connections";

interface Kept {
  /** Connections shown, plus shown ones not read back yet. */
  shown: string[];
  /** The connection of a finished run that is not shown yet (it may replace). */
  pending: string[];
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
  const ids = (value: unknown) =>
    Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];

  try {
    const value = JSON.parse(window.sessionStorage.getItem(KEPT_KEY) ?? "null");

    if (value && typeof value === "object") {
      return {
        shown: ids(value.shown),
        pending: ids(value.pending),
        multiple: value.multiple !== false,
      };
    }
  } catch {
    // Falls through to nothing kept.
  }

  return { shown: [], pending: [], multiple: true };
}

type Fetched =
  | { kind: "ok"; connection: BankConnection }
  | { kind: "gone" }
  | { kind: "retry" };

async function fetchConnection(id: string): Promise<Fetched> {
  const { ok, status, data } = await readJson(
    `/api/bank/connections/${encodeURIComponent(id)}`,
  );

  if (ok && data?.institution) return { kind: "ok", connection: data as BankConnection };

  return isDefinite(status) ? { kind: "gone" } : { kind: "retry" };
}

/** What a failed read can be retried with, tied to the run that produced it. */
type Retry =
  | { kind: "link"; linkId: string; known: string[] }
  | { kind: "restore"; shown: string[]; pending: string[] }
  | { kind: "workflow"; sessionId: string };

export function BankDemoPage() {
  const [mode, setMode] = React.useState<Mode>("link");
  const [access, setAccess] = React.useState<Access>("ongoing");
  const [multiple, setMultipleState] = React.useState(true);
  const [email, setEmail] = React.useState("");
  const [country, setCountry] = React.useState("auto");
  const [modal, setModal] = React.useState(false);
  const [resume, setResume] = React.useState<(BankResume & { code: string }) | null>(null);
  const [connections, setConnections] = React.useState<BankConnection[]>([]);
  const [workflow, setWorkflow] = React.useState<WorkflowResult | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [starting, setStarting] = React.useState(false);
  const [retry, setRetry] = React.useState<Retry | null>(null);

  const opener = React.useRef<HTMLElement | null>(null);
  const resultHeading = React.useRef<HTMLHeadingElement>(null);
  const multipleRef = React.useRef(true);
  const shownRef = React.useRef<BankConnection[]>([]);
  // Ids shown before but not read back yet, and a finished run's id not shown yet.
  const lostRef = React.useRef<string[]>([]);
  const pendingRef = React.useRef<string[]>([]);

  const linkMode = mode === "link";
  const emailValid = !linkMode || !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const busy = starting || syncing || modal;
  const canStart = emailValid && !busy;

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

  /** Saves what a full-page hop or a refresh must bring back. */
  function persist() {
    keepConnections({
      shown: [...shownRef.current.map((item) => item.id), ...lostRef.current],
      pending: pendingRef.current,
      multiple: multipleRef.current,
    });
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

  /** Puts focus back on the button that was clicked, or on the result when it is gone. */
  function returnFocus() {
    window.setTimeout(() => {
      const target = opener.current;

      (target && document.contains(target) && !(target as HTMLButtonElement).disabled
        ? target
        : resultHeading.current
      )?.focus();
    }, 0);
  }

  /** Reads earlier connections back; only these ids are tracked for a retry. */
  async function restoreShown(ids: string[]) {
    const answers = await Promise.all(ids.map(fetchConnection));
    const found = answers.flatMap((a) => (a.kind === "ok" ? [a.connection] : []));
    const again = ids.filter((_, index) => answers[index].kind === "retry");

    lostRef.current = [
      ...lostRef.current.filter((id) => !ids.includes(id)),
      ...again,
    ];
    show([
      ...shownRef.current.filter((item) => !found.some((f) => f.id === item.id)),
      ...found,
    ]);

    return again;
  }

  /** What is still unread: earlier connections and finished runs not shown yet. */
  function outstanding() {
    return { shown: [...lostRef.current], pending: [...pendingRef.current] };
  }

  /** Offers Retry for whatever is still unread, unless something else is already offered. */
  function offerOutstanding() {
    const left = outstanding();

    if (!left.shown.length && !left.pending.length) return;
    setRetry((current) => current ?? { kind: "restore", ...left });
    setNotice((current) => current ?? "Some connections could not be restored.");
  }

  /** Reads a finished run's connection; with one bank allowed it replaces the shown one. */
  async function readPending(ids: string[]) {
    const answers = await Promise.all(ids.map(fetchConnection));
    const found = answers.flatMap((a) => (a.kind === "ok" ? [a.connection] : []));
    const again = ids.filter((_, index) => answers[index].kind === "retry");
    const gone = answers.filter((a) => a.kind === "gone").length;

    // Only the ids this read resolved leave the list; other runs' ids stay.
    pendingRef.current = [...pendingRef.current.filter((id) => !ids.includes(id)), ...again];
    if (found.length) {
      // One bank allowed: the new one replaces everything, so nothing earlier
      // is left to retry.
      if (!multipleRef.current) lostRef.current = [];
      show(
        multipleRef.current
          ? [
              ...shownRef.current.filter((item) => !found.some((f) => f.id === item.id)),
              ...found,
            ]
          : found.slice(-1),
      );
    } else {
      persist();
    }
    if (gone && !found.length && !again.length) {
      setNotice("The connection from this run can no longer be read.");
    }

    return again;
  }

  async function load(linkId: string, known: string[]) {
    setSyncing(true);
    setNotice(null);
    setRetry(null);
    try {
      const settled = await settleLink(linkId, known);

      if (settled.kind === "ended" || settled.kind === "unfinished") {
        keepPending(null);
        setNotice(
          settled.kind === "ended"
            ? settled.message
            : "The bank connection was not finished. Connect again when you are ready.",
        );

        return;
      }
      if (settled.kind === "transient" || settled.kind === "syncing") {
        // The same link is asked again: the visitor never has to consent twice.
        setRetry({ kind: "link", linkId, known });
        setNotice(
          settled.kind === "syncing"
            ? "The bank is connected, but its data is not ready yet."
            : "The connection could not be checked right now.",
        );

        return;
      }

      // The new connection is saved before the pending link is dropped, so a
      // refresh while its data loads cannot lose it.
      pendingRef.current = [
        ...pendingRef.current,
        ...settled.ids.filter((id) => !pendingRef.current.includes(id)),
      ];
      persist();
      keepPending(null);
      setWorkflow(null);

      const again = await readPending(settled.ids);

      if (again.length) setNotice("The connection could not be read.");
      if (again.length) setRetry({ kind: "restore", ...outstanding() });
      // Retry covers every id still unread after this run, earlier ones included.
      offerOutstanding();
    } catch {
      setRetry({ kind: "link", linkId, known });
      setNotice("The connection could not be read. Check your connection.");
    } finally {
      setSyncing(false);
    }
  }

  /** Back from a full-page bank hop or a refresh. */
  React.useEffect(() => {
    const kept = keptConnections();

    multipleRef.current = kept.multiple;
    setMultipleState(kept.multiple);
    lostRef.current = kept.shown;
    pendingRef.current = kept.pending;

    void (async () => {
      setSyncing(true);

      try {
        // A blocked-popup hop returns with ?didit_resume=: scrub the address but
        // keep the code on record until the frame accepts it, then reopen the
        // frame at the step after the bank instead of reading the open link.
        const query = new URLSearchParams(window.location.search);
        const code = query.get("didit_resume");
        const sessionId = query.get("verificationSessionId");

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

        const record = readResumeRecord();
        const withCode = code ? (record ? { ...record, code } : null) : record?.code ? { ...record, code: record.code } : null;

        if (withCode && hostedOrigin(withCode.origin)) {
          saveResumeRecord(withCode);
          setResume(withCode as BankResume & { code: string });
          setModal(true);
        } else if (code) {
          setNotice("That bank step could not be resumed. Connect again when you are ready.");
        }

        if (kept.shown.length) {
          lostRef.current = [];
          await restoreShown(kept.shown);
        }
        if (kept.pending.length) await readPending(kept.pending);

        const id = pendingLink();

        if (id && !withCode) await load(id, []);
        // A workflow returning to this page: read its owner-checked decision.
        if (sessionId && isUuidLike(sessionId)) await readWorkflow(sessionId);
        offerOutstanding();
      } catch {
        setNotice("Earlier connections could not be restored. Check your connection.");
      } finally {
        setSyncing(false);
      }
    })();
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function retryRead(target: Retry) {
    if (target.kind === "link") return load(target.linkId, target.known);
    if (target.kind === "workflow") return readWorkflow(target.sessionId);

    setSyncing(true);
    setNotice(null);
    setRetry(null);
    try {
      // Only the ids this retry attempts are updated; what is still unread
      // afterwards, after any replacement, is what Retry offers next.
      if (target.shown.length) await restoreShown(target.shown);
      if (target.pending.length) await readPending(target.pending);

      const left = outstanding();

      if (left.shown.length || left.pending.length) {
        setRetry({ kind: "restore", ...left });
        setNotice("Some connections could not be restored.");
      }
    } catch {
      setRetry(target);
      setNotice("The connections could not be read. Check your connection.");
    } finally {
      setSyncing(false);
    }
  }

  /** The decision of one workflow run: its status and every bank step that ran. */
  async function readWorkflow(sessionId: string) {
    setSyncing(true);
    setNotice(null);
    setRetry(null);
    try {
      const { ok, data } = await readJson(
        `/api/bank/sessions/${encodeURIComponent(sessionId)}`,
      );

      if (!ok || !data) {
        setRetry({ kind: "workflow", sessionId });
        setNotice("The workflow decision is not available yet.");

        return;
      }
      if ((data.steps ?? []).length) setWorkflow(data as WorkflowResult);
      if (data.terminal === false) {
        // Still running: later steps can appear, so it stays refreshable.
        setRetry({ kind: "workflow", sessionId });
        setNotice("The workflow is still running. Refresh in a moment.");
      } else if (!(data.steps ?? []).length) {
        setWorkflow(data as WorkflowResult);
      }
    } finally {
      setSyncing(false);
    }
  }

  async function connect(event?: React.MouseEvent<HTMLButtonElement>) {
    if (!canStart) return;
    // The clicked button itself: Safari does not focus a button on click.
    opener.current = event?.currentTarget ?? (document.activeElement as HTMLElement | null);
    setNotice(null);
    setRetry(null);
    setWorkflow(null);
    setResume(null);
    if (linkMode) {
      setModal(true);

      return;
    }
    setStarting(true);
    try {
      const response = await fetch("/api/bank/sessions", { method: "POST" });
      const data = await response.json().catch(() => null);

      if (!response.ok) throw new Error(data?.error ?? "Session failed.");
      if (data?.fallback === "bank_link") {
        setMode("link");
        setNotice(
          "No Bank workflow is configured here. Standalone Bank Link is selected: set its options and connect.",
        );

        return;
      }

      const result = await openVerification(data.url);

      if (result.type !== "completed") {
        setNotice(
          result.type === "cancelled"
            ? "Workflow Bank Verification was cancelled."
            : "Workflow Bank Verification did not finish.",
        );

        return;
      }
      await readWorkflow(String(data.session_id));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Session failed.");
    } finally {
      setStarting(false);
    }
  }

  const connected = connections.length > 0;

  return (
    <div className="bk-grid">
      <section aria-labelledby="bk-config" className="bk-card">
        <h2 id="bk-config">Configure</h2>

        <fieldset className="bk-field">
          <legend>Mode</legend>
          <div className="bk-seg" role="radiogroup">
            {(
              [
                ["link", "Standalone Bank Link"],
                ["workflow", "Workflow Bank Verification"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                aria-checked={mode === id}
                disabled={busy}
                role="radio"
                type="button"
                onClick={() => setMode(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="bk-field">
          <legend>Access</legend>
          <div className="bk-seg" role="radiogroup">
            {(
              [
                ["ongoing", "Ongoing (Recurring)"],
                ["one_time", "One-time"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                aria-checked={access === id}
                disabled={!linkMode || busy}
                role="radio"
                type="button"
                onClick={() => setAccess(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="bk-switch">
          <span>
            <label htmlFor="bk-multi">Allow multiple institutions</label>
            <small>Each bank you connect is added to the result.</small>
          </span>
          <input
            checked={multiple}
            disabled={!linkMode}
            id="bk-multi"
            role="switch"
            type="checkbox"
            onChange={(event) => setMultiple(event.target.checked)}
          />
        </div>

        <label className="bk-field">
          <span className="bk-label">Pre-fill user email (optional)</span>
          <input
            aria-invalid={!emailValid}
            autoComplete="email"
            className="bk-input"
            disabled={!linkMode}
            placeholder="name@example.com"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          {!emailValid ? (
            <small className="bk-err">Enter a valid email address.</small>
          ) : null}
        </label>

        <label className="bk-field">
          <span className="bk-label">Country</span>
          <select
            className="bk-input"
            disabled={!linkMode}
            value={country}
            onChange={(event) => setCountry(event.target.value)}
          >
            {BANK_COUNTRIES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id === "auto" ? "Auto" : `${item.id} - ${item.label}`}
              </option>
            ))}
          </select>
        </label>

        <button
          className="bk-btn bk-btn-primary bk-cta"
          data-testid="bank-connect"
          disabled={!canStart}
          type="button"
          onClick={connect}
        >
          {starting ? "Starting..." : "Connect bank account"}
        </button>
        <p className="bk-hint">Sandbox mode - use Test Bank.</p>
        {notice ? (
          <p className="bk-notice" role="status">
            {notice}
            {retry ? (
              <>
                {" "}
                <button
                  className="bk-link"
                  disabled={syncing}
                  type="button"
                  onClick={() => void retryRead(retry)}
                >
                  Retry
                </button>
              </>
            ) : null}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="bk-live" className="bk-card">
        <div className="bk-card-h">
          <h2 id="bk-live" ref={resultHeading} tabIndex={-1}>
            Live result
          </h2>
          {connected && !workflow && !syncing ? (
            <button className="bk-btn" disabled={!canStart} type="button" onClick={connect}>
              <Plus aria-hidden size={15} /> Connect another bank
            </button>
          ) : null}
        </div>
        {syncing ? <BankSyncing /> : null}
        {!syncing && workflow ? <BankWorkflowResult result={workflow} /> : null}
        {!syncing && !workflow && connected ? <BankConnected connections={connections} /> : null}
        {!syncing && !workflow && !connected ? <BankEmpty /> : null}
      </section>

      {modal ? (
        <BankLinkIframeModal
          params={params}
          resume={resume}
          onClose={() => {
            keepPending(null);
            clearResumeRecord();
            setModal(false);
            returnFocus();
          }}
          onCreated={(linkId) => keepPending(linkId)}
          onSuccess={(result) => {
            setModal(false);
            returnFocus();
            void load(result.linkId ?? pendingLink() ?? "", result.connectionIds);
          }}
        />
      ) : null}
    </div>
  );
}
