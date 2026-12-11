"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import {
  frameAddress,
  parseFrameMessage,
  popupStateMessage,
  resumeAddress,
  spendsResumeCode,
} from "@/lib/bank/config";

/*
 * The embedded Bank Link frame in a centered dialog, like Stripe Financial
 * Connections: a brand-neutral skeleton while the link is created and while
 * the frame loads, the hosted page in an iframe, and a clear error with a
 * retry. Messages are accepted only from the exact origin the frame was built
 * for and only from its own window.
 */

export interface BankLinkParams {
  access: "ongoing" | "one_time";
  country: string;
  end_user_email?: string;
  language?: string;
}

/** How long the hosted page may take to say it is ready. */
const READY_TIMEOUT_MS = 20_000;

/**
 * The record of a blocked-popup bank hop. It is written when the page leaves
 * (origin and instance), completed with the code when the visitor comes back,
 * and kept until the frame accepts the code or the visitor gives up, so a
 * refresh in between cannot lose a still-valid return.
 */
export interface BankResume {
  origin: string;
  instanceId: string;
  code: string | null;
  /** The link this hop belongs to, so closing the resumed modal releases only it. */
  linkId: string | null;
}

const RESUME_RECORD = "didit-bank-demo-resume";

export function saveResumeRecord(record: BankResume) {
  try {
    window.sessionStorage.setItem(RESUME_RECORD, JSON.stringify(record));
  } catch {
    // Without storage the return falls back to reading the pending link.
  }
}

export function readResumeRecord(): BankResume | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(RESUME_RECORD) ?? "null");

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

export function clearResumeRecord() {
  try {
    window.sessionStorage.removeItem(RESUME_RECORD);
  } catch {
    // Nothing to clear.
  }
}

export interface BankLinkResult {
  linkId: string | null;
  connectionIds: string[];
}

type Phase =
  | { kind: "creating" }
  | { kind: "loading"; src: string; origin: string }
  | { kind: "error"; message: string; cancelled?: boolean };

