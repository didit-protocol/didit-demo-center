"use client";

import "@/styles/demos/website-dots.css";

import { useEffect, useRef } from "react";

// The website's Kiku homepage hero. The engine is copied unchanged from
// public/media/kiku/js/cbg-engine.js and observes visibility and reduced motion.
export function WebsiteDots() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    let cancelled = false;
    let engine: { destroy(): void } | undefined;

    if (!canvas) return;
    void import("@/vendor/website-art/cbg-engine.js").then(({ create }) => {
      if (cancelled) return;
      engine = create(canvas, {
        mode: "bright",
        light: "flat",
        front: "didit",
        hover: "dust",
        swell: false,
        speed: 1.35,
        pitch: 14,
        dot: 1.8,
        twinkle: 1.04,
        mxSpeed: 3,
        size: 36,
        sizeMin: 24,
        stay: 2,
        drift: 0.4,
        wake: 0.2,
        spread: 70,
        glass: 0.07,
        target: canvas.parentElement,
      });
    });

    return () => {
      cancelled = true;
      engine?.destroy();
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="website-dots" />;
}
