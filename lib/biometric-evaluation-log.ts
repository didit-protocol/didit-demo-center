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
      globalThis as unknown as {
        navigator?: { locks?: LockManagerLike };
      }
    ).navigator?.locks;
  } catch {
    return undefined;
  }
}

/** `undefined` means the browser's lock manager; `null` means none (for tests). */
function resolveLocks(
  locks: LockManagerLike | null | undefined,
): LockManagerLike | undefined {
  return locks === undefined ? defaultLocks() : (locks ?? undefined);
}

/**
 * Whether the log can be kept in this browser at all. Writes can only be
 * serialized across tabs with the Web Locks API, so without it no persistent
 * log is kept (a run's verdict still works from its own tab).
 */
export function canPersistLog(locks?: LockManagerLike | null): boolean {
  return !!resolveLocks(locks);
}

/** Runs `fn` while holding the log's lock; without the API it just runs `fn`. */
export async function withLogLock<T>(
  fn: () => Promise<T> | T,
  locks?: LockManagerLike | null,
): Promise<T> {
  const manager = resolveLocks(locks);

  if (!manager) return fn();

  return manager.request(LOG_LOCK, fn);
}

export function readLog(
  store: KeyValueStore | null,
  locks?: LockManagerLike | null,
): LogEntry[] {
  if (!canPersistLog(locks)) return [];
  try {
    const parsed = JSON.parse(store?.getItem(LOG_KEY) || "[]");

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Reports whether the log was saved. */
function writeLog(store: KeyValueStore | null, entries: LogEntry[]): boolean {
  try {
    if (!store) return false;
    store.setItem(LOG_KEY, JSON.stringify(entries));

    return true;
  } catch {
    return false;
  }
}

/** Adds a pending row, only when a run is created (newest first). */
export async function addRun(
  store: KeyValueStore | null,
  run: CurrentRun,
  sessionNumber: number | null,
  locks?: LockManagerLike | null,
): Promise<void> {
  if (!canPersistLog(locks)) return;
  await withLogLock(() => {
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
      ...readLog(store, locks).filter(
        (entry) => entry.sessionId !== run.sessionId,
      ),
    ]);
  }, locks);
}

/** Empties the log (removes the key, also where no log is kept). */
export function clearLog(
  store: KeyValueStore | null,
  locks?: LockManagerLike | null,
): Promise<void> {
  return withLogLock(() => {
    try {
      store?.removeItem(LOG_KEY);
    } catch {
      // Nothing to clear.
    }
  }, locks);
}

/**
 * A row after a decision: a final row never goes back to a decision that is
 * not final, a final decision always wins, and between two final decisions the
 * incoming one wins.
 */
export function applyDecision(
  entry: LogEntry,
  decision: EvaluationDecision,
): LogEntry {
  if (
    FINAL_STATUSES.includes(entry.status) &&
    !FINAL_STATUSES.includes(decision.status)
  ) {
    return entry;
  }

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
async function applyUpdates(
  store: KeyValueStore | null,
  updates: [string, EvaluationDecision][],
  locks?: LockManagerLike | null,
): Promise<{ log: LogEntry[]; saved: boolean }> {
  if (!canPersistLog(locks)) return { log: [], saved: true };

  return withLogLock(() => {
    const log = readLog(store, locks);
    const byId = new Map(updates);

    if (!log.some((entry) => byId.has(entry.sessionId))) {
      return { log, saved: true };
    }
    const next = log.map((entry) => {
      const decision = byId.get(entry.sessionId);

      return decision ? applyDecision(entry, decision) : entry;
    });

    return { log: next, saved: writeLog(store, next) };
  }, locks);
}

export async function updateRuns(
  store: KeyValueStore | null,
  updates: [string, EvaluationDecision][],
  locks?: LockManagerLike | null,
): Promise<LogEntry[]> {
  return (await applyUpdates(store, updates, locks)).log;
}

export function updateRun(
  store: KeyValueStore | null,
  sessionId: string,
  decision: EvaluationDecision,
  locks?: LockManagerLike | null,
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
  locks?: LockManagerLike | null,
): Promise<{ log: LogEntry[]; failed: number; saved: boolean }> {
  const queue = unresolvedRuns(readLog(store, locks));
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

  return { ...(await applyUpdates(store, updates, locks)), failed };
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