export function BankLinkIframeModal({
  params,
  resume,
  onCreated,
  onDiscard,
  onSuccess,
  onClose,
}: {
  params: BankLinkParams;
  /** Set when the visitor comes back from a full-page bank hop: no new link. */
  resume?: (BankResume & { code: string }) | null;
  /** The link exists: the page keeps its id in case the bank hop leaves the page. */
  onCreated: (linkId: string) => void;
  /** A link this modal opened and replaced with a new one (Try again). */
  onDiscard: (linkId: string) => void;
  onSuccess: (result: BankLinkResult) => void;
  /** The link this modal opened (null when it never got one). */
  onClose: (linkId: string | null) => void;
}) {
  const [phase, setPhase] = React.useState<Phase>({ kind: "creating" });
  const [loaded, setLoaded] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  // A resume code is single use: once it is refused for good, Try again starts a fresh link.
  const [resumeLive, setResumeLive] = React.useState(Boolean(resume));
  const frame = React.useRef<HTMLIFrameElement>(null);
  const instanceId = React.useRef<string>("");
  const popup = React.useRef<{ window: Window; requestId: string; timer: number } | null>(null);
  const done = React.useRef(false);
  // The link this very modal opened, so closing it can never touch another one.
  const createdLink = React.useRef<string | null>(resume?.linkId ?? null);
  const dialog = React.useRef<HTMLDivElement>(null);
  const latest = React.useRef({ onSuccess, onClose, onCreated, onDiscard });

  latest.current = { onSuccess, onClose, onCreated, onDiscard };

  // Create the link (and the frame id) once per attempt.
  React.useEffect(() => {
    const controller = new AbortController();

    done.current = false;
    setLoaded(false);
    setPhase({ kind: "creating" });
    void (async () => {
      try {
        if (resume && resumeLive) {
          const answer = await fetch("/api/bank/frames", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ resume_code: resume.code }),
            signal: controller.signal,
          });
          const frameData = await answer.json().catch(() => null);

          if (answer.status === 410 || answer.status === 400) {
            // Definitely gone: forget the code; the next attempt is a new link.
            clearResumeRecord();
            setResumeLive(false);
          }
          if (!answer.ok || !frameData?.frame_id) {
            // A 503 keeps the code: Try again asks the lookup again.
            throw new Error(
              (frameData && typeof frameData.error === "string" && frameData.error) ||
                "This bank step can no longer be resumed. Start again.",
            );
          }
          instanceId.current = resume.instanceId;
          setPhase({
            kind: "loading",
            origin: resume.origin,
            src: frameAddress({
              origin: resume.origin,
              frameId: frameData.frame_id,
              resumeCode: resume.code,
              parentOrigin: window.location.origin,
              instanceId: resume.instanceId,
            }),
          });

          return;
        }

        // Try again replaces this modal's own earlier link, and only that one.
        if (createdLink.current && !(resume && resumeLive)) {
          latest.current.onDiscard(createdLink.current);
          createdLink.current = null;
        }

        const response = await fetch("/api/bank/links", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => null);

        if (!response.ok || !data) {
          throw new Error(
            (data && typeof data.error === "string" && data.error) ||
              "The bank link could not be created.",
          );
        }
        if (data.parent_origin !== window.location.origin) {
          throw new Error(
            "Bank Link can only be embedded on demos.didit.me. Open this page there.",
          );
        }
        instanceId.current = crypto.randomUUID();
        createdLink.current = String(data.link_id);
        latest.current.onCreated(String(data.link_id));
        setPhase({
          kind: "loading",
          origin: data.origin,
          src: frameAddress({
            origin: data.origin,
            frameId: data.frame_id,
            token: data.client_token,
            parentOrigin: data.parent_origin,
            instanceId: instanceId.current,
          }),
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        setPhase({
          kind: "error",
          message:
            error instanceof Error
              ? error.message
              : "The bank link could not be created.",
        });
      }
    })();

    return () => controller.abort();
    // The params are fixed for the life of one modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const closePopup = React.useCallback(() => {
    if (!popup.current) return;
    window.clearInterval(popup.current.timer);
    popup.current.window.close();
    popup.current = null;
  }, []);

  // Messages from the frame.
  React.useEffect(() => {
    if (phase.kind !== "loading") return;

    const origin = phase.origin;
    const listener = (event: MessageEvent) => {
      if (event.origin !== origin) return;
      if (event.source !== frame.current?.contentWindow) return;

      const message = parseFrameMessage(event.data);

      if (!message || done.current) return;
      // Any valid message from the frame means the hosted page is running and
      // has accepted the resume code, which is spent now.
      setLoaded(true);
      // Only an event that proves the code was redeemed spends the record; the
      // frame merely being ready does not.
      if (spendsResumeCode(message.kind)) clearResumeRecord();

      const tell = (requestId: string, state: "opened" | "blocked" | "closed") =>
        frame.current?.contentWindow?.postMessage(
          popupStateMessage(requestId, state),
          origin,
        );

      if (message.kind === "success") {
        done.current = true;
        latest.current.onSuccess({
          linkId: message.linkId,
          connectionIds: message.connectionIds,
        });
      } else if (message.kind === "exit") {
        if (message.reason === "closed") {
          done.current = true;
          clearResumeRecord();
          latest.current.onClose(createdLink.current);
        } else {
          // A definitive end: Try again must be a new link, not the spent code.
          setResumeLive(false);
          clearResumeRecord();
          setPhase({
            kind: "error",
            cancelled: message.reason === "cancelled",
            message:
              message.reason === "cancelled"
                ? "You cancelled before connecting a bank."
                : message.reason === "expired"
                  ? "This link expired. Start again."
                  : "The bank could not be connected.",
          });
        }
      } else if (message.kind === "close") {
        done.current = true;
        clearResumeRecord();
        latest.current.onClose(createdLink.current);
      } else if (message.kind === "open_bank") {
        // The person chose a bank: open its window now and say what happened.
        closePopup();

        // A fresh window for every request, cut off from this tab while it is
        // still blank: the bank needs no access to the demo page.
        const opened = window.open(
          "about:blank",
          "_blank",
          "popup,width=520,height=760",
        );

        if (opened) opened.opener = null;
        if (!opened || opened.closed) {
          tell(message.requestId, "blocked");

          return;
        }

        const timer = window.setInterval(() => {
          if (popup.current?.window.closed) {
            window.clearInterval(timer);
            tell(message.requestId, "closed");
            popup.current = null;
          }
        }, 500);

        popup.current = { window: opened, requestId: message.requestId, timer };
        tell(message.requestId, "opened");
      } else if (message.kind === "bank_url") {
        // Only the window opened for this very request is sent to the bank.
        if (popup.current?.requestId === message.requestId) {
          popup.current.window.location.href = message.url;
        }
      } else if (message.kind === "redirect") {
        // The window was blocked: the hosted page continues this bank step as
        // a top-level page and returns to /bank, where the pending link is read.
        if (message.resumeCode && instanceId.current) {
          saveResumeRecord({
            origin,
            instanceId: instanceId.current,
            code: null,
            linkId: createdLink.current,
          });
          window.location.assign(
            resumeAddress({
              origin,
              resumeCode: message.resumeCode,
              instanceId: instanceId.current,
              returnTo: `${window.location.origin}/bank`,
            }),
          );
        } else {
          // The frame already redeemed the link, so its hosted address cannot
          // be opened again, and the code is spent: start over.
          setResumeLive(false);
          clearResumeRecord();
          setPhase({
            kind: "error",
            message:
              "Your browser blocked the bank window. Allow pop-ups for this site and try again.",
          });
        }
      }
    };

    window.addEventListener("message", listener);

    return () => window.removeEventListener("message", listener);
  }, [phase]);

  // The bank window never outlives the dialog.
  React.useEffect(() => closePopup, [closePopup]);

  // A frame that never says it is ready gets the retry state, not a blank card.
  React.useEffect(() => {
    if (phase.kind !== "loading" || loaded) return;

    const timer = window.setTimeout(
      () =>
        setPhase({
          kind: "error",
          message: "The bank page did not load. Check your connection and try again.",
        }),
      READY_TIMEOUT_MS,
    );

    return () => window.clearTimeout(timer);
  }, [phase, loaded]);

  // The page behind is inert, so focus stays in the dialog; the page puts it
  // back on its own trigger when the dialog closes.
  React.useEffect(() => {
    const page = document.querySelector(".bk");

    page?.setAttribute("inert", "");
    dialog.current?.focus();

    return () => {
      page?.removeAttribute("inert");
    };
  }, []);

  // (Escape and scroll lock)
  React.useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current.onClose(createdLink.current);
    };
    const overflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);

    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", key);
    };
  }, []);

  /** Wraps keyboard focus: the guards sit before and after everything in the dialog. */
  function focusEdge(edge: "first" | "last") {
    const items = Array.from(
      dialog.current?.querySelectorAll<HTMLElement>(
        "button:not(.bk-guard), a[href], iframe",
      ) ?? [],
    );

    (edge === "first" ? items[0] : items[items.length - 1])?.focus();
  }

  const showSkeleton =
    phase.kind === "creating" || (phase.kind === "loading" && !loaded);

  return createPortal(
    <div
      className="bk-backdrop"
      data-testid="bank-modal"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose(createdLink.current);
      }}
    >
      <div
        aria-label="Connect your bank account"
        aria-modal="true"
        className="bk-modal"
        ref={dialog}
        role="dialog"
        tabIndex={-1}
      >
        <button
          aria-hidden="true"
          className="bk-guard"
          tabIndex={0}
          type="button"
          onFocus={() => focusEdge("last")}
        />
        <button
          aria-label="Close"
          className="bk-modal-x"
          type="button"
          onClick={() => onClose(createdLink.current)}
        >
          <X aria-hidden size={18} />
        </button>

        {phase.kind === "loading" ? (
          <iframe
            ref={frame}
            allow="clipboard-write"
            className="bk-frame"
            data-loaded={loaded}
            referrerPolicy="no-referrer"
            src={phase.src}
            title="Connect your bank account"
          />
        ) : null}

        {showSkeleton ? (
          <div aria-busy="true" aria-label="Loading" className="bk-skel">
            <i className="bk-skel-ring" />
            <i className="bk-skel-line is-w60" />
            <i className="bk-skel-line is-w80" />
            <i className="bk-skel-line is-w40" />
            <i className="bk-skel-btn" />
          </div>
        ) : null}

        {phase.kind === "error" ? (
          <div className="bk-state" role="alert">
            <b>{phase.cancelled ? "Nothing was connected" : "Something went wrong"}</b>
            <p>{phase.message}</p>
            <div className="bk-state-row">
              <button
                className="bk-btn bk-btn-primary"
                type="button"
                onClick={() => setAttempt((count) => count + 1)}
              >
                Try again
              </button>
              <button
                className="bk-btn"
                type="button"
                onClick={() => {
                  clearResumeRecord();
                  onClose(createdLink.current);
                }}
              >
                Close
              </button>
            </div>
          </div>
        ) : null}

        {/* Tab leaving the cross-origin frame lands on a guard and wraps. */}
        <button
          aria-hidden="true"
          className="bk-guard"
          tabIndex={0}
          type="button"
          onFocus={() => focusEdge("first")}
        />
      </div>
    </div>,
    document.body,
  );
}
