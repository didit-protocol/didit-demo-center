/**
 * Shared by the /biometric-evaluation pages and their decision route: the
 * workflow ids per environment and the reduction of a session decision to the
 * few fields the result page may show. No `@/` imports so `npm test` can load
 * it straight from Node.
 */
import { pick } from "./didit/config.ts";

/** Active liveness followed by a 1:1 face match against the uploaded photo. */
export const EVALUATION_WORKFLOW_ID = pick(
  "9bdcb1c2-4d9f-435f-96d7-4093daa38cc1",
  "75d07f93-f91a-4cee-9f28-4a5d7a2e07aa",
);

/** The decision route answers only for sessions of these two workflows. */
export const EVALUATION_WORKFLOW_IDS = [
  "9bdcb1c2-4d9f-435f-96d7-4093daa38cc1",
  "75d07f93-f91a-4cee-9f28-4a5d7a2e07aa",
];

/** Largest reference photo `portrait_image` accepts on session creation. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export const FINAL_STATUSES = [
  "Approved",
  "Declined",
  "In Review",
  "Expired",
  "Abandoned",
  "Kyc Expired",
];

export interface EvaluationDecision {
  session_id: string;
  session_number: number | null;
  status: string;
  created_at: string | null;
  liveness: { status: string | null; score: number | null } | null;
  face_match: { status: string | null; score: number | null } | null;
  warnings: { risk: string; short_description: string }[];
}

export type Outcome = "Accepted" | "Not accepted" | "Not completed" | "Pending";

/** Two levels: the outcome, and the exact status underneath it. */
export function outcomeOf(status: string | null | undefined): Outcome {
  const s = (status || "").toLowerCase();

  if (s === "approved") return "Accepted";
  if (s === "declined" || s === "in review") return "Not accepted";
  if (s === "expired" || s === "abandoned" || s === "kyc expired") {
    return "Not completed";
  }

  return "Pending";
}

type Row = Record<string, unknown>;

function asRows(value: unknown): Row[] {
  return Array.isArray(value)
    ? value.filter((v): v is Row => !!v && typeof v === "object")
    : [];
}

function str(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function block(rows: Row[]) {
  const last = rows[rows.length - 1];

  return last ? { status: str(last.status), score: num(last.score) } : null;
}

/** Keeps only the listed fields; nothing else of the decision leaves the server. */
export function reduceDecision(
  decision: Record<string, unknown>,
): EvaluationDecision | null {
  const workflowId = str(decision.workflow_id);

  if (!workflowId || !EVALUATION_WORKFLOW_IDS.includes(workflowId)) return null;

  const liveness = asRows(decision.liveness_checks);
  const faceMatches = asRows(decision.face_matches);
  const warnings = [...liveness, ...faceMatches].flatMap((row) =>
    asRows(row.warnings).map((w) => ({
      risk: str(w.risk) ?? "",
      short_description: str(w.short_description) ?? "",
    })),
  );

  return {
    session_id: str(decision.session_id) ?? "",
    session_number: num(decision.session_number),
    status: str(decision.status) ?? "",
    created_at: str(decision.created_at),
    liveness: block(liveness),
    face_match: block(faceMatches),
    warnings,
  };
}
