/**
 * Shared by the /api/bank routes: the no-store answer, the one origin a frame
 * may be embedded on (this deployment's own site, never a request header) and
 * the visitor cookie.
 */
import { NextResponse } from "next/server";

import {
  newVisitor,
  readVisitor,
  VISITOR_COOKIE,
  visitorCookieValue,
} from "./visitor.ts";
import { apiKey, diditUrls } from "../didit/config.ts";

export const SITE_ORIGIN = diditUrls.site;

export interface Visitor {
  id: string | null;
  /** A cookie to set on the answer, for a visitor seen for the first time. */
  issue: string | null;
}

/** The visitor of a request; `create` mints one when there is no valid cookie. */
export function visitorOf(
  request: { cookies: { get(name: string): { value: string } | undefined } },
  create: boolean,
): Visitor {
  const id = readVisitor(request.cookies.get(VISITOR_COOKIE)?.value, apiKey());

  if (id || !create || !apiKey()) return { id, issue: null };

  const fresh = newVisitor();

  return { id: fresh, issue: visitorCookieValue(fresh, apiKey()) };
}

export function bankAnswer(
  answer: { status: number; body: Record<string, unknown> },
  visitor?: Visitor,
) {
  const response = NextResponse.json(answer.body, {
    status: answer.status,
    headers: { "Cache-Control": "no-store" },
  });

  if (visitor?.issue) {
    response.cookies.set(VISITOR_COOKIE, visitor.issue, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/api/bank",
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  return response;
}
