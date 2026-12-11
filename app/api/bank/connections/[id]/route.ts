import { bankAnswer } from "@/lib/bank/route";
import { readConnection } from "@/lib/bank/server";

export const dynamic = "force-dynamic";

/**
 * `GET /api/bank/connections/[id]`: the institution, accounts, balances and
 * recent transactions of one of this demo's connections.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return bankAnswer(await readConnection((await params).id));
}
