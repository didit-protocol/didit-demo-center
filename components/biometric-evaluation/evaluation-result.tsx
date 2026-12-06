"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, CircleAlert, Download, XCircle } from "lucide-react";

import {
  SESSION_KEY,
  logToCsv,
  readLog,
  updateRun,
  writeLog,
  type LogEntry,
} from "./storage";

import { Button } from "@/components/ui/button";
import {
  FINAL_STATUSES,
  outcomeOf,
  type EvaluationDecision,
} from "@/lib/biometric-evaluation";

const POLL_MS = 3000;
const POLL_LIMIT_MS = 2 * 60 * 1000;

const OUTCOME_STYLE = {
  Accepted: { color: "text-green-600", Icon: CheckCircle2 },
  "Not accepted": { color: "text-red-600", Icon: XCircle },
  Pending: { color: "text-amber-600", Icon: CircleAlert },
} as const;

function formatScore(score: number | null) {
  return score === null ? "-" : String(Math.round(score * 100) / 100);
}

/** The callback page: outcome, fetched decision, polling and the transaction log. */
export function EvaluationResult() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackStatus = params.get("status") || "";
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [decision, setDecision] = useState<EvaluationDecision | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);

  useEffect(() => {
    setLog(readLog());
    try {
      setSessionId(
        params.get("verificationSessionId") ||
          localStorage.getItem(SESSION_KEY),
      );
    } catch {
      setSessionId(params.get("verificationSessionId"));
    }
  }, [params]);

  const fetchDecision = useCallback(async (id: string) => {
    const response = await fetch(
      `/api/biometric-evaluation/decision?session_id=${encodeURIComponent(id)}`,
      { cache: "no-store" },
    );

    if (!response.ok) {
      throw new Error(
        response.status === 404
          ? "This session is not part of the evaluation."
          : "The decision could not be read yet.",
      );
    }

    return (await response.json()) as EvaluationDecision;
  }, []);

  // Poll every 3 seconds for about 2 minutes while the status is not final.
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    async function tick() {
      let isFinal = false;

      try {
        const next = await fetchDecision(sessionId as string);

        if (cancelled) return;
        setDecision(next);
        setFetchError(null);
        setLog(updateRun(sessionId as string, next, outcomeOf(next.status)));
        isFinal = FINAL_STATUSES.includes(next.status);
      } catch (err) {
        if (cancelled) return;
        setFetchError(
          err instanceof Error ? err.message : "Decision unavailable",
        );
        if (err instanceof Error && err.message.includes("not part"))
          isFinal = true;
      }
      if (isFinal) return;
      if (Date.now() - startedAt >= POLL_LIMIT_MS) {
        setTimedOut(true);

        return;
      }
      timer = setTimeout(tick, POLL_MS);
    }
    tick();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId, fetchDecision]);

  // The callback's status shows at once; a final decision overrides it.
  const decisionIsFinal =
    !!decision && FINAL_STATUSES.includes(decision.status);
  const status = decisionIsFinal
    ? (decision?.status as string)
    : callbackStatus || decision?.status || "";
  const outcome = outcomeOf(status);
  const { color, Icon } = OUTCOME_STYLE[outcome];

  function downloadCsv() {
    const url = URL.createObjectURL(
      new Blob([logToCsv(log)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");

    link.href = url;
    link.download = "biometric-evaluation-log.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="container mx-auto max-w-3xl space-y-8 px-4 py-8">
      <div className="flex flex-col items-center space-y-4 py-4 text-center">
        <Icon className={`h-14 w-14 ${color}`} />
        <h1
          className={`text-3xl font-semibold sm:text-4xl ${color}`}
          data-testid="outcome"
        >
          {outcome}
        </h1>
        <p className="text-sm text-muted" data-testid="exact-status">
          {status ? `Status: ${status}` : "Waiting for the decision"}
        </p>
        {outcome === "Pending" && !timedOut && sessionId && (
          <p className="text-xs text-muted">
            Checking the decision every 3 seconds.
          </p>
        )}
        {timedOut && outcome === "Pending" && (
          <p className="text-xs text-muted">
            The decision is not final after 2 minutes. Reload to check again.
          </p>
        )}
        {fetchError && <p className="text-xs text-red-600">{fetchError}</p>}
      </div>

      {decision && (
        <dl
          className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-canvas p-5 text-sm sm:grid-cols-4"
          data-testid="decision"
        >
          <Field label="Session" value={decision.session_number ?? "-"} />
          <Field
            label="Liveness"
            value={`${decision.liveness?.status ?? "-"} (${formatScore(decision.liveness?.score ?? null)})`}
          />
          <Field
            label="Face match"
            value={`${decision.face_match?.status ?? "-"} (${formatScore(decision.face_match?.score ?? null)})`}
          />
          <Field
            label="Created"
            value={
              decision.created_at
                ? new Date(decision.created_at).toLocaleString()
                : "-"
            }
          />
          {decision.warnings.length > 0 && (
            <div className="col-span-2 space-y-1 sm:col-span-4">
              <dt className="text-xs text-muted">Warnings</dt>
              {decision.warnings.map((w, index) => (
                <dd key={`${w.risk}-${index}`} className="text-ink">
                  <span className="font-mono text-xs">{w.risk}</span>
                  {w.short_description ? ` - ${w.short_description}` : ""}
                </dd>
              ))}
            </div>
          )}
        </dl>
      )}

      <div className="flex justify-center">
        <Button
          className="h-12 rounded-full px-8"
          onClick={() => router.push("/biometric-evaluation")}
        >
          Run another verification
        </Button>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">Transaction log</h2>
          <div className="flex gap-2">
            <Button
              disabled={log.length === 0}
              size="sm"
              variant="secondary"
              onClick={downloadCsv}
            >
              <Download /> Download CSV
            </Button>
            <Button
              disabled={log.length === 0}
              size="sm"
              variant="secondary"
              onClick={() => {
                writeLog([]);
                setLog([]);
              }}
            >
              Clear log
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-left text-sm" data-testid="log">
            <thead className="bg-light-gray text-xs text-muted">
              <tr>
                {[
                  "Time",
                  "Session",
                  "Result",
                  "Liveness",
                  "Face match",
                  "Warnings",
                ].map((h) => (
                  <th
                    key={h}
                    className="whitespace-nowrap px-3 py-2 font-medium"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {log.length === 0 && (
                <tr>
                  <td className="px-3 py-4 text-muted" colSpan={6}>
                    No runs yet.
                  </td>
                </tr>
              )}
              {log.map((entry) => (
                <tr
                  key={entry.sessionId}
                  className="border-t border-line text-ink"
                >
                  <td className="whitespace-nowrap px-3 py-2">
                    {new Date(entry.time).toLocaleString()}
                  </td>
                  <td className="px-3 py-2">{entry.sessionNumber ?? "-"}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {entry.result}
                    {entry.status && entry.status !== entry.result
                      ? ` (${entry.status})`
                      : ""}
                  </td>
                  <td className="px-3 py-2">
                    {formatScore(entry.livenessScore)}
                  </td>
                  <td className="px-3 py-2">
                    {formatScore(entry.faceMatchScore)}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {entry.warningCodes.join(", ") || "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-ink">{value}</dd>
    </div>
  );
}
