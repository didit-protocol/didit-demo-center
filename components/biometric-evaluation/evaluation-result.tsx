"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, CircleAlert, Download, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  FINAL_STATUSES,
  outcomeOf,
  type EvaluationDecision,
} from "@/lib/biometric-evaluation";
import {
  LOG_KEY,
  canPersistLog,
  clearLog,
  getStore,
  logToCsv,
  readCurrentRun,
  readLog,
  refreshUnresolved,
  updateRun,
  type CurrentRun,
  type LogEntry,
} from "@/lib/biometric-evaluation-log";

const POLL_MS = 3000;
const POLL_LIMIT_MS = 2 * 60 * 1000;

type Headline =
  | "Checking the result"
  | "Accepted"
  | "Not accepted"
  | "Not completed"
  | "Result unavailable";

const HEADLINE_STYLE = {
  Accepted: { color: "text-green-600", Icon: CheckCircle2 },
  "Not accepted": { color: "text-red-600", Icon: XCircle },
  "Not completed": { color: "text-amber-600", Icon: CircleAlert },
  "Checking the result": { color: "text-muted", Icon: CircleAlert },
  "Result unavailable": { color: "text-muted", Icon: CircleAlert },
} as const;

function formatScore(score: number | null) {
  return score === null ? "-" : String(Math.round(score * 100) / 100);
}

class NotFoundError extends Error {}

async function fetchDecision(run: CurrentRun) {
  const response = await fetch(
    `/api/biometric-evaluation/decision?session_id=${encodeURIComponent(run.sessionId)}`,
    { cache: "no-store", headers: { "x-evaluation-token": run.token } },
  );

  if (response.status === 404) throw new NotFoundError();
  if (!response.ok) throw new Error("The decision could not be read yet.");

  return (await response.json()) as EvaluationDecision;
}

/** The callback page: verdict from the fetched decision, polling and the transaction log. */
export function EvaluationResult() {
  const router = useRouter();
  const params = useSearchParams();
  const urlSessionId = params.get("verificationSessionId");
  const [run, setRun] = useState<CurrentRun | null>(null);
  const [isResolved, setIsResolved] = useState(false);
  const [decision, setDecision] = useState<EvaluationDecision | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const [isUnavailable, setIsUnavailable] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [failedRefreshes, setFailedRefreshes] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);
  const [canKeepLog, setCanKeepLog] = useState(true);

  // The run of this tab, matched against the session id of the callback URL.
  useEffect(() => {
    const tabRun = readCurrentRun(getStore("sessionStorage"));

    setRun(
      tabRun && (!urlSessionId || tabRun.sessionId === urlSessionId)
        ? tabRun
        : null,
    );
    setCanKeepLog(canPersistLog());
    setLog(readLog(getStore("localStorage")));
    setIsResolved(true);
  }, [urlSessionId]);

  // A Clear log (or any change) in another tab shows here without a reload.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key === LOG_KEY) {
        setLog(readLog(getStore("localStorage")));
      }
    }

    window.addEventListener("storage", onStorage);

    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Refreshes every row whose decision was not final when it was written.
  const reconcile = useCallback(async () => {
    const {
      log: next,
      failed,
      saved,
    } = await refreshUnresolved(getStore("localStorage"), fetchDecision);

    setLog(next);
    setFailedRefreshes(failed);
    setSaveFailed(!saved);

    return next;
  }, []);

  useEffect(() => {
    if (isResolved) reconcile();
  }, [isResolved, reconcile]);

  // Poll every 3 seconds for about 2 minutes while the status is not final.
  useEffect(() => {
    if (!isResolved || !run) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    setIsPolling(true);
    async function tick() {
      let isFinal = false;

      try {
        const next = await fetchDecision(run as CurrentRun);

        if (cancelled) return;
        setDecision(next);
        setIsUnavailable(false);
        setLog(
          await updateRun(
            getStore("localStorage"),
            (run as CurrentRun).sessionId,
            next,
          ),
        );
        isFinal = FINAL_STATUSES.includes(next.status);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof NotFoundError) {
          setIsUnavailable(true);
          setIsPolling(false);

          return;
        }
      }
      if (isFinal) {
        setIsPolling(false);

        return;
      }
      if (Date.now() - startedAt >= POLL_LIMIT_MS) {
        setTimedOut(true);
        setIsPolling(false);

        return;
      }
      timer = setTimeout(tick, POLL_MS);
    }
    tick();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isResolved, run]);

  const outcome = decision ? outcomeOf(decision.status) : "Pending";
  const cannotRead = isResolved && (!run || isUnavailable);
  const headline: Headline = cannotRead
    ? "Result unavailable"
    : outcome !== "Pending"
      ? outcome
      : timedOut && !decision
        ? "Result unavailable"
        : "Checking the result";
  const { color, Icon } = HEADLINE_STYLE[headline];

  async function downloadCsv() {
    const snapshot = await reconcile();
    const url = URL.createObjectURL(
      new Blob([logToCsv(snapshot)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const link = document.createElement("a");

    link.href = url;
    link.download = "biometric-evaluation-log.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    // 56rem, not 48rem: the log's five fixed columns take 599px, so at 48rem a
    // row with a warning code (LOW_LIVENESS_SCORE needs 161px) made the table
    // 26px wider than its card and clipped the last column behind a scrollbar.
    // At 56rem the Warnings column has 263px, enough for the longest codes this
    // workflow raises (32 characters); several codes wrap at their commas.
    <div className="container mx-auto max-w-4xl space-y-8 px-4 py-8">
      <div className="flex flex-col items-center space-y-4 py-4 text-center">
        <Icon className={`h-14 w-14 ${color}`} />
        <h1
          className={`text-3xl font-semibold sm:text-4xl ${color}`}
          data-testid="outcome"
        >
          {headline}
        </h1>
        {decision && (
          <p className="text-sm text-muted" data-testid="exact-status">
            Status: {decision.status}
          </p>
        )}
        {cannotRead && (
          <p className="text-xs text-muted">
            This run cannot be read from this browser tab.
          </p>
        )}
        {isPolling && (
          <p className="text-xs text-muted">
            Checking the decision every 3 seconds.
          </p>
        )}
        {timedOut && (
          <p className="text-xs text-muted">
            The decision is not final after 2 minutes. Reload to check again.
          </p>
        )}
      </div>

      {decision && !cannotRead && (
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
              onClick={async () => {
                await clearLog(getStore("localStorage"));
                setLog([]);
              }}
            >
              Clear log
            </Button>
          </div>
        </div>
        {!canKeepLog && (
          <p className="text-xs text-muted" data-testid="log-not-kept">
            The transaction log is not kept in this browser.
          </p>
        )}
        {saveFailed && (
          <p className="text-xs text-red-600">
            The refreshed results could not be saved in this browser.
          </p>
        )}
        {failedRefreshes > 0 && (
          <p className="text-xs text-red-600" data-testid="refresh-failed">
            {failedRefreshes} {failedRefreshes === 1 ? "result" : "results"}{" "}
            could not be refreshed.
          </p>
        )}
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
