"use client";

import * as React from "react";
import { Plus } from "lucide-react";

import { BankLinkIframeModal } from "./bank-link-iframe-modal";
import {
  BankConnected,
  BankEmpty,
  BankSyncing,
  type BankConnection,
} from "./bank-results";

import { openVerification } from "@/lib/didit/browser";
import { BANK_COUNTRIES } from "@/lib/bank/config";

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

async function readJson(url: string) {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json().catch(() => null);

  return { ok: response.ok, data };
}

type Settled =
  | { kind: "connection"; id: string }
  | { kind: "pending" }
  | { kind: "ended"; message: string };

/** The connection a link produced; the link may need a moment to settle. */
async function settleLink(linkId: string, known: string | null): Promise<Settled> {
  if (known) return { kind: "connection", id: known };

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const { ok, data } = await readJson(
      `/api/bank/links/${encodeURIComponent(linkId)}`,
    );

    if (ok && data?.connection_id) {
      return { kind: "connection", id: data.connection_id as string };
    }
    if (ok && (data?.status === "failed" || data?.status === "cancelled" || data?.status === "expired")) {
      return { kind: "ended", message: "The link ended before a bank was connected." };
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  return { kind: "pending" };
}

interface WorkflowResult {
  sessionId: string;
  status: string;
}

export function BankDemoPage() {
  const [mode, setMode] = React.useState<Mode>("link");
  const [access, setAccess] = React.useState<Access>("ongoing");
  const [multiple, setMultiple] = React.useState(true);
  const [email, setEmail] = React.useState("");
  const [country, setCountry] = React.useState("auto");
  const [modal, setModal] = React.useState(false);
  const [connections, setConnections] = React.useState<BankConnection[]>([]);
  const [workflow, setWorkflow] = React.useState<WorkflowResult | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [starting, setStarting] = React.useState(false);
  // A finished link whose data could not be read yet: retried, never reconnected.
  const [retry, setRetry] = React.useState<{ linkId: string; connectionId: string | null } | null>(null);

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

  const load = React.useCallback(
    async (linkId: string, known: string | null) => {
      setSyncing(true);
      setNotice(null);
      try {
        const settled = await settleLink(linkId, known);

        if (settled.kind === "ended") {
          keepPending(null);
          setRetry(null);
          setNotice(settled.message);

          return;
        }
        if (settled.kind === "pending") {
          setRetry({ linkId, connectionId: null });
          setNotice("The bank was connected, but its data is not ready yet.");

          return;
        }

        const { ok, data } = await readJson(
          `/api/bank/connections/${encodeURIComponent(settled.id)}`,
        );

        if (!ok || !data?.institution) {
          setRetry({ linkId, connectionId: settled.id });
          setNotice(
            (data && typeof data.error === "string" && data.error) ||
              "The connection could not be read.",
          );

          return;
        }
        keepPending(null);
        setRetry(null);
        setConnections((current) => {
          const rest = current.filter((item) => item.id !== data.id);

          return multiple ? [...rest, data] : [data];
        });
      } catch {
        setRetry({ linkId, connectionId: known });
        setNotice("The connection could not be read. Check your connection.");
      } finally {
        setSyncing(false);
      }
    },
    [multiple],
  );

  // Back from a full-page bank hop: read the link this visitor left pending.
  React.useEffect(() => {
    const id = pendingLink();

    if (id) void load(id, null);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function connect() {
    if (!canStart) return;
    setNotice(null);
    setRetry(null);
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

      if (result.type !== "completed" || !result.session?.sessionId) {
        setNotice(
          result.type === "cancelled"
            ? "Workflow Bank Verification was cancelled."
            : "Workflow Bank Verification did not finish.",
        );

        return;
      }

      const { ok, data: decision } = await readJson(
        `/api/bank/sessions/${encodeURIComponent(result.session.sessionId)}`,
      );

      setWorkflow({
        sessionId: result.session.sessionId,
        status: ok && decision?.status ? String(decision.status) : String(result.session.status),
      });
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
                  onClick={() => void load(retry.linkId, retry.connectionId)}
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
          <h2 id="bk-live">Live result</h2>
          {connected && !syncing ? (
            <button className="bk-btn" disabled={!canStart} type="button" onClick={connect}>
              <Plus aria-hidden size={15} /> Connect another bank
            </button>
          ) : null}
        </div>
        {workflow ? (
          <p className="bk-notice" data-testid="bank-workflow-result">
            Workflow session {workflow.sessionId.slice(0, 8)} finished with status{" "}
            <b>{workflow.status}</b>.
          </p>
        ) : null}
        {syncing ? <BankSyncing /> : null}
        {!syncing && connected ? <BankConnected connections={connections} /> : null}
        {!syncing && !connected ? <BankEmpty /> : null}
      </section>

      {modal ? (
        <BankLinkIframeModal
          params={params}
          onClose={() => {
            keepPending(null);
            setModal(false);
          }}
          onCreated={(linkId) => keepPending(linkId)}
          onSuccess={(result) => {
            setModal(false);
            void load(result.linkId ?? pendingLink() ?? "", result.connectionId);
          }}
        />
      ) : null}
    </div>
  );
}
