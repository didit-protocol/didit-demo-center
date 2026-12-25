import { NextRequest } from "next/server";

import {
  bankAnswer,
  fromThisSite,
  SITE_ORIGIN,
  visitorOf,
} from "@/lib/bank/route";
import { bankWorkflowId, createBankSession } from "@/lib/bank/server";
import { startLimit } from "@/lib/visitor-limit";

export const dynamic = "force-dynamic";

/**
 * `POST /api/bank/sessions`: a Workflow Bank Verification session when a Bank
 * workflow is configured (DIDIT_BANK_WORKFLOW_ID, which an operator sets
 * only to a sandbox workflow). Without one it answers
 * `{ fallback: "bank_link" }` and the page offers the standalone Bank Link.
 */
export async function POST(request: NextRequest) {
  if (!fromThisSite(request)) {
    return bankAnswer({
      status: 403,
      body: { error: "Bank verification can only be started from this site." },
    });
  }

  const workflowId = bankWorkflowId();

  if (!workflowId) {
    return bankAnswer({ status: 200, body: { fallback: "bank_link" } });
  }

  const visitor = await visitorOf(request, true);

  if (!visitor.id) {
    return bankAnswer({
      status: 503,
      body: { error: "The demo is not configured here." },
    });
  }

  return bankAnswer(
    await createBankSession(
      SITE_ORIGIN,
      workflowId,
      visitor.id,
      undefined,
      undefined,
      startLimit(request),
    ),
    visitor,
  );
}
