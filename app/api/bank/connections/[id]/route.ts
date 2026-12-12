import { NextRequest } from "next/server";

import { bankAnswer, visitorOf } from "@/lib/bank/route";
import { readConnection } from "@/lib/bank/server";

export const dynamic = "force-dynamic";

/**
 * `GET /api/bank/connections/[id]`: the institution, accounts, balances and
 * recent transactions of one of this visitor's connections.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return bankAnswer(
    await readConnection((await params).id, (await visitorOf(request, false)).id),
  );
}
