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

/** The browser's storage, or null when the getter itself throws (blocked storage). */
export function getStore(
  kind: "localStorage" | "sessionStorage",
): KeyValueStore | null {
  try {
    return (
      (globalThis as unknown as Record<string, KeyValueStore | undefined>)[
        kind
      ] ?? null
    );
  } catch {
    return null;
  }
}

export interface LockManagerLike {
  request<T>(name: string, callback: () => Promise<T> | T): Promise<T>;
}

export const LOG_LOCK = "biometric-evaluation-log";

function defaultLocks(): LockManagerLike | undefined {
  try {
    return (
      globalThis as unknown as { navigator?: { locks?: LockManagerLike } }
    ).navigator?.locks;
  } catch {
    return undefined;
  }
}

/**
 * Runs `fn` while holding the log's lock, so a read-modify-write of the log is
 * transactional across tabs. Without the Web Locks API it just runs `fn`.
 */
export async function withLogLock<T>(
  fn: () => Promise<T> | T,
  locks: LockManagerLike | undefined = defaultLocks(),
): Promise<T> {
  if (!locks) return fn();

  return locks.request(LOG_LOCK, fn);
}

export function readLog(store: KeyValueStore | null): LogEntry[] {
  try {
    const parsed = JSON.parse(store?.getItem(LOG_KEY) || "[]");

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLog(store: KeyValueStore | null, entries: LogEntry[]) {
  try {
    store?.setItem(LOG_KEY, JSON.stringify(entries));
  } catch {
    // The page still works without a log.
  }
}

/** Adds a pending row, only when a run is created (newest first). */
export function addRun(
  store: KeyValueStore | null,
  run: CurrentRun,
  sessionNumber: number | null,
  locks?: LockManagerLike,
): Promise<void> {
  return withLogLock(() => {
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
  }, locks);
}

/** Empties the log. */
export function clearLog(
  store: KeyValueStore | null,
  locks?: LockManagerLike,
): Promise<void> {
  return withLogLock(() => writeLog(store, []), locks);
}

function patchFrom(entry: LogEntry, decision: EvaluationDecision): LogEntry {
  return {
    ...entry,
    sessionNumber: decision.session_number ?? entry.sessionNumber,
    result: outcomeOf(decision.status),
    status: decision.status,
    livenessScore: decision.liveness?.score ?? null,
    faceMatchScore: decision.face_match?.score ?? null,
    warningCodes: decision.warnings.map((w) => w.risk),
  };
}

/**
 * Applies decisions to rows that are still in the log, re-reading storage
 * inside the lock; a row cleared meanwhile is never written back.
 */
export function updateRuns(
  store: KeyValueStore | null,
  updates: [string, EvaluationDecision][],
  locks?: LockManagerLike,
): Promise<LogEntry[]> {
  return withLogLock(() => {
    const log = readLog(store);
    const byId = new Map(updates);

    if (!log.some((entry) => byId.has(entry.sessionId))) return log;
    const next = log.map((entry) => {
      const decision = byId.get(entry.sessionId);

      return decision ? patchFrom(entry, decision) : entry;
    });

    writeLog(store, next);

    return next;
  }, locks);
}

export function updateRun(
  store: KeyValueStore | null,
  sessionId: string,
  decision: EvaluationDecision,
  locks?: LockManagerLike,
): Promise<LogEntry[]> {
  return updateRuns(store, [[sessionId, decision]], locks);
}

/** Rows whose decision is not final yet and that can be read. */
export function unresolvedRuns(log: LogEntry[]): LogEntry[] {
  return log.filter(
    (entry) => entry.token && !FINAL_STATUSES.includes(entry.status),
  );
}

const REFRESH_CONCURRENCY = 3;

/**
 * Refreshes every unresolved row, three reads at a time, then writes the
 * results back in one locked step. Returns how many reads failed.
 */
export async function refreshUnresolved(
  store: KeyValueStore | null,
  fetchOne: (entry: LogEntry) => Promise<EvaluationDecision>,
  locks?: LockManagerLike,
): Promise<{ log: LogEntry[]; failed: number }> {
  const queue = unresolvedRuns(readLog(store));
  const updates: [string, EvaluationDecision][] = [];
  let failed = 0;

  async function worker() {
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      try {
        updates.push([entry.sessionId, await fetchOne(entry)]);
      } catch {
        failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: REFRESH_CONCURRENCY }, worker));

  return { log: await updateRuns(store, updates, locks), failed };
}

export function saveCurrentRun(store: KeyValueStore | null, run: CurrentRun) {
  try {
    store?.setItem(RUN_KEY, JSON.stringify(run));
  } catch {
    // Best effort.
  }
}

export function readCurrentRun(store: KeyValueStore | null): CurrentRun | null {
  try {
    const parsed = JSON.parse(store?.getItem(RUN_KEY) || "null");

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
