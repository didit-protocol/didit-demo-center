"use client";

import * as React from "react";
import { X } from "lucide-react";

import { frameAddress, parseFrameMessage } from "@/lib/bank/config";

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
  end_user_reference?: string;
  language?: string;
}

export interface BankLinkResult {
  linkId: string | null;
  connectionId: string | null;
}

type Phase =
  | { kind: "creating" }
  | { kind: "loading"; src: string; origin: string }
  | { kind: "error"; message: string; cancelled?: boolean }
  | { kind: "blocked"; href: string };

export function BankLinkIframeModal({
  params,
  onSuccess,
  onClose,
}: {
  params: BankLinkParams;
  onSuccess: (result: BankLinkResult) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = React.useState<Phase>({ kind: "creating" });
  const [loaded, setLoaded] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const frame = React.useRef<HTMLIFrameElement>(null);
  const hostedUrl = React.useRef<string>("");
  const done = React.useRef(false);
  const latest = React.useRef({ onSuccess, onClose });

  latest.current = { onSuccess, onClose };

  // Create the link (and the frame id) once per attempt.
  React.useEffect(() => {
    const controller = new AbortController();

    done.current = false;
    setLoaded(false);
    setPhase({ kind: "creating" });
    void (async () => {
      try {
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
        hostedUrl.current = data.hosted_url ?? "";
        setPhase({
          kind: "loading",
          origin: data.origin,
          src: frameAddress({
            origin: data.origin,
            frameId: data.frame_id,
            token: data.client_token,
            parentOrigin: data.parent_origin,
            instanceId: crypto.randomUUID(),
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

  // Messages from the frame.
  React.useEffect(() => {
    if (phase.kind !== "loading") return;

    const origin = phase.origin;
    const listener = (event: MessageEvent) => {
      if (event.origin !== origin) return;
      if (event.source !== frame.current?.contentWindow) return;

      const message = parseFrameMessage(event.data);

      if (!message || done.current) return;
      if (message.kind === "success") {
        done.current = true;
        latest.current.onSuccess({
          linkId: message.linkId,
          connectionId: message.connectionId,
        });
      } else if (message.kind === "exit") {
        if (message.reason === "closed") {
          done.current = true;
          latest.current.onClose();
        } else {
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
        latest.current.onClose();
      } else if (message.kind === "redirect" && hostedUrl.current) {
        // The browser blocked the bank window: the hosted page continues in
        // this tab's place and returns to /bank.
        setPhase({ kind: "blocked", href: hostedUrl.current });
      }
    };

    window.addEventListener("message", listener);

    return () => window.removeEventListener("message", listener);
  }, [phase]);

  // Escape closes; the page behind does not scroll.
  React.useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current.onClose();
    };
    const overflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);

    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", key);
    };
  }, []);

  const showSkeleton =
    phase.kind === "creating" || (phase.kind === "loading" && !loaded);

  return (
    <div
      className="bk-backdrop"
      data-testid="bank-modal"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        aria-label="Connect your bank account"
        aria-modal="true"
        className="bk-modal"
        role="dialog"
      >
        <button
          aria-label="Close"
          className="bk-modal-x"
          type="button"
          onClick={onClose}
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
            onLoad={() => setLoaded(true)}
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
              <button className="bk-btn" type="button" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        ) : null}

        {phase.kind === "blocked" ? (
          <div className="bk-state">
            <b>Continue on this page</b>
            <p>Your browser blocked the bank window.</p>
            <a className="bk-btn bk-btn-primary" href={phase.href}>
              Continue to your bank
            </a>
          </div>
        ) : null}
      </div>
    </div>
  );
}
