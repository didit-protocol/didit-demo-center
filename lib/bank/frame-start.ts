/**
 * How the Bank Link modal gets its frame: a resumed hop looks the frame up
 * with the saved resume code and never creates a link; a new modal creates one.
 * The browser's `fetch` is a parameter so `npm test` can drive it. No `@/` imports.
 */

import { frameAddress } from "./config.ts";
import { readResumeRecord, type BankResume } from "./resume.ts";

export interface FrameStart {
  origin: string;
  src: string;
  instanceId: string;
  /** The link this start created; null for a resumed hop. */
  linkId: string | null;
}

/** A start that failed; `retire` means the resume code is spent for good. */
export class FrameStartError extends Error {
  readonly retire: boolean;

  constructor(message: string, retire = false) {
    super(message);
    this.retire = retire;
  }
}

/**
 * Whether a modal starts as a resumed hop: it was handed a code, or storage
 * holds one. The modal and the tests use this same initializer.
 */
export function initialResumeLive(
  storage: Pick<Storage, "getItem"> | null,
  resume: { code: string } | null | undefined,
): boolean {
  if (resume?.code) return true;

  return Boolean(storage && readResumeRecord(storage as Storage)?.code);
}

export async function startFrame(input: {
  /**
   * Where the saved resume record lives: the modal starts from what is stored,
   * so a refresh retries the same code.
   */
  storage: Pick<Storage, "getItem"> | null;
  /** Used only when storage is unavailable. */
  fallback?: (BankResume & { code: string }) | null;
  /** The hosted Didit origin a resume record must name: nothing else is framed. */
  expectedOrigin: string;
  /** False once the code was refused for good: a new link is made instead. */
  resumeLive: boolean;
  params: object;
  parentOrigin: string;
  fetcher: typeof fetch;
  newInstanceId: () => string;
  signal?: AbortSignal;
}): Promise<FrameStart> {
  const json = { "Content-Type": "application/json" };

  const stored = input.storage ? readResumeRecord(input.storage as Storage) : null;
  // The stored code first; when storage lost it (a write that threw), the
  // validated in-memory code the modal was given.
  const resume = !input.resumeLive
    ? null
    : stored?.code
      ? (stored as BankResume & { code: string })
      : (input.fallback ?? null);

  if (resume) {
    // A record from storage or memory is data: only the hosted origin is framed.
    if (resume.origin !== input.expectedOrigin) {
      throw new FrameStartError("This bank step can no longer be resumed. Start again.", true);
    }

    const answer = await input.fetcher("/api/bank/frames", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ resume_code: resume.code }),
      signal: input.signal,
    });
    const data = await answer.json().catch(() => null);

    if (!answer.ok || !data?.frame_id) {
      // 410 and 400 are final; a 503 keeps the code so the lookup is retried.
      throw new FrameStartError(
        (data && typeof data.error === "string" && data.error) ||
          "This bank step can no longer be resumed. Start again.",
        answer.status === 410 || answer.status === 400,
      );
    }

    return {
      origin: resume.origin,
      instanceId: resume.instanceId,
      linkId: null,
      src: frameAddress({
        origin: resume.origin,
        frameId: data.frame_id,
        resumeCode: resume.code,
        parentOrigin: input.parentOrigin,
        instanceId: resume.instanceId,
      }),
    };
  }

  const response = await input.fetcher("/api/bank/links", {
    method: "POST",
    headers: json,
    body: JSON.stringify(input.params),
    signal: input.signal,
  });
  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    throw new FrameStartError(
      (data && typeof data.error === "string" && data.error) ||
        "The bank link could not be created.",
    );
  }
  if (data.parent_origin !== input.parentOrigin) {
    throw new FrameStartError(
      "Bank Link can only be embedded on demos.didit.me. Open this page there.",
    );
  }

  const instanceId = input.newInstanceId();

  return {
    origin: data.origin,
    instanceId,
    linkId: String(data.link_id),
    src: frameAddress({
      origin: data.origin,
      frameId: data.frame_id,
      token: data.client_token,
      parentOrigin: data.parent_origin,
      instanceId,
    }),
  };
}

/**
 * The earlier link a start replaces: only when the start made a brand-new link
 * that is not the one already held. A resumed start (any number of retries) and
 * a start that failed replace nothing.
 */
export function replacedLink(
  previous: string | null,
  started: { linkId: string | null } | null,
): string | null {
  return previous && started?.linkId && started.linkId !== previous ? previous : null;
}

/** The link a success belongs to: the frame's own, else the one this modal holds. */
export function successLinkId(
  messageLinkId: string | null,
  createdLink: string | null,
): string | null {
  return messageLinkId ?? createdLink;
}

/**
 * The link a modal holds when it starts: the one it was handed, or the one of a
 * stored resume record that carries a code. A record without a code is an
 * unrelated pending full-page handoff and is never this modal's link.
 */
export function initialHeldLink(
  storage: Pick<Storage, "getItem"> | null,
  resume: { linkId: string | null } | null | undefined,
): string | null {
  if (resume?.linkId) return resume.linkId;

  const stored = storage ? readResumeRecord(storage as Storage) : null;

  return stored?.code ? stored.linkId : null;
}
