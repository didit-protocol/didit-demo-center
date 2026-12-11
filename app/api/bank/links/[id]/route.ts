import { bankAnswer } from "@/lib/bank/route";
import { readBankLink } from "@/lib/bank/server";

export const dynamic = "force-dynamic";

/** `GET /api/bank/links/[id]`: where one of this demo's links stands. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return bankAnswer(await readBankLink((await params).id));
}
