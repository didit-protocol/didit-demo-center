"use client";

import type { productCard } from "@/lib/product-demos/card";
import type { Family } from "@/lib/product-demos/define";

import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import "@/styles/demos/product-filter.css";

import { ProductCard } from "./product-card";

import { FAMILIES } from "@/lib/product-demos/define";

/*
 * The hub's Product demos section (the Main board): a segmented filter by
 * family and the grid of all 18, each card opening its page on the product
 * demo template.
 */

type Filter = Family | "all";

const OPTIONS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  ...FAMILIES,
];

function ProductFilter({
  filter,
  counts,
  onChange,
}: {
  filter: Filter;
  counts: Record<Filter, number>;
  onChange: (value: Filter) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [position, setPosition] = useState<{
    x: number;
    width: number;
    height: number;
  }>();
  const previous = useRef<Filter | undefined>(undefined);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const active =
      buttons.current[OPTIONS.findIndex((option) => option.id === filter)];
    const scroller = viewport.current;

    if (!active || !scroller || !track.current) return;

    function measure() {
      if (!active || !scroller) return;
      setPosition({
        x: active.offsetLeft,
        width: active.offsetWidth,
        height: active.offsetHeight,
      });
      if (scroller.scrollWidth > scroller.clientWidth) {
        const left =
          active.offsetLeft - (scroller.clientWidth - active.offsetWidth) / 2;

        scroller.scrollTo({
          left,
          behavior:
            previous.current !== undefined &&
            previous.current !== filter &&
            !window.matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "smooth"
              : "instant",
        });
      }
    }

    setAnimate(previous.current !== undefined && previous.current !== filter);
    measure();
    previous.current = filter;
    const observer = new ResizeObserver(measure);

    observer.observe(scroller);
    observer.observe(active);

    return () => observer.disconnect();
  }, [filter]);

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    const index = buttons.current.indexOf(event.target as HTMLButtonElement);

    if (
      index < 0 ||
      !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
    )
      return;
    event.preventDefault();
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const forward = (event.key === "ArrowRight") !== rtl;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? OPTIONS.length - 1
          : (index + (forward ? 1 : -1) + OPTIONS.length) % OPTIONS.length;

    buttons.current[next]?.focus({ preventScroll: true });
    onChange(OPTIONS[next].id);
  }

  return (
    <div ref={viewport} className="product-filter-viewport">
      <div
        ref={track}
        aria-label="Filter by family"
        className="product-filter"
        data-animate={animate || undefined}
        role="group"
      >
        {position && (
          <span
            aria-hidden="true"
            className="product-filter-indicator"
            style={{
              width: position.width,
              height: position.height,
              transform: `translateX(${position.x}px)`,
            }}
          />
        )}
        {OPTIONS.map((option, index) => (
          <button
            key={option.id}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            aria-pressed={filter === option.id}
            tabIndex={filter === option.id ? 0 : -1}
            type="button"
            onClick={() => onChange(option.id)}
            onKeyDown={handleKey}
          >
            {option.label}
            <span className="product-filter-count">{counts[option.id]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ProductDemosSection({
  cards,
  counts,
}: {
  cards: ReturnType<typeof productCard>[];
  counts: Record<Filter, number>;
}) {
  const family = useSearchParams().get("family");
  const filter = OPTIONS.find((option) => option.id === family)?.id ?? "all";
  const shown = cards.filter(
    (demo) => filter === "all" || demo.family === filter,
  );

  // Keep the selection when a visitor returns from a demo or shares the URL.
  function setFilter(value: Filter) {
    const url = new URL(window.location.href);

    if (value === "all") url.searchParams.delete("family");
    else url.searchParams.set("family", value);
    url.hash = "product-demos";
    window.history.replaceState(null, "", url);
  }

  return (
    <section
      aria-labelledby="product-demos-title"
      className="hub-section"
      data-testid="product-demos"
      id="product-demos"
    >
      <div className="hub-tools">
        <h2 id="product-demos-title">Product demos</h2>
        <ProductFilter counts={counts} filter={filter} onChange={setFilter} />
      </div>
      <p className="hub-legend">
        Live demos run a verification session. Sample decisions show results
        without sending any data.
      </p>
      <ul className="hub-products">
        {shown.map((demo) => (
          <li key={demo.id}>
            <ProductCard demo={demo} />
          </li>
        ))}
      </ul>
    </section>
  );
}
