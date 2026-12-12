/**
 * Pure rules for a Bank Link run's connection ids. No `@/` imports: `npm test`
 * loads it straight from Node.
 */

/**
 * A run that allows one bank holds only its winning (last) id, from the moment
 * it is known: it can never carry two ids, never let an earlier one replace a
 * later one on retry, and never leave a superseded one behind to be retried.
 * `multi` undefined (not decided yet) leaves the ids alone.
 */
export function normalizeRunIds(ids: string[], multi: boolean | undefined): string[] {
  return multi === false ? ids.slice(-1) : ids;
}
