/**
 * Read tokens for /biometric-evaluation. A run's token proves that the browser
 * which created the session is the one asking for its decision: it is an HMAC
 * of the session id, signed with a key derived from the server's API key, so
 * there is no new secret to configure. Server-only (node:crypto); no `@/`
 * imports so `npm test` can load it.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const KEY_LABEL = "biometric-evaluation-read-token-v1";

/** The signing key for an API key. */
export function signingKeyFor(apiKey: string): Buffer {
  return createHmac("sha256", apiKey).update(KEY_LABEL).digest();
}

export function signReadToken(sessionId: string, key: Buffer): string {
  return createHmac("sha256", key).update(sessionId).digest("base64url");
}

/** Constant-time check; a missing or malformed token is simply refused. */
export function verifyReadToken(
  sessionId: string,
  token: string | null | undefined,
  key: Buffer,
): boolean {
  if (!token || !sessionId) return false;
  const expected = Buffer.from(signReadToken(sessionId, key));
  const given = Buffer.from(token);

  return given.length === expected.length && timingSafeEqual(given, expected);
}
