import type { ProductDemo } from "./define";

import { availability } from "./define";

/** Only these fields cross the hub filter's server/client boundary. */
export function productCard(demo: ProductDemo) {
  const { id, family, title, blurb, icon, glyph } = demo;

  return {
    id,
    family,
    title,
    blurb,
    icon,
    glyph,
    status: availability(demo),
    duration: demo.mode === "live" && demo.workflow ? demo.time.short : null,
  };
}
