/**
 * The visitor of the Bank demo: an anonymous id in a signed, HttpOnly cookie.
 * Every link and connection the demo creates carries it in `vendor_data`, and a
 * read returns only records with the same id, so one visitor can never read
 * another's bank data. No `@/` imports: `npm test` loads it straight from Node.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const VISITOR_COOKIE = "bk_v";
const ID = /^[0-9a-f]{32}$/;

function sign(id: string, key: string): string {
  return createHmac("sha256", `bank-demo:${key}`)
    .update(id)
    .digest("hex")
    .slice(0, 32);
}

export function newVisitor(): string {
  return randomBytes(16).toString("hex");
}

/** The cookie value for a visitor id. */
export function visitorCookieValue(id: string, key: string): string {
  return `${id}.${sign(id, key)}`;
}

/** The visitor id inside a cookie value, or null when it is not ours. */
export function readVisitor(
  value: string | undefined | null,
  key: string,
): string | null {
  if (!value || !key) return null;

  const [id, signature, extra] = value.split(".");

  if (extra !== undefined || !id || !signature || !ID.test(id)) return null;

  const expected = Buffer.from(sign(id, key));
  const actual = Buffer.from(signature);

  return actual.length === expected.length && timingSafeEqual(actual, expected)
    ? id
    : null;
}

/** The `vendor_data` of everything this visitor creates. */
export function vendorPrefix(visitor: string): string {
  return `bank-demo-${visitor}-`;
}
