"use client";

import { useEffect, useRef } from "react";
import "../../styles/demos/identity-art.css";

const media = "/media/kiku/assets/bento";

export function IdentityArt() {
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const scene = stage.current;
    const surface = scene?.closest(".hub-art");

    if (!scene || !surface) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncVideo = () => {
      if (reduced.matches) video.current?.pause();
      else void video.current?.play().catch(() => {});
    };

    syncVideo();
    reduced.addEventListener("change", syncVideo);
    let targetX = 0,
      targetY = 0,
      x = 0,
      y = 0,
      frame = 0,
      last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(64, now - last) : 16;

      last = now;
      const k = 1 - Math.exp(-dt / 600);

      x += (targetX - x) * k;
      y += (targetY - y) * k;
      scene.style.setProperty("--ix", x.toFixed(3));
      scene.style.setProperty("--iy", y.toFixed(3));
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > 0.002) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = 0;
        last = 0;
      }
    };
    const start = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const move = (event: Event) => {
      const pointer = event as PointerEvent;

      if (pointer.pointerType !== "mouse" || !fine.matches || reduced.matches)
        return;
      const rect = surface.getBoundingClientRect();

      targetX = ((pointer.clientX - rect.left) / rect.width) * 2 - 1;
      targetY = ((pointer.clientY - rect.top) / rect.height) * 2 - 1;
      start();
    };
    const leave = () => {
      targetX = 0;
      targetY = 0;
      start();
    };

    surface.addEventListener("pointermove", move, { passive: true });
    surface.addEventListener("pointerleave", leave);

    return () => {
      surface.removeEventListener("pointermove", move);
      surface.removeEventListener("pointerleave", leave);
      reduced.removeEventListener("change", syncVideo);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={stage} aria-hidden="true" className="identity-art-scene">
      <div className="identity-art-card-position">
        <div className="identity-art-card">
          <div className="identity-art-face identity-art-back">
            <img alt="" src={media + "/id-back.webp"} />
          </div>
          <div className="identity-art-face identity-art-front">
            <img alt="" src={media + "/id-front.webp"} />
            <i className="identity-art-holo" />
          </div>
        </div>
      </div>
      <div className="identity-art-phone-position">
        <div className="identity-art-phone">
          <div className="identity-art-screen">
            <div className="identity-art-camera">
              <div className="identity-art-mini">
                <img alt="" src={media + "/id-front.webp"} />
              </div>
              <span className="identity-art-frame" />
              <span className="identity-art-prompt">Front of your ID</span>
            </div>
            <video
              ref={video}
              loop
              muted
              playsInline
              className="identity-art-selfie"
              src={media + "/live/neutral.mp4"}
            />
            <span className="identity-art-address">verify.didit.me</span>
          </div>
          <img
            alt=""
            className="identity-art-bezel"
            src="/media/kiku/f/website-v6-review/landing-next/media/iphone17-white.webp"
          />
        </div>
      </div>
    </div>
  );
}
