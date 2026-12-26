"use client";

import type { Tone } from "@/lib/didit/live";
import type * as React from "react";

import { LocateFixed } from "lucide-react";

import { TONE_CLASS, ToneIcon } from "./icons";

import { TONE_LABEL } from "@/lib/didit/live";

export interface CalloutSpec {
  id: string;
  /** The element Didit acted on: `[data-callout="<anchor>"]` inside the app. */
  anchor: string;
  tone: Tone;
  title: string;
}

/** Keep the explanation beside the app so it never sits on top of a form.
 * Pointing to the explanation locates the corresponding action in the app. */
export function Callouts({
  container,
  callouts,
  onLocate,
}: {
  container: React.RefObject<HTMLElement | null>;
  callouts: CalloutSpec[];
  onLocate?: () => void;
}) {
  if (!callouts.length) return null;

  function locate(anchor: string) {
    const target = container.current?.querySelector<HTMLElement>(
      `[data-callout="${anchor}"]`,
    );

    if (!target) return;
    onLocate?.();
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    target.animate(
      [
        { outline: "3px solid transparent", outlineOffset: "4px" },
        { outline: "3px solid #2567ff", outlineOffset: "4px", offset: 0.15 },
        { outline: "3px solid #2567ff", outlineOffset: "4px", offset: 0.7 },
        { outline: "3px solid transparent", outlineOffset: "4px" },
      ],
      {
        duration: 1400,
        easing: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "steps(2)"
          : "linear",
      },
    );
  }

  return (
    <div className="dx-notes">
      {callouts.map((spec) => (
        <button
          key={spec.id}
          className={`dx-note ${TONE_CLASS[spec.tone]}`}
          data-testid={`callout-${spec.id}`}
          title="Show in the demo"
          type="button"
          onClick={() => locate(spec.anchor)}
        >
          <ToneIcon tone={spec.tone} />
          <span>
            <small>{TONE_LABEL[spec.tone]}</small>
            {spec.title}
          </span>
          <LocateFixed aria-hidden size={16} />
        </button>
      ))}
    </div>
  );
}
