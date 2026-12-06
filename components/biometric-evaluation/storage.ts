/** Browser-only storage for /biometric-evaluation: nothing here reaches our server. */
import type { EvaluationDecision } from "@/lib/biometric-evaluation";

export const PHOTO_KEY = "biometricEvaluationPhoto";
export const SESSION_KEY = "biometricEvaluationSessionId";
export const LOG_KEY = "biometricEvaluationLog";

export interface LogEntry {
  sessionId: string;
  time: string;
  sessionNumber: number | null;
  result: string;
  status: string;
  livenessScore: number | null;
  faceMatchScore: number | null;
  warningCodes: string[];
}

export function readLog(): LogEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOG_KEY) || "[]");

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLog(entries: LogEntry[]) {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(entries));
  } catch {
    // Storage can be blocked; the page still works without a log.
  }
}

/** Adds a pending row for a run that has just started (newest first). */
export function addPendingRun(sessionId: string) {
  writeLog([
    {
      sessionId,
      time: new Date().toISOString(),
      sessionNumber: null,
      result: "Pending",
      status: "",
      livenessScore: null,
      faceMatchScore: null,
      warningCodes: [],
    },
    ...readLog().filter((entry) => entry.sessionId !== sessionId),
  ]);
}

/** Updates the row of a session when its decision arrives. */
export function updateRun(
  sessionId: string,
  decision: EvaluationDecision,
  result: string,
): LogEntry[] {
  const log = readLog();
  const patch = {
    sessionNumber: decision.session_number,
    result,
    status: decision.status,
    livenessScore: decision.liveness?.score ?? null,
    faceMatchScore: decision.face_match?.score ?? null,
    warningCodes: decision.warnings.map((w) => w.risk),
  };
  const next = log.some((entry) => entry.sessionId === sessionId)
    ? log.map((entry) =>
        entry.sessionId === sessionId ? { ...entry, ...patch } : entry,
      )
    : [
        {
          sessionId,
          time: decision.created_at || new Date().toISOString(),
          ...patch,
        },
        ...log,
      ];

  writeLog(next);

  return next;
}

function csvCell(value: string | number | null) {
  const text = value === null ? "" : String(value);

  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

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
