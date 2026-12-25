/**
 * Shared by the /api/bank routes: the no-store answer, the one origin a frame
 * may be embedded on (this deployment's own site, never a request header) and
 * the visitor cookie.
 */
import { createHash } from "node:crypto";

import { NextResponse } from "next/server";

import { currentVisitor } from "../didit/auth.ts";
import { apiKey, diditUrls } from "../didit/config.ts";

import {
  newVisitor,
  readVisitor,
  VISITOR_COOKIE,
  visitorCookieValue,
} from "./visitor.ts";

export const SITE_ORIGIN = diditUrls.site;

export interface Visitor {
  id: string | null;
  /** A cookie to set on the answer, for a visitor seen for the first time. */
  issue: string | null;
}

/**
 * The visitor of a request: the signed-in Didit user when there is one (so a
 * different account in the same browser never reads another's bank data), else
 * the anonymous signed cookie; `create` mints that cookie when it is missing.
 */
export async function visitorOf(
  request: { cookies: { get(name: string): { value: string } | undefined } },
  create: boolean,
): Promise<Visitor> {
  const user = await currentVisitor();

  if (user) {
    return {
      id: createHash("sha256")
        .update(`bank-user:${user.userId}`)
        .digest("hex")
        .slice(0, 32),
      issue: null,
    };
  }

  const id = readVisitor(request.cookies.get(VISITOR_COOKIE)?.value, apiKey());

  if (id || !create || !apiKey()) return { id, issue: null };

  const fresh = newVisitor();

  return { id: fresh, issue: visitorCookieValue(fresh, apiKey()) };
}

/** A POST must come from this deployment's own page, checked before Didit is called. */
export function fromThisSite(request: Request): boolean {
  return request.headers.get("origin") === SITE_ORIGIN;
}

export function bankAnswer(
  answer: {
    status: number;
    body: Record<string, unknown>;
    headers?: Record<string, string>;
  },
  visitor?: Visitor,
) {
  const response = NextResponse.json(answer.body, {
    status: answer.status,
    headers: { "Cache-Control": "no-store", ...answer.headers },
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
