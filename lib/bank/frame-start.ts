/**
 * How the Bank Link modal gets its frame: a resumed hop looks the frame up
 * with the saved resume code and never creates a link; a new modal creates one.
 * The browser's `fetch` is a parameter so `npm test` can drive it. No `@/` imports.
 */

import { frameAddress } from "./config.ts";
import type { BankResume } from "./resume.ts";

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

export async function startFrame(input: {
  resume: (BankResume & { code: string }) | null;
  params: Record<string, unknown>;
  parentOrigin: string;
  fetcher: typeof fetch;
  newInstanceId: () => string;
  signal?: AbortSignal;
}): Promise<FrameStart> {
  const json = { "Content-Type": "application/json" };

  if (input.resume) {
    const { resume } = input;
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
