import { NextResponse } from "next/server";

import { clientAddress } from "./client-address.ts";

/**
 * How often one visitor address may start something Didit bills for. The counts
 * live in this server's memory, so every running copy of the site counts on its
 * own: this stops one address from looping over a route, and it is not an exact
 * quota. The numbers leave room for an office or an event behind one address.
 */
interface Window {
  ms: number;
  max: number;
}

const MINUTE: Window = { ms: 60_000, max: 10 };
const HOUR: Window = { ms: 60 * 60_000, max: 100 };
/** Above this many addresses, the ones with nothing left to count are dropped. */
const MAX_ADDRESSES = 5000;

/**
 * A counter of its own: `take` returns 0 and counts the call, or the seconds to
 * wait when the address used up a window. A refused call is not counted.
 */
export function createLimiter(windows: Window[]) {
  const attempts = new Map<string, number[]>();
  const longest = Math.max(...windows.map((window) => window.ms));

  return function take(request: Request, now = Date.now()): number {
    const key = clientAddress(request);
    const hits = (attempts.get(key) ?? []).filter((t) => now - t < longest);

    for (const { ms, max } of windows) {
      const inside = hits.filter((t) => now - t < ms);

      if (inside.length >= max) {
        const freesAt = inside[inside.length - max]! + ms;

        return Math.max(1, Math.ceil((freesAt - now) / 1000));
      }
    }
    hits.push(now);
    attempts.set(key, hits);
    if (attempts.size > MAX_ADDRESSES) {
      for (const [address, times] of attempts) {
        if (times.every((t) => now - t >= longest)) attempts.delete(address);
      }
    }

    return 0;
  };
}

/** Shared by every route that starts a verification or a bank connection. */
const takeStart = createLimiter([MINUTE, HOUR]);

/** The 429 for an address that started too much, or null when it may go on. */
export function tooManyStarts(request: Request): NextResponse | null {
  const wait = takeStart(request);

  if (!wait) return null;

  return NextResponse.json(
    {
      error:
        "Too many demos were started from your network. Wait a few minutes and try again.",
    },
    {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": String(wait) },
    },
  );
}
