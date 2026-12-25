import { NextRequest } from "next/server";

import { bankAnswer, visitorOf } from "@/lib/bank/route";
import { readBankSession } from "@/lib/bank/server";

export const dynamic = "force-dynamic";

/** `GET /api/bank/sessions/[id]`: how one of this visitor's workflow sessions ended. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return bankAnswer(
    await readBankSession((await params).id, (await visitorOf(request, false)).id),
  );
}
