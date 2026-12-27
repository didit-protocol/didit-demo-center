import { useEffect, useRef } from "react";
export const sticksSrc = "/try-age-estimation/logo-sticks.js";
type Ring = { el: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
declare const LogoSticks: {
  make: (element: HTMLElement) => Ring;
  set: (
    ring: Ring,
    x: number,
    y: number,
    width: number,
    progress: number,
    opacity: number,
    time: number,
    options: { still: boolean; green: (q: number) => number },
  ) => void;
};
function smooth(t: number) {
  const u = Math.max(0, Math.min(1, t));

  return u * u * (3 - 2 * u);
}
export function useScanRing(loaded: boolean) {
  const stage = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const completeRef = useRef(false);
  const runningRef = useRef(false);

  useEffect(() => {
    const box = stage.current;

    if (!box || !loaded) return;
    const ring = LogoSticks.make(box);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let animation = 0,
      amount = 0,
      previous = 0;

    function draw(now: number) {
      const dt = Math.min(64, now - previous);

      previous = now;
      const active = runningRef.current;
      const target = progressRef.current;

      amount =
        completeRef.current || reduced.matches
          ? target
          : amount + (target - amount) * (1 - Math.exp(-dt / 65));
      if (Math.abs(target - amount) < 0.001) amount = target;
      const w = box!.clientWidth;
      const still = !active || reduced.matches || completeRef.current;

      LogoSticks.set(
        ring,
        w / 2,
        box!.clientHeight / 2,
        w * 0.75,
        still ? 1 : 0.1 + 0.9 * amount,
        1,
        now / 1000,
        {
          still,
          green: (q) =>
            amount === 0 ? 0 : smooth((amount * 1.065 - q) / 0.065),
        },
      );
      if ((active && !still) || amount !== target)
        animation = requestAnimationFrame(draw);
    }
    function refresh() {
      cancelAnimationFrame(animation);
      draw(performance.now());
    }
    const resize = new ResizeObserver(refresh);

    resize.observe(box);
    box.addEventListener("scanchange", refresh);
    refresh();

    return () => {
      resize.disconnect();
      cancelAnimationFrame(animation);
      ring.el.remove();
      box.removeEventListener("scanchange", refresh);
    };
  }, [loaded]);

  return { stage, progressRef, completeRef, runningRef };
}
