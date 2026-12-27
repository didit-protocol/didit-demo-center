/**
 * The iBeta liveness workflow, read by the /ibeta page and by the list of
 * workflows `/api/verification` may start.
 *
 * It has no runtime imports, like `accs-workflows.ts`: `npm test` loads it
 * straight from Node.
 */
export const IBETA_WORKFLOW_ID =
  process.env.NEXT_PUBLIC_IS_STAGING === "true"
    ? "4110eaa9-3f0d-4fd5-bf7e-90a8c8a8d565"
    : "36aa1546-d69f-4f33-b111-ce23615fde49";
