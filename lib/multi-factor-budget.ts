/**
 * How many times the multi-factor demo may start in one day (UTC).
 *
 * That demo sends a paid text message, and a script can change its address on
 * every start, so a limit per visitor does not hold it. This one ignores who is
 * asking: before a start it reads from Didit how many sessions the workflow
 * already has today, a count every server instance shares.
 *
 * Starts that arrive together read the same count, so a day can end above the
 * limit by as many as arrived at once.
 *
 * No `@/` imports: `npm test` loads it straight from Node.
 */

import { type DiditEnv, callDidit } from "./didit/server.ts";
import { MULTI_FACTOR_WORKFLOW_ID } from "./multi-factor-workflow.ts";

const DEFAULT_DAILY_STARTS = 20;

/** `MULTI_FACTOR_DAILY_STARTS`: a whole number, 0 closes the demo. Anything else is the default. */
export function dailyStarts(
  value = process.env.MULTI_FACTOR_DAILY_STARTS,
): number {
  const text = (value ?? "").trim();

  return /^\d{1,6}$/.test(text) ? Number(text) : DEFAULT_DAILY_STARTS;
}

/** The API reads a workflow id in any spelling of a UUID, so compare the digits only. */
function isMultiFactor(workflowId: unknown): boolean {
  const digits = (value: unknown) =>
    String(value)
      .toLowerCase()
      .replace(/^\s*urn:uuid:/, "")
      .replace(/[^0-9a-f]/g, "");

  return digits(workflowId) === digits(MULTI_FACTOR_WORKFLOW_ID);
}

/** Why the start is refused; the visitor reads the sentence the demo already uses for a failed start. */
export interface BudgetRefusal {
  status: number;
  body: { error: string };
}

function refusal(status: number): BudgetRefusal {
  return { status, body: { error: "The session could not be created." } };
}

/**
 * Null when a session of `workflowId` may start now. Call it right before the
 * session is requested. Every other workflow passes without a call to Didit.
 * When today's sessions cannot be read the start is refused: the reader that
 * fails open is the one a script would wait for.
 */
export async function overDailyBudget(
  workflowId: unknown,
  env?: DiditEnv,
  now = new Date(),
): Promise<BudgetRefusal | null> {
  if (!isMultiFactor(workflowId)) return null;
  const limit = dailyStarts();

  if (limit === 0) return refusal(429);

  // The list's own `count` stops at 100, so ask for the row that would be the
  // last one allowed: if it exists, the day is used up.
  const query = new URLSearchParams({
    workflow_id: MULTI_FACTOR_WORKFLOW_ID,
    date_from: now.toISOString().slice(0, 10),
    limit: "1",
    offset: String(limit - 1),
  });
  const today = await callDidit<{ results?: unknown }>(
    "GET",
    `/v3/sessions/?${query.toString()}`,
    undefined,
    env,
  );
  const rows = today.data?.results;

  if (!today.ok || !Array.isArray(rows)) return refusal(503);

  return rows.length > 0 ? refusal(429) : null;
}
