/**
 * The record of a blocked-popup bank hop, kept in session storage so a refresh
 * between the frame being ready and the code being redeemed retries the same
 * code. Storage is a parameter so `npm test` can drive it. No `@/` imports.
 */

import { spendsResumeCode, type FrameEvent } from "./config.ts";

export interface BankResume {
  origin: string;
  instanceId: string;
  code: string | null;
  /** The link this hop belongs to, so closing the resumed modal releases only it. */
  linkId: string | null;
}

export const RESUME_RECORD = "didit-bank-demo-resume";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function saveResumeRecord(record: BankResume, store: Store) {
  try {
    store.setItem(RESUME_RECORD, JSON.stringify(record));
  } catch {
    // Without storage the return falls back to reading the pending link.
  }
}

export function readResumeRecord(store: Store): BankResume | null {
  try {
    const value = JSON.parse(store.getItem(RESUME_RECORD) ?? "null");

    return value && typeof value.origin === "string" && typeof value.instanceId === "string"
      ? {
          origin: value.origin,
          instanceId: value.instanceId,
          code: typeof value.code === "string" ? value.code : null,
          linkId: typeof value.linkId === "string" ? value.linkId : null,
        }
      : null;
  } catch {
    return null;
  }
}

export function clearResumeRecord(store: Store) {
  try {
    store.removeItem(RESUME_RECORD);
  } catch {
    // Nothing to clear.
  }
}

/** What a frame message does to the record: only proof of redemption spends it. */
export function onFrameEvent(kind: FrameEvent["kind"], store: Store) {
  if (spendsResumeCode(kind)) clearResumeRecord(store);
}
