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

const LANGUAGE = /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export interface LinkRequest {
  access: BankAccess;
  alpha3: string | null;
  language: string | null;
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
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, message: "Send a JSON object." };
  }

  const input = body as Record<string, unknown>;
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

  const email =
    typeof input.end_user_email === "string" && input.end_user_email.trim()
      ? input.end_user_email.trim()
      : null;

  if (email && !EMAIL.test(email)) {
    return { ok: false, message: "Enter a valid email address." };
  }

  return { ok: true, value: { access, alpha3, language, email } };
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

/**
 * A hosted Bank Link address: exactly the configured hosted origin and one
 * `/bank/link/<token>` path segment, nothing after it.
 */
export function hostedLinkUrl(url: unknown, expectedOrigin: string): string | null {
  if (typeof url !== "string") return null;

  try {
    const parsed = new URL(url);

    return parsed.origin === expectedOrigin &&
      !parsed.username &&
      !parsed.password &&
      /^\/bank\/link\/[A-Za-z0-9_-]{8,}\/?$/.test(parsed.pathname)
      ? url
      : null;
  } catch {
    return null;
  }
}

/** Whether a frame message proves the resume code was redeemed (and so spends the record). */
export function spendsResumeCode(kind: FrameEvent["kind"]): boolean {
  return kind === "progress" || kind === "success" || kind === "exit" || kind === "close";
}

export const FRAME_ID = /^frm_[A-Za-z0-9_-]{8,124}$/;

/**
 * `<hosted origin>/bank/frame/<frame id>#t=<client token>&parent_origin=...`:
 * the token travels in the fragment, so it never reaches a server log.
 */
export function frameAddress(input: {
  origin: string;
  frameId: string;
  /** A new frame is opened with the link's token... */
  token?: string;
  /** ...a resumed one with the single-use code of the bank hop. */
  resumeCode?: string;
  parentOrigin: string;
  instanceId: string;
}): string {
  const hash = new URLSearchParams(
    input.resumeCode
      ? { resume_code: input.resumeCode, resume: "1" }
      : { t: input.token ?? "" },
  );

  hash.set("parent_origin", input.parentOrigin);
  hash.set("instance_id", input.instanceId);
  hash.set("v", "1");

  return `${input.origin}/bank/frame/${encodeURIComponent(input.frameId)}#${hash}`;
}

export type FrameEvent =
  | {
      kind: "success";
      linkId: string | null;
      connectionId: string | null;
      connectionIds: string[];
    }
  | { kind: "exit"; reason: string }
  | { kind: "close" }
  | { kind: "open_bank"; requestId: string }
  | { kind: "bank_url"; requestId: string; url: string }
  | { kind: "redirect"; requestId: string | null; resumeCode: string | null }
  | { kind: "progress" }
  | { kind: "ready" }
  | { kind: "other" };

const PREFIX = "didit:bank_link:";
/** Events that only a frame that redeemed the link or code can send. */
const PROGRESS = new Set([
  "opened",
  "consent_shown",
  "consent_accepted",
  "institution_selected",
  "bank_redirect",
  "bank_returned",
  "accounts_selected",
]);
const RESUME_CODE = /^rsc_[A-Za-z0-9_.-]{16,200}$/;

/** A bank address the popup may be sent to: https only. */
export function safeBankUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;

  try {
    const url = new URL(value);

    return url.protocol === "https:" && !url.username && !url.password
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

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
  const requestId = text(payload.request_id);

  if (name === "success") {
    const ids = Array.isArray(payload.connection_ids)
      ? payload.connection_ids.filter(
          (id): id is string => typeof id === "string" && id.length > 0,
        )
      : [];
    const single = text(payload.connection_id);

    return {
      kind: "success",
      linkId: text(payload.link_id) ?? text(message.link_id),
      connectionId: single,
      connectionIds: ids.length ? ids : single ? [single] : [],
    };
  }
  if (name === "exit") {
    return { kind: "exit", reason: text(payload.reason) ?? "closed" };
  }
  if (name === "close_request") return { kind: "close" };
  if (name === "open_bank") {
    return requestId ? { kind: "open_bank", requestId } : { kind: "other" };
  }
  if (name === "bank_url") {
    const url = safeBankUrl(payload.url);

    return requestId && url
      ? { kind: "bank_url", requestId, url }
      : { kind: "other" };
  }
  if (name === "redirect_request") {
    const code = text(payload.resume_code);

    return {
      kind: "redirect",
      requestId,
      resumeCode: code && RESUME_CODE.test(code) ? code : null,
    };
  }

  return PROGRESS.has(name) ? { kind: "progress" } : { kind: "other" };
}

/** What the page tells the frame about the bank window it was asked to open. */
export function popupStateMessage(
  requestId: string,
  state: "opened" | "blocked" | "closed",
) {
  return {
    type: `${PREFIX}popup_state`,
    v: 1,
    data: { request_id: requestId, state },
    timestamp: Date.now(),
  };
}

/**
 * The hosted page that continues the bank step as a top-level page when the
 * popup was blocked: everything travels in the fragment, never the token.
 */
export function resumeAddress(input: {
  origin: string;
  resumeCode: string;
  instanceId: string;
  returnTo: string;
}): string {
  const hash = new URLSearchParams({
    resume_code: input.resumeCode,
    instance_id: input.instanceId,
    v: "1",
    return: input.returnTo,
  });

  return `${input.origin}/bank/link/#${hash}`;
}
