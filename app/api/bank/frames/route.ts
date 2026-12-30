import { NextRequest } from "next/server";

import { bankAnswer, fromThisSite } from "@/lib/bank/route";
import { frameForResume } from "@/lib/bank/server";

export const dynamic = "force-dynamic";

/**
 * `POST /api/bank/frames`: the frame id for the resume code a blocked-popup
 * bank hop brings back, so the page can reopen the frame at account selection.
 * The code is bound to the frame instance that started it; this only asks
 * Didit's public frame policy.
 */
export async function POST(request: NextRequest) {
  if (!fromThisSite(request)) {
    return bankAnswer({
      status: 403,
      body: { error: "Bank Link can only be resumed from this site." },
    });
  }

  const body = await request.json().catch(() => null);

  return bankAnswer(
    await frameForResume(
      body && typeof body === "object" ? (body as Record<string, unknown>).resume_code : null,
    ),
  );
}
