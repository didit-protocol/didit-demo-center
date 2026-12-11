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

const LINKS_KEY = "didit-bank-demo-links";

/** Links created whose connections are not saved yet: unresolved ones are kept across runs. */
function savedLinks(): string[] {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(LINKS_KEY) ?? "[]");

    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function saveLinks(ids: string[]) {
  try {
    window.sessionStorage.setItem(LINKS_KEY, JSON.stringify(ids));
  } catch {
    // Storage can be unavailable; the flow still works inside the frame.
  }
}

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
    const value = JSON.parse(window.sessionStorage.getItem(SETTINGS_KEY) ?? "null");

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

/** Everything still unread: earlier connections, finished runs not shown, links not settled. */
interface Left {
  shown: string[];
  pending: string[];
  links: string[];
}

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
  const [workflowId, setWorkflowId] = React.useState<string | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [starting, setStarting] = React.useState(false);
  const [left, setLeft] = React.useState<Left>({ shown: [], pending: [], links: [] });

  const opener = React.useRef<HTMLElement | null>(null);
  const resultHeading = React.useRef<HTMLHeadingElement>(null);
  const multipleRef = React.useRef(true);
  const shownRef = React.useRef<BankConnection[]>([]);
  // Ids shown before but not read back yet, finished runs' ids not shown yet,
  // and links whose connections are not known yet.
  const lostRef = React.useRef<string[]>([]);
  const pendingRef = React.useRef<string[]>([]);
  const linksRef = React.useRef<string[]>([]);
  // Counts results committed from a run, so a slower restore can be discarded.
  const commitRef = React.useRef(0);
  const currentLink = React.useRef<string | null>(null);

  const linkMode = mode === "link";
  const emailValid = !linkMode || !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const busy = starting || syncing || modal;
  const canStart = emailValid && !busy;
  const canRetry = left.shown.length + left.pending.length + left.links.length > 0 || !!workflowId;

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

  // The choices a full-page bank return must find again.
  React.useEffect(() => {
    saveSettings({ mode, access, country, workflowId });
  }, [mode, access, country, workflowId]);

  // Something unread is always said, never left as a silent Retry.
  React.useEffect(() => {
    if (!syncing && canRetry) {
      setNotice((current) => current ?? "Some connections could not be restored.");
    }
  }, [syncing, canRetry]);

  /** Saves what a full-page hop or a refresh must bring back, and what Retry covers. */
  function persist() {
    keepConnections({
      shown: [...shownRef.current.map((item) => item.id), ...lostRef.current],
      pending: pendingRef.current,
      multiple: multipleRef.current,
    });
    saveLinks(linksRef.current);
    setLeft({
      shown: [...lostRef.current],
      pending: [...pendingRef.current],
      links: [...linksRef.current],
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

  /** A link is unresolved until its connections are saved or it definitively ends. */
  function trackLink(id: string) {
    if (!linksRef.current.includes(id)) linksRef.current = [...linksRef.current, id];
    persist();
  }

  function releaseLink(id: string) {
    linksRef.current = linksRef.current.filter((item) => item !== id);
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

  /** Reads earlier connections back; a result committed meanwhile wins in single-bank mode. */
  async function restoreShown(ids: string[]) {
    const generation = commitRef.current;
    const answers = await Promise.all(ids.map(fetchConnection));
    const superseded = commitRef.current !== generation && !multipleRef.current;

    if (superseded) {
      lostRef.current = lostRef.current.filter((id) => !ids.includes(id));
      persist();

      return;
    }

    const found = answers.flatMap((a) => (a.kind === "ok" ? [a.connection] : []));
    const again = ids.filter((_, index) => answers[index].kind === "retry");

    lostRef.current = [...lostRef.current.filter((id) => !ids.includes(id)), ...again];
    show([
      ...shownRef.current.filter((item) => !found.some((f) => f.id === item.id)),
      ...found,
    ]);
  }

  /** Reads a finished run's connection; with one bank allowed it replaces everything older. */
  async function readPending(ids: string[]) {
    const answers = await Promise.all(ids.map(fetchConnection));
    const found = answers.flatMap((a) => (a.kind === "ok" ? [a.connection] : []));
    const again = ids.filter((_, index) => answers[index].kind === "retry");
    const gone = answers.filter((a) => a.kind === "gone").length;

    if (found.length) {
      commitRef.current += 1;
      if (multipleRef.current) {
        // Only the ids this read resolved leave the list; other runs' ids stay.
        pendingRef.current = [...pendingRef.current.filter((id) => !ids.includes(id)), ...again];
        show([
          ...shownRef.current.filter((item) => !found.some((f) => f.id === item.id)),
          ...found,
        ]);
      } else {
        // One bank allowed: the newest result replaces every older one, so
        // superseded unread connections and runs are retired, not retried.
        lostRef.current = [];
        pendingRef.current = again;
        linksRef.current = linksRef.current.filter((id) => !superseded.has(id));
        show(found.slice(-1));
      }
    } else {
      pendingRef.current = [...pendingRef.current.filter((id) => !ids.includes(id)), ...again];
      persist();
    }
    if (gone && !found.length && !again.length) {
      setNotice("The connection from this run can no longer be read.");
    }
  }

  /** Links retired by a single-bank replacement (set per read, see `load`). */
  const superseded = React.useRef(new Set<string>()).current;

  async function load(linkId: string, known: string[]) {
    setSyncing(true);
    setNotice(null);
    try {
      const settled = await settleLink(linkId, known);

      if (settled.kind === "ended" || settled.kind === "unfinished") {
        releaseLink(linkId);
        setNotice(
          settled.kind === "ended"
            ? settled.message
            : "The bank connection was not finished. Connect again when you are ready.",
        );

        return;
      }
      if (settled.kind === "transient" || settled.kind === "syncing") {
        // The same link stays tracked and is asked again: no second consent.
        trackLink(linkId);
        setNotice(
          settled.kind === "syncing"
            ? "The bank is connected, but its data is not ready yet."
            : "The connection could not be checked right now.",
        );

        return;
      }

      // The new connection is saved before its link is released, so a refresh
      // while its data loads cannot lose it.
      pendingRef.current = [
        ...pendingRef.current,
        ...settled.ids.filter((id) => !pendingRef.current.includes(id)),
      ];
      persist();
      superseded.clear();
      linksRef.current.forEach((id) => id !== linkId && superseded.add(id));
      releaseLink(linkId);
      setWorkflow(null);
      await readPending(settled.ids);
      if (pendingRef.current.length) setNotice("The connection could not be read.");
    } catch {
      trackLink(linkId);
      setNotice("The connection could not be read. Check your connection.");
    } finally {
      setSyncing(false);
    }
  }

  /** Back from a full-page bank hop, a workflow callback or a refresh. */
  React.useEffect(() => {
    const kept = keptConnections();
    const settings = savedSettings();

    multipleRef.current = kept.multiple;
    setMultipleState(kept.multiple);
    if (settings.mode === "link" || settings.mode === "workflow") setMode(settings.mode);
    if (settings.access === "ongoing" || settings.access === "one_time") setAccess(settings.access);
    if (typeof settings.country === "string") setCountry(settings.country);
    lostRef.current = kept.shown;
    pendingRef.current = kept.pending;
    linksRef.current = savedLinks();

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

        // Earlier banks are restored first, so a result committed afterwards
        // can never be overtaken by a slow restore.
        if (kept.shown.length) {
          lostRef.current = [];
          await restoreShown(kept.shown);
        }
        if (kept.pending.length) await readPending(kept.pending);

        // Every unresolved link is read again; the one being resumed in the
        // frame (the newest) waits for that frame instead.
        const links = withCode ? linksRef.current.slice(0, -1) : [...linksRef.current];

        for (const id of links) await load(id, []);

        // A workflow returning to this page, or one still being waited for.
        if (sessionId && isUuidLike(sessionId)) {
          setMode("workflow");
          await readWorkflow(sessionId);
        } else if (settings.workflowId && isUuidLike(settings.workflowId)) {
          await readWorkflow(settings.workflowId);
        }
      } catch {
        setNotice("Earlier connections could not be restored. Check your connection.");
      } finally {
        setSyncing(false);
      }
    })();
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function retryAll() {
    if (workflowId && !left.shown.length && !left.pending.length && !left.links.length) {
      return readWorkflow(workflowId);
    }

    setSyncing(true);
    setNotice(null);
    try {
      // Only the ids still outstanding are attempted.
      if (lostRef.current.length) await restoreShown([...lostRef.current]);
      if (pendingRef.current.length) await readPending([...pendingRef.current]);
      for (const id of [...linksRef.current]) await load(id, []);
      if (workflowId) await readWorkflow(workflowId);
    } catch {
      setNotice("The connections could not be read. Check your connection.");
    } finally {
      setSyncing(false);
    }
  }

  /** The decision of one workflow run: its status and every bank step that ran. */
  async function readWorkflow(sessionId: string) {
    setSyncing(true);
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
      setSyncing(false);
    }
  }

  async function connect(event?: React.MouseEvent<HTMLButtonElement>) {
    if (!canStart) return;
    // The clicked button itself: Safari does not focus a button on click.
    opener.current = event?.currentTarget ?? (document.activeElement as HTMLElement | null);
    setNotice(null);
    setWorkflow(null);
    setWorkflowId(null);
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
            {canRetry ? (
              <>
                {" "}
                <button
                  className="bk-link"
                  disabled={syncing}
                  type="button"
                  onClick={() => void retryAll()}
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
            clearResumeRecord();
            // Closing gives the unfinished link up: nothing is waiting on it.
            const open = currentLink.current ?? linksRef.current[linksRef.current.length - 1];

            if (open) releaseLink(open);
            currentLink.current = null;
            setModal(false);
            returnFocus();
          }}
          onCreated={(linkId) => {
            currentLink.current = linkId;
            trackLink(linkId);
          }}
          onSuccess={(result) => {
            setModal(false);
            returnFocus();
            void load(result.linkId ?? linksRef.current[linksRef.current.length - 1] ?? "", result.connectionIds);
          }}
        />
      ) : null}
    </div>
  );
}
