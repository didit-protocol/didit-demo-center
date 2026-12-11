/**
 * Shared by the /api/bank routes: the no-store answer and the origin a frame
 * may be embedded on.
 */
import { NextResponse } from "next/server";

import { diditUrls } from "../didit/config.ts";

import { embedOrigin } from "./config.ts";

export function bankAnswer(answer: {
  status: number;
  body: Record<string, unknown>;
}) {
  return NextResponse.json(answer.body, {
    status: answer.status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function requestOrigin(request: Request): string {
  return embedOrigin(request.headers.get("origin"), diditUrls.site);
}
