import { NextRequest } from "next/server";

import { parseLinkRequest } from "@/lib/bank/config";
import { bankAnswer, requestOrigin } from "@/lib/bank/route";
import { createBankLink } from "@/lib/bank/server";

export const dynamic = "force-dynamic";

/**
 * `POST /api/bank/links`: a real Didit Bank Link for the embedded frame. The
 * API key stays here; the browser gets the frame id and the link's client
 * token, which is made for the browser.
 */
export async function POST(request: NextRequest) {
  const parsed = parseLinkRequest(await request.json().catch(() => null));

  if (!parsed.ok) return bankAnswer({ status: 400, body: { error: parsed.message } });

  return bankAnswer(await createBankLink(parsed.value, requestOrigin(request)));
}
