import type { productCard } from "@/lib/product-demos/card";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Glyph } from "./parts";

import {
  AVAILABILITY_LABEL,
  productDemoRoute,
} from "@/lib/product-demos/define";

export function ProductCard({
  demo,
}: {
  demo: ReturnType<typeof productCard>;
}) {
  return (
    <Link
      className="hub-product"
      href={productDemoRoute(demo)}
      prefetch={false}
    >
      <div className="hub-product-line">
        <Glyph demo={demo} size={23} />
        <h3>{demo.title}</h3>
        <ArrowRight aria-hidden size={17} />
      </div>
      <p>{demo.blurb}</p>
      <div className="hub-meta">
        <span className={`hub-mode is-${demo.status}`}>
          {AVAILABILITY_LABEL[demo.status].card}
        </span>
        {demo.duration && <span>{demo.duration}</span>}
      </div>
    </Link>
  );
}
