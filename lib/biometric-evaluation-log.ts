/**
 * The browser-side bookkeeping of /biometric-evaluation: the transaction log
 * (localStorage) and the run of the current tab (sessionStorage). Everything
 * is best-effort: a blocked or full storage never stops a run. The store is
 * injected so tests can stub it. No `@/` imports: `npm test` loads it.
 */
import {
  FINAL_STATUSES,
  outcomeOf,
  type EvaluationDecision,
} from "./biometric-evaluation.ts";

export const PHOTO_KEY = "biometricEvaluationPhoto";
export const RUN_KEY = "biometricEvaluationRun";
export const LOG_KEY = "biometricEvaluationLog";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LogEntry {
  sessionId: string;
  /** The read token of the run; never exported. */
  token: string;
  time: string;
  sessionNumber: number | null;
  result: string;
  status: string;
  livenessScore: number | null;
  faceMatchScore: number | null;
  warningCodes: string[];
}

export interface CurrentRun {
  sessionId: string;
  token: string;
}

export function readLog(store: KeyValueStore): LogEntry[] {
  try {
    const parsed = JSON.parse(store.getItem(LOG_KEY) || "[]");

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLog(store: KeyValueStore, entries: LogEntry[]) {
  try {
    store.setItem(LOG_KEY, JSON.stringify(entries));
  } catch {
    // The page still works without a log.
  }
}

/** Adds a pending row, only when a run is created (newest first). */
export function addRun(
  store: KeyValueStore,
  run: CurrentRun,
  sessionNumber: number | null,
) {
  writeLog(store, [
    {
      sessionId: run.sessionId,
      token: run.token,
      time: new Date().toISOString(),
      sessionNumber,
      result: "Pending",
      status: "",
      livenessScore: null,
      faceMatchScore: null,
      warningCodes: [],
    },
    ...readLog(store).filter((entry) => entry.sessionId !== run.sessionId),
  ]);
}

/** Updates a row that is still in the log; never inserts one. */
export function updateRun(
  store: KeyValueStore,
  sessionId: string,
  decision: EvaluationDecision,
): LogEntry[] {
  const log = readLog(store);

  if (!log.some((entry) => entry.sessionId === sessionId)) return log;
  const next = log.map((entry) =>
    entry.sessionId === sessionId
      ? {
          ...entry,
          sessionNumber: decision.session_number ?? entry.sessionNumber,
          result: outcomeOf(decision.status),
          status: decision.status,
          livenessScore: decision.liveness?.score ?? null,
          faceMatchScore: decision.face_match?.score ?? null,
          warningCodes: decision.warnings.map((w) => w.risk),
        }
      : entry,
  );

  writeLog(store, next);

  return next;
}

/** Rows whose decision is not final yet and that can be read (newest 50). */
export function unresolvedRuns(log: LogEntry[]): LogEntry[] {
  return log
    .filter((entry) => entry.token && !FINAL_STATUSES.includes(entry.status))
    .slice(0, 50);
}

export function saveCurrentRun(store: KeyValueStore, run: CurrentRun) {
  try {
    store.setItem(RUN_KEY, JSON.stringify(run));
  } catch {
    // Best effort.
  }
}

export function readCurrentRun(store: KeyValueStore): CurrentRun | null {
  try {
    const parsed = JSON.parse(store.getItem(RUN_KEY) || "null");

    return parsed?.sessionId && parsed?.token ? parsed : null;
  } catch {
    return null;
  }
}

function csvCell(value: string | number | null) {
  const text = value === null ? "" : String(value);

  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The token is never part of the export. */
export function logToCsv(entries: LogEntry[]): string {
  const header = [
    "time",
    "session_number",
    "session_id",
    "result",
    "status",
    "liveness_score",
    "face_match_score",
    "warning_codes",
  ];
  const rows = entries.map((e) =>
    [
      e.time,
      e.sessionNumber,
      e.sessionId,
      e.result,
      e.status,
      e.livenessScore,
      e.faceMatchScore,
      e.warningCodes.join(" "),
    ]
      .map(csvCell)
      .join(","),
  );

  return [header.join(","), ...rows].join("\n");
}
