/**
 * Bank Verification demo (/bank): the pure half. What a visitor may ask for,
 * how the embedded frame address is built and which messages from the frame
 * are accepted. No `@/` imports: `npm test` loads it straight from Node.
 */

export type BankAccess = "ongoing" | "one_time";

/** The country selector: `auto` lets the person pick inside the frame. */
export const BANK_COUNTRIES = [
  { id: "auto", label: "Auto", alpha3: null },
  { id: "ES", label: "Spain", alpha3: "ESP" },
  { id: "GB", label: "United Kingdom", alpha3: "GBR" },
  { id: "DE", label: "Germany", alpha3: "DEU" },
  { id: "FR", label: "France", alpha3: "FRA" },
  { id: "US", label: "United States", alpha3: "USA" },
] as const;

export type BankCountryId = (typeof BANK_COUNTRIES)[number]["id"];

/** Every link, connection and session this demo creates carries this prefix. */
export const BANK_VENDOR_PREFIX = "bank-demo-";

const LANGUAGE = /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/;
const REFERENCE = /^[A-Za-z0-9_-]{8,64}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export interface LinkRequest {
  access: BankAccess;
  alpha3: string | null;
  language: string | null;
  reference: string | null;
  email: string | null;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

/**
 * What `POST /api/bank/links` accepts. Everything is checked here, so nothing
 * a visitor sends reaches Didit unchecked. `allow_multiple_institutions` is a
 * demo preference the page keeps (the hosted flow lets a person connect one
 * bank per link, and the page adds each one to the result), so it is read and
 * ignored here.
 */
export function parseLinkRequest(body: unknown): Parsed<LinkRequest> {
  const input = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;
  const access = input.access ?? "ongoing";

  if (access !== "ongoing" && access !== "one_time") {
    return { ok: false, message: "access must be ongoing or one_time." };
  }

  let alpha3: string | null = null;

  if (input.country !== undefined && input.country !== "auto") {
    const country = BANK_COUNTRIES.find((item) => item.id === input.country);

    if (!country) return { ok: false, message: "That country is not offered." };
    alpha3 = country.alpha3;
  }

  const language =
    typeof input.language === "string" && input.language
      ? input.language
      : null;

  if (language && !LANGUAGE.test(language)) {
    return { ok: false, message: "That language code is not valid." };
  }

  const reference =
    typeof input.end_user_reference === "string" && input.end_user_reference
      ? input.end_user_reference
      : null;

  if (reference && !REFERENCE.test(reference)) {
    return { ok: false, message: "That visitor reference is not valid." };
  }

  const email =
    typeof input.end_user_email === "string" && input.end_user_email.trim()
      ? input.end_user_email.trim()
      : null;

  if (email && !EMAIL.test(email)) {
    return { ok: false, message: "Enter a valid email address." };
  }

  return { ok: true, value: { access, alpha3, language, reference, email } };
}

/**
 * The origin the frame may be embedded on: the page's own origin when it is
 * an https didit.me host or this site, else the site itself. Never a value
 * the visitor typed: it comes from the request's host.
 */
export function embedOrigin(requestOrigin: string | null, site: string) {
  try {
    const url = new URL(requestOrigin ?? "");

    if (
      url.protocol === "https:" &&
      (url.origin === site || url.hostname.endsWith(".didit.me"))
    ) {
      return url.origin;
    }
  } catch {
    // Falls through to the site.
  }

  return site;
}

/** The hosted page's origin for a link `url`, only when it is a didit.me host. */
export function hostedOrigin(url: unknown): string | null {
  if (typeof url !== "string") return null;

  try {
    const parsed = new URL(url);

    return parsed.protocol === "https:" && parsed.hostname.endsWith(".didit.me")
      ? parsed.origin
      : null;
  } catch {
    return null;
  }
}

export const FRAME_ID = /^frm_[A-Za-z0-9_-]{8,124}$/;

/**
 * `<hosted origin>/bank/frame/<frame id>#t=<client token>&parent_origin=...`:
 * the token travels in the fragment, so it never reaches a server log.
 */
export function frameAddress(input: {
  origin: string;
  frameId: string;
  token: string;
  parentOrigin: string;
  instanceId: string;
}): string {
  const hash = new URLSearchParams({
    t: input.token,
    parent_origin: input.parentOrigin,
    instance_id: input.instanceId,
  });

  return `${input.origin}/bank/frame/${encodeURIComponent(input.frameId)}#${hash}`;
}

export type FrameEvent =
  | { kind: "success"; linkId: string | null; connectionId: string | null }
  | { kind: "exit"; reason: string }
  | { kind: "close" }
  | { kind: "redirect" }
  | { kind: "ready" }
  | { kind: "other" };

const PREFIX = "didit:bank_link:";

/**
 * Reads one `postMessage` from the frame (docs: link-contract/events.md,
 * "Web wire format"). The caller has already checked the origin and the
 * source window; this checks the envelope: type prefix and version 1.
 */
export function parseFrameMessage(data: unknown): FrameEvent | null {
  if (!data || typeof data !== "object") return null;

  const message = data as Record<string, unknown>;
  const type = message.type;

  if (type === "didit:ready") return { kind: "ready" };
  if (typeof type !== "string" || !type.startsWith(PREFIX)) return null;
  if (message.v !== 1) return null;

  const name = type.slice(PREFIX.length);
  const payload = (
    message.data && typeof message.data === "object" ? message.data : {}
  ) as Record<string, unknown>;
  const text = (value: unknown) =>
    typeof value === "string" && value ? value : null;

  if (name === "success") {
    return {
      kind: "success",
      linkId: text(payload.link_id) ?? text(message.link_id),
      connectionId: text(payload.connection_id),
    };
  }
  if (name === "exit") {
    return { kind: "exit", reason: text(payload.reason) ?? "closed" };
  }
  if (name === "close_request") return { kind: "close" };
  if (name === "redirect_request") return { kind: "redirect" };

  return { kind: "other" };
}
