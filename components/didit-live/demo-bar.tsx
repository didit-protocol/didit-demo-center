"use client";

import type { DemoBrand, StepId } from "@/lib/didit/config";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Ellipsis,
  PanelsTopLeft,
  RotateCcw,
} from "lucide-react";

import { STEPS } from "@/lib/didit/config";
import { DEMOS } from "@/lib/didit/demos";

export interface DemoBarProps {
  demo: { id: string; industry: string; brand: DemoBrand };
  step: StepId;
  done: ReadonlySet<StepId>;
  onStep(step: StepId): void;
  onConsole(): void;
  onRestart(): void;
}

export function DemoBar({
  demo,
  step,
  done,
  onStep,
  onConsole,
  onRestart,
}: DemoBarProps) {
  const [menu, setMenu] = React.useState<"apps" | "steps" | null>(null);
  const appsRef = React.useRef<HTMLDivElement>(null);
  const stepsRef = React.useRef<HTMLDivElement>(null);
  const index = STEPS.findIndex((item) => item.id === step);

  React.useEffect(() => {
    if (!menu) return;
    const root = menu === "apps" ? appsRef.current : stepsRef.current;
    const outside = (event: Event) => {
      if (!root?.contains(event.target as Node)) setMenu(null);
    };
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(null);
      root?.querySelector("button")?.focus();
    };

    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", close);

    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  function stepButtons(compact = false) {
    return STEPS.map((item, i) => {
      const current = item.id === step;
      const complete = !current && done.has(item.id);

      return (
        <button
          key={item.id}
          aria-current={current ? "step" : undefined}
          className={`dx-step${complete ? " is-done" : ""}`}
          role={compact ? "menuitem" : undefined}
          type="button"
          onClick={() => {
            if (compact) {
              setMenu(null);
              stepsRef.current?.querySelector("button")?.focus();
            }
            onStep(item.id);
          }}
        >
          <span className="n">
            {complete ? (
              <Check aria-hidden size={13} strokeWidth={2.5} />
            ) : (
              i + 1
            )}
          </span>
          {item.label}
        </button>
      );
    });
  }

  return (
    <header aria-label="Demo Center" className="dx-bar">
      <Link aria-label="Didit Demo Center" className="dx-home" href="/">
        <img
          alt="Didit"
          className="dx-logo"
          src="/logos/primary-horizontal-light.svg"
        />
        <span aria-hidden className="dx-sep" />
        <span>Demo Center</span>
      </Link>
      <div ref={appsRef} className="dx-switch">
        <button
          aria-expanded={menu === "apps"}
          aria-label={`Switch industry demo, current demo: ${demo.brand.name}`}
          className="dx-switch-button"
          type="button"
          onClick={() => setMenu(menu === "apps" ? null : "apps")}
        >
          <span>{demo.industry}</span>
          <ChevronDown aria-hidden size={15} />
          <Ellipsis aria-hidden size={20} />
        </button>
        {menu === "apps" && (
          <nav aria-label="Industry demos" className="dx-menu">
            <Link href="/#demos" onClick={() => setMenu(null)}>
              <ArrowLeft aria-hidden size={16} /> All industry demos
            </Link>
            {DEMOS.map((item) => (
              <Link
                key={item.id}
                aria-current={item.id === demo.id ? "page" : undefined}
                href={item.route}
                onClick={() => setMenu(null)}
              >
                <span className="dx-bm" style={{ background: item.brand.mark }}>
                  {item.brand.initial}
                </span>
                {item.brand.name}
                <em>{item.industry}</em>
              </Link>
            ))}
            <button
              className="dx-reset-menu"
              type="button"
              onClick={() => {
                setMenu(null);
                onRestart();
              }}
            >
              <RotateCcw aria-hidden size={16} /> Restart the demo
            </button>
          </nav>
        )}
      </div>
      <nav aria-label="Demo steps" className="dx-steps">
        <div className="dx-track">{stepButtons()}</div>
      </nav>
      <div ref={stepsRef} className="dx-steps-phone">
        <button
          aria-expanded={menu === "steps"}
          aria-haspopup="menu"
          aria-label={`Step ${index + 1} of ${STEPS.length}: ${STEPS[index].label}. Show the steps`}
          className="dx-current"
          type="button"
          onClick={() => setMenu(menu === "steps" ? null : "steps")}
        >
          <span className="n">{index + 1}</span> {STEPS[index].label}
          <ChevronDown aria-hidden size={14} />
        </button>
        {menu === "steps" && (
          <div aria-label="Demo steps" className="dx-menu" role="menu">
            {stepButtons(true)}
          </div>
        )}
      </div>
      <div className="dx-r">
        <span className="dx-sandbox">Sandbox</span>
        <button
          aria-label="Restart the demo"
          className="dx-refresh"
          title="Restart the demo"
          type="button"
          onClick={onRestart}
        >
          <RotateCcw aria-hidden size={17} />
        </button>
        <button className="dx-console" type="button" onClick={onConsole}>
          <PanelsTopLeft aria-hidden size={16} /> Console view
        </button>
      </div>
    </header>
  );
}
