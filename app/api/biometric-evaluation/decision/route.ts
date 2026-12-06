import { NextRequest, NextResponse } from "next/server";

import { didit } from "@/lib/didit/server";
import { reduceDecision } from "@/lib/biometric-evaluation";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * The /biometric-evaluation result page reads its decision here, so the API
 * key stays on the server. It answers only for sessions of the evaluation
 * workflows and returns a reduced body: status, scores and warning codes.
 */
export async function GET(request: NextRequest) {
  const sessionId = request.nextUrl.searchParams.get("session_id") || "";

  if (!UUID.test(sessionId)) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: NO_STORE },
    );
  }

  const result = await didit.sessions.decision(sessionId);

  if (!result.ok || !result.data) {
    return NextResponse.json(
      { error: result.status === 404 ? "Not found" : "Decision unavailable" },
      { status: result.status === 404 ? 404 : 502, headers: NO_STORE },
    );
  }

  const reduced = reduceDecision(result.data);

  if (!reduced) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: NO_STORE },
    );
  }

  return NextResponse.json(reduced, { headers: NO_STORE });
}
