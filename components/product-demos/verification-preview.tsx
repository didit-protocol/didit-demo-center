"use client";

import type { ProductDemo, WebsiteScene } from "@/lib/product-demos/define";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Maximize, X } from "lucide-react";

import { WebsiteDots } from "@/components/hub/website-dots";

const labels: Partial<Record<WebsiteScene, string>> = {
  "full-kyc-onboarding": "Identity verification",
  "aml-screening": "AML screening",
  "age-estimation": "Age estimation",
  "age-verification": "Age verification",
  "biometric-2fa": "Biometric verification",
  "phone-verification": "Phone verification",
};

export function VerificationPreview({ demo }: { demo: ProductDemo }) {
  return (
    <PreviewGallery
      slides={demo.preview.map((scene) => {
        const title = labels[scene] ?? demo.title;

        return {
          title,
          artwork: (
            <iframe
              key={scene}
              referrerPolicy="no-referrer"
              src={`/media/kiku/scenes/${scene}.html`}
              title={`${title} interactive preview`}
            />
          ),
        };
      })}
    />
  );
}

export function PreviewGallery({
  slides,
}: {
  slides: { title: string; artwork: React.ReactNode }[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [index, setIndex] = useState(0);
  const count = slides.length;
  const { title, artwork } = slides[index];

  function move(step: number) {
    setIndex((current) => (current + step + count) % count);
  }

  useEffect(() => {
    const modal = dialog.current;

    if (!expanded || !modal) return;
    function navigate(event: KeyboardEvent) {
      if (event.key === "ArrowRight") move(1);
      if (event.key === "ArrowLeft") move(-1);
    }
    modal.addEventListener("keydown", navigate);

    return () => modal.removeEventListener("keydown", navigate);
  }, [expanded, count]);

  const controls = count > 1 && (
    <div className="pd-slides">
      <button
        aria-label="Previous preview"
        type="button"
        onClick={() => move(-1)}
      >
        <ArrowLeft aria-hidden size={19} />
      </button>
      <span aria-live="polite">
        {title}{" "}
        <small>
          {index + 1} / {count}
        </small>
      </span>
      <button aria-label="Next preview" type="button" onClick={() => move(1)}>
        <ArrowRight aria-hidden size={19} />
      </button>
    </div>
  );

  return (
    <section aria-label="Verification preview">
      <div className="pd-stage pd-gallery">
        <WebsiteDots />
        {!expanded && artwork}
        <button
          aria-haspopup="dialog"
          aria-label="Enlarge preview"
          className="pd-expand"
          type="button"
          onClick={() => {
            dialog.current?.setAttribute("closedby", "any");
            dialog.current?.showModal();
            setExpanded(true);
          }}
        >
          <Maximize aria-hidden size={17} />
        </button>
        {controls}
      </div>
      <dialog
        ref={dialog}
        aria-label="Product preview"
        className="pd-gallery pd-lightbox"
        onClose={() => setExpanded(false)}
      >
        <button
          aria-label="Close preview"
          className="pd-expand"
          type="button"
          onClick={() => dialog.current?.close()}
        >
          <X aria-hidden size={21} />
        </button>
        {expanded && artwork}
        {controls}
      </dialog>
    </section>
  );
}
