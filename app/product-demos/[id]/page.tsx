import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Metadata } from "next";
import { notFound } from "next/navigation";

import "@/styles/demos/live.css";
import "@/styles/demos/product-demos.css";
import "@/styles/demos/product-page.css";

import { DemoFooter } from "@/components/hub/demo-footer";
import { ProductCard } from "@/components/product-demos/product-card";
import { productCard } from "@/lib/product-demos/card";
import { LiveDemo } from "@/components/product-demos/live-demo";
import { TopBar } from "@/components/product-demos/parts";
import { SampleDemo } from "@/components/product-demos/sample-demo";
import { PRODUCT_DEMOS, getProductDemo } from "@/lib/product-demos/demos";

/**
 * One page template for every product demo: a live demo runs a real session
 * on the demo application, a sample shows a fixture decision and sends
 * nothing. The config is in lib/product-demos/demos.ts.
 */

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return PRODUCT_DEMOS.map((demo) => ({ id: demo.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const demo = getProductDemo((await params).id);

  if (!demo) return {};

  return {
    title: `${demo.title}: product demo`,
    description: demo.description,
    alternates: { canonical: `/product-demos/${demo.id}` },
  };
}

export default async function ProductDemoPage({ params }: Props) {
  const demo = getProductDemo((await params).id);

  if (!demo) notFound();

  // Prefer checks that share a product, then demos in the same family.
  const related = PRODUCT_DEMOS.filter((other) => other.id !== demo.id)
    .map((other) => ({
      card: productCard(other),
      score:
        (other.family === demo.family ? 2 : 0) +
        other.tags.filter((tag) => demo.tags.includes(tag)).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return (
    <div className={`pd pd-product g-${demo.glyph}`}>
      <TopBar />
      <main className="pd-main">
        {demo.mode === "live" ? (
          <LiveDemo demo={demo} />
        ) : (
          <SampleDemo demo={demo} />
        )}
        <section
          aria-labelledby="related-title"
          className="pd-section pd-related"
        >
          <div>
            <h2 id="related-title">Related demos</h2>
            <Link href="/#product-demos">
              View all <ArrowRight aria-hidden size={16} />
            </Link>
          </div>
          <ul className="hub-products">
            {related.map(({ card }) => (
              <li key={card.id}>
                <ProductCard demo={card} />
              </li>
            ))}
          </ul>
        </section>
      </main>
      <DemoFooter />
    </div>
  );
}
