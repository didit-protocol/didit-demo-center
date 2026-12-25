/**
 * The multi-factor workflow (selfie, then a code sent to a phone), read by both
 * catalogues and by the daily budget that guards it, so all three always mean
 * the same one.
 *
 * It has no runtime imports, like `accs-workflows.ts`: `npm test` loads it
 * straight from Node.
 */
export const MULTI_FACTOR_WORKFLOW_ID =
  process.env.NEXT_PUBLIC_IS_STAGING === "true"
    ? "e4cecdd1-fb1d-4992-8fba-4175aaa2ba76"
    : "dbdb51a9-3763-4dcf-a32d-8fe5f40a699d";
