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
 * Until `MULTI_FACTOR_DAILY_STARTS` is set it only counts: every start runs as
 * before, and the log says which ones the limit of 20 would have refused.
 *
 * No `@/` imports: `npm test` loads it straight from Node.
 */

import { type DiditEnv, apiPath, callDidit } from "./didit/server.ts";
import { MULTI_FACTOR_WORKFLOW_ID } from "./multi-factor-workflow.ts";

const DEFAULT_DAILY_STARTS = 20;

/** Whether the limit refuses anybody. Without the setting it only counts. */
export function limitIsOn(
  value = process.env.MULTI_FACTOR_DAILY_STARTS,
): boolean {
  return (value ?? "").trim() !== "";
}

/** `MULTI_FACTOR_DAILY_STARTS`: a whole number, 0 closes the demo. Anything else is the default. */
export function dailyStarts(
  value = process.env.MULTI_FACTOR_DAILY_STARTS,
): number {
  const text = (value ?? "").trim();

  return /^\d{1,6}$/.test(text) ? Number(text) : DEFAULT_DAILY_STARTS;
}

/** Why the start is refused; the visitor reads the sentence the demo already uses for a failed start. */
export interface BudgetRefusal {
  status: number;
  body: { error: string };
}

function refusal(status: number, why: string): BudgetRefusal | null {
  const on = limitIsOn();

  console.warn(`multi_factor_limit ${why} refused=${on ? "yes" : "no"}`);
  if (!on) return null;

  return { status, body: { error: "The session could not be created." } };
}

/**
 * Null when a session of `workflowId` may start now. Call it right before the
 * session is requested, with an id from this site's own lists: the API starts
 * the same workflow from other spellings and from a version's id too, so an id
 * the browser sent must be looked up first (`catalogueWorkflow`). Every other
 * workflow passes without a call to Didit.
 * When today's sessions cannot be read the start is refused, so an outage of the
 * count never opens the demo to a script. While the limit only counts, both
 * cases are written to the log and the start runs.
 */
export async function overDailyBudget(
  workflowId: string | null,
  env?: DiditEnv,
  now = new Date(),
): Promise<BudgetRefusal | null> {
  if (workflowId !== MULTI_FACTOR_WORKFLOW_ID) return null;
  const limit = dailyStarts();

  if (limit === 0) return refusal(429, "closed");

  // The list's own `count` stops at 100, so ask for the row that would be the
  // last one allowed: if it exists, the day is used up.
  const today = await callDidit<{ results?: unknown }>(
    "GET",
    apiPath`/v3/sessions/?workflow_id=${MULTI_FACTOR_WORKFLOW_ID}&date_from=${now.toISOString().slice(0, 10)}&fields=ids&limit=1&offset=${limit - 1}`,
    undefined,
    env,
  );
  const rows = today.data?.results;

  if (!today.ok || !Array.isArray(rows))
    return refusal(503, `unreadable status=${today.status}`);

  return rows.length > 0 ? refusal(429, "used_up") : null;
}
