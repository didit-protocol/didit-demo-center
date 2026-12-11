"use client";

import * as React from "react";
import { Plus } from "lucide-react";

import { BankLinkIframeModal, type BankLinkResult } from "./bank-link-iframe-modal";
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

const REFERENCE_KEY = "didit-bank-demo-reference";

/** An anonymous id kept in this browser, so a returning visitor is recognised. */
function visitorReference(): string | undefined {
  try {
    let value = window.localStorage.getItem(REFERENCE_KEY);

    if (!value) {
      value = `v${crypto.randomUUID().replace(/-/g, "")}`;
      window.localStorage.setItem(REFERENCE_KEY, value);
    }

    return value;
  } catch {
    return undefined;
  }
}

async function readJson(url: string) {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json().catch(() => null);

  return { ok: response.ok, data };
}

/** The connection a finished link produced; the link may need a moment to settle. */
async function connectionFor(result: BankLinkResult): Promise<string | null> {
  if (result.connectionId) return result.connectionId;
  if (!result.linkId) return null;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const { ok, data } = await readJson(
      `/api/bank/links/${encodeURIComponent(result.linkId)}`,
    );

    if (ok && data?.connection_id) return data.connection_id as string;
    if (ok && (data?.status === "failed" || data?.status === "cancelled")) {
      return null;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  return null;
}

export function BankDemoPage() {
  const [mode, setMode] = React.useState<Mode>("link");
  const [access, setAccess] = React.useState<Access>("ongoing");
  const [multiple, setMultiple] = React.useState(true);
  const [email, setEmail] = React.useState("");
  const [country, setCountry] = React.useState("auto");
  const [modal, setModal] = React.useState(false);
  const [connections, setConnections] = React.useState<BankConnection[]>([]);
  const [syncing, setSyncing] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [starting, setStarting] = React.useState(false);

  const emailValid = !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const params = React.useMemo(
    () => ({
      access,
      country,
      ...(email ? { end_user_email: email } : {}),
      end_user_reference: visitorReference(),
    }),
    // Read when the modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modal],
  );

  async function connect() {
    setNotice(null);
    if (mode === "link") {
      setModal(true);

      return;
    }
    setStarting(true);
    try {
      const response = await fetch("/api/bank/sessions", { method: "POST" });
      const data = await response.json().catch(() => null);

      if (!response.ok) throw new Error(data?.error ?? "Session failed.");
      if (data?.fallback === "bank_link") {
        setNotice(
          "No Bank workflow is configured here, so this ran the standalone Bank Link.",
        );
        setModal(true);

        return;
      }
      const result = await openVerification(data.url);

      setNotice(`Workflow Bank Verification finished: ${result.type}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Session failed.");
    } finally {
      setStarting(false);
    }
  }

  async function onSuccess(result: BankLinkResult) {
    setModal(false);
    setSyncing(true);
    try {
      const id = await connectionFor(result);

      if (!id) {
        setNotice("The bank was connected, but its data is not ready yet. Try again in a moment.");

        return;
      }
      const { ok, data } = await readJson(`/api/bank/connections/${encodeURIComponent(id)}`);

      if (!ok) {
        setNotice(data?.error ?? "The connection could not be read.");

        return;
      }
      setConnections((current) => {
        const rest = current.filter((item) => item.id !== data.id);

        return multiple ? [...rest, data] : [data];
      });
    } finally {
      setSyncing(false);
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
                disabled={mode === "workflow"}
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
          <span
            id="bk-multi-label"
            onClick={() => setMultiple((value) => !value)}
          >
            <b>Allow multiple institutions</b>
            <small>Each bank you connect is added to the result.</small>
          </span>
          <input
            aria-labelledby="bk-multi-label"
            checked={multiple}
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
            placeholder="name@example.com"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          {!emailValid ? <small className="bk-err">Enter a valid email address.</small> : null}
        </label>

        <label className="bk-field">
          <span className="bk-label">Country</span>
          <select
            className="bk-input"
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
          disabled={!emailValid || starting}
          type="button"
          onClick={connect}
        >
          {starting ? "Starting..." : "Connect bank account"}
        </button>
        <p className="bk-hint">Sandbox mode - use Test Bank.</p>
        {notice ? (
          <p className="bk-notice" role="status">
            {notice}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="bk-live" className="bk-card">
        <div className="bk-card-h">
          <h2 id="bk-live">Live result</h2>
          {connected && !syncing ? (
            <button className="bk-btn" type="button" onClick={connect}>
              <Plus aria-hidden size={15} /> Connect another bank
            </button>
          ) : null}
        </div>
        {syncing ? <BankSyncing /> : null}
        {!syncing && connected ? <BankConnected connections={connections} /> : null}
        {!syncing && !connected ? <BankEmpty /> : null}
      </section>

      {modal ? (
        <BankLinkIframeModal
          params={params}
          onClose={() => setModal(false)}
          onSuccess={onSuccess}
        />
      ) : null}
    </div>
  );
}
