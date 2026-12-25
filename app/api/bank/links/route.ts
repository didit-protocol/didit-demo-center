import { NextRequest } from "next/server";

import { parseLinkRequest } from "@/lib/bank/config";
import {
  bankAnswer,
  fromThisSite,
  SITE_ORIGIN,
  visitorOf,
} from "@/lib/bank/route";
import { createBankLink } from "@/lib/bank/server";
import { tooManyStarts } from "@/lib/visitor-limit";

export const dynamic = "force-dynamic";

/**
 * `POST /api/bank/links`: a real Didit Bank Link for the embedded frame. The
 * API key stays here; the browser gets the frame id and the link's client
 * token, which is made for the browser. The link belongs to this visitor's
 * signed cookie and may only be embedded on this site.
 */
export async function POST(request: NextRequest) {
  if (!fromThisSite(request)) {
    return bankAnswer({
      status: 403,
      body: { error: "Bank Link can only be started from this site." },
    });
  }

  const parsed = parseLinkRequest(await request.json().catch(() => null));

  if (!parsed.ok) {
    return bankAnswer({ status: 400, body: { error: parsed.message } });
  }

  const visitor = await visitorOf(request, true);

  if (!visitor.id) {
    return bankAnswer({
      status: 503,
      body: { error: "The demo is not configured here." },
    });
  }

  const limited = tooManyStarts(request);

  if (limited) return limited;

  return bankAnswer(
    await createBankLink(parsed.value, SITE_ORIGIN, visitor.id),
    visitor,
  );
}
