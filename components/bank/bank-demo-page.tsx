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
  | { kind: "syncing" }
  | { kind: "unfinished" }
  | { kind: "ended"; message: string };

/** The connection a link produced; a finished link may need a moment to settle. */
async function settleLink(linkId: string, known: string | null): Promise<Settled> {
  if (known) return { kind: "connection", id: known };

  let status: string | null = null;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const { ok, data } = await readJson(
      `/api/bank/links/${encodeURIComponent(linkId)}`,
    );

    if (!ok) {
      return { kind: "ended", message: "That bank link could not be found." };
    }
    if (data?.connection_id) {
      return { kind: "connection", id: data.connection_id as string };
    }
    status = typeof data?.status === "string" ? data.status : null;
    if (status === "failed" || status === "cancelled" || status === "expired") {
      return { kind: "ended", message: "The link ended before a bank was connected." };
    }
    // Only a completed link is worth waiting for.
    if (status !== "completed") return { kind: "unfinished" };
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  return { kind: "syncing" };
}

const KEPT_KEY = "didit-bank-demo-connections";

/** The connections already shown, so a full-page bank hop does not lose them. */
function keepConnections(ids: string[], multiple: boolean) {
  try {
    window.sessionStorage.setItem(KEPT_KEY, JSON.stringify({ ids, multiple }));
  } catch {
    // Storage can be unavailable.
  }
}

function keptConnections(): { ids: string[]; multiple: boolean } {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(KEPT_KEY) ?? "null");

    if (value && Array.isArray(value.ids)) {
      return {
        ids: value.ids.filter((id: unknown) => typeof id === "string"),
        multiple: value.multiple !== false,
      };
    }
  } catch {
    // Falls through to nothing kept.
  }

  return { ids: [], multiple: true };
}

async function fetchConnection(id: string): Promise<BankConnection | null> {
  const { ok, data } = await readJson(`/api/bank/connections/${encodeURIComponent(id)}`);

  return ok && data?.institution ? (data as BankConnection) : null;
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
  const [workflowRetry, setWorkflowRetry] = React.useState<string | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [starting, setStarting] = React.useState(false);
  // A finished link whose data could not be read yet: retried, never reconnected.
  const [retry, setRetry] = React.useState<{ linkId: string; connectionId: string | null } | null>(null);

  const connectButton = React.useRef<HTMLButtonElement>(null);
  const resultHeading = React.useRef<HTMLHeadingElement>(null);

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

        if (settled.kind === "ended" || settled.kind === "unfinished") {
          keepPending(null);
          setRetry(null);
          setNotice(
            settled.kind === "ended"
              ? settled.message
              : "The bank connection was not finished. Connect again when you are ready.",
          );

          return;
        }
        if (settled.kind === "syncing") {
          setRetry({ linkId, connectionId: null });
          setNotice("The bank is connected, but its data is not ready yet.");

          return;
        }

        const connection = await fetchConnection(settled.id);

        if (!connection) {
          setRetry({ linkId, connectionId: settled.id });
          setNotice("The connection could not be read.");

          return;
        }
        keepPending(null);
        setRetry(null);
        setConnections((current) => {
          const rest = current.filter((item) => item.id !== connection.id);
          const next = multiple ? [...rest, connection] : [connection];

          keepConnections(next.map((item) => item.id), multiple);

          return next;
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

  // Back from a full-page bank hop: restore the connections already shown,
  // then read the link this visitor left pending.
  React.useEffect(() => {
    const kept = keptConnections();

    setMultiple(kept.multiple);
    void (async () => {
      if (kept.ids.length) {
        setSyncing(true);
        const restored = (await Promise.all(kept.ids.map(fetchConnection))).filter(
          (item): item is BankConnection => item !== null,
        );

        setConnections(restored);
        setSyncing(false);
      }

      const id = pendingLink();

      if (id) await load(id, null);
    })();
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** The decision of a finished workflow session and the banks it connected. */
  async function readWorkflow(sessionId: string) {
    setWorkflowRetry(sessionId);
    setSyncing(true);
    try {
      const { ok, data } = await readJson(
        `/api/bank/sessions/${encodeURIComponent(sessionId)}`,
      );

      if (!ok || !data) {
        setNotice("The workflow decision is not available yet.");

        return;
      }

      const found = await Promise.all(
        (Array.isArray(data.connection_ids) ? data.connection_ids : []).map(
          (id: string) => fetchConnection(id),
        ),
      );

      setWorkflowRetry(null);
      setWorkflow({ sessionId, status: String(data.status ?? "Unknown") });
      setConnections(found.filter((item): item is BankConnection => item !== null));
      setNotice(null);
    } catch {
      setNotice("The workflow decision could not be read.");
    } finally {
      setSyncing(false);
    }
  }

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
          ref={connectButton}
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
            {workflowRetry && !retry ? (
              <>
                {" "}
                <button
                  className="bk-link"
                  disabled={syncing}
                  type="button"
                  onClick={() => void readWorkflow(workflowRetry)}
                >
                  Retry
                </button>
              </>
            ) : null}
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
          <h2 id="bk-live" ref={resultHeading} tabIndex={-1}>
            Live result
          </h2>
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
            // The trigger is enabled again once the modal is gone.
            window.setTimeout(
              () => (connectButton.current ?? resultHeading.current)?.focus(),
              0,
            );
          }}
          onCreated={(linkId) => keepPending(linkId)}
          onSuccess={(result) => {
            setModal(false);
            window.setTimeout(() => resultHeading.current?.focus(), 0);
            void load(result.linkId ?? pendingLink() ?? "", result.connectionId);
          }}
        />
      ) : null}
    </div>
  );
}
