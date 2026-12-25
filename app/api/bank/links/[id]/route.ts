import { NextRequest } from "next/server";

import { bankAnswer, visitorOf } from "@/lib/bank/route";
import { readBankLink } from "@/lib/bank/server";

export const dynamic = "force-dynamic";

/** `GET /api/bank/links/[id]`: where one of this visitor's links stands. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return bankAnswer(
    await readBankLink((await params).id, (await visitorOf(request, false)).id),
  );
}
