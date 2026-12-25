import { createHash, randomBytes } from "node:crypto";

import { NextResponse } from "next/server";

import { clientAddress } from "./client-address.ts";

/**
 * How often one visitor address may start a demo that runs a real check. The
 * counts live in the memory of one server instance: every further instance
 * counts by itself. The numbers leave room for an office or an event behind
 * one address.
 */
interface Window {
  ms: number;
  max: number;
}

const MINUTE: Window = { ms: 60_000, max: 10 };
const HOUR: Window = { ms: 60 * 60_000, max: 100 };

/** Addresses are kept only as a hash that nobody outside this process can recompute. */
const SALT = randomBytes(32);

function visitorKey(request: Request): string {
  return createHash("sha256")
    .update(SALT)
    .update(clientAddress(request))
    .digest("base64url");
}

/**
 * A counter of its own: `take` returns 0 and counts the call, or the seconds
 * until every used-up window is free again. A refused call is not counted. A
 * visitor is forgotten once the longest window has passed without a call.
 */
export function createLimiter(
  windows: Window[],
  attempts = new Map<string, number[]>(),
) {
  const longest = Math.max(...windows.map((window) => window.ms));
  let sweeping = false;

  function sweepLater() {
    if (sweeping) return;
    sweeping = true;
    setTimeout(() => {
      const now = Date.now();

      sweeping = false;
      for (const [visitor, times] of attempts) {
        if (now - times.at(-1)! >= longest) attempts.delete(visitor);
      }
      if (attempts.size) sweepLater();
    }, longest).unref();
  }

  return function take(request: Request, now = Date.now()): number {
    const key = visitorKey(request);
    const hits = (attempts.get(key) ?? []).filter((t) => now - t < longest);
    let freeAt = 0;

    for (const { ms, max } of windows) {
      const inside = hits.filter((t) => now - t < ms);

      if (inside.length >= max)
        freeAt = Math.max(freeAt, inside[inside.length - max]! + ms);
    }
    if (freeAt) return Math.max(1, Math.ceil((freeAt - now) / 1000));
    hits.push(now);
    attempts.set(key, hits);
    sweepLater();

    return 0;
  };
}

/** Shared by every route that starts a verification or a bank connection. */
const takeStart = createLimiter([MINUTE, HOUR]);

/** The answer for an address that started too much. */
export interface Refusal {
  status: number;
  body: { error: string };
  headers: Record<string, string>;
}

/** Counts one start, or says why it may not go on. */
export type Admit = () => Refusal | null;

/**
 * For a handler that still has something to check: it calls this right before
 * it asks Didit for a new session, so a refused form or a resumed session
 * never uses up a start.
 */
export function startLimit(request: Request): Admit {
  return () => {
    const wait = takeStart(request);

    if (!wait) return null;
    const minutes = Math.ceil(wait / 60);

    return {
      status: 429,
      body: {
        error: `Too many demos were started from your network. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
      },
      headers: { "Cache-Control": "no-store", "Retry-After": String(wait) },
    };
  };
}

/** The same as a response, for a route that has checked everything itself. */
export function tooManyStarts(request: Request): NextResponse | null {
  const refusal = startLimit(request)();

  return (
    refusal &&
    NextResponse.json(refusal.body, {
      status: refusal.status,
      headers: refusal.headers,
    })
  );
}
