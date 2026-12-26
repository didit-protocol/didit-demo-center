"use client";

import type { StepId } from "@/lib/didit/config";
import type { LiveEvent } from "@/lib/didit/live";

import * as React from "react";

import { type CalloutSpec, Callouts } from "./callouts";
import { type ConsoleTab, ConsoleView } from "./console-view";
import { DemoBar, type DemoBarProps } from "./demo-bar";
import { IndustryGuide } from "./industry-guide";
import { LiveFeed, type ProductTile } from "./live-feed";

import "@/styles/demos/industry.css";

import { useDidit } from "@/lib/didit/provider";

/** The branded app and the guide share the viewport. The guide folds on smaller screens. */
export function DemoShell({
  demo,
  app,
  step,
  done,
  onStep,
  onRestart,
  person,
  events,
  tiles,
  integration,
  callouts,
  consoleTabs,
  consoleOpen,
  consoleTab,
  onConsole,
  quiet,
  children,
}: {
  demo: DemoBarProps["demo"];
  /** `data-app` of the customer app's stylesheet. */
  app: string;
  step: StepId;
  done: ReadonlySet<StepId>;
  onStep(step: StepId): void;
  onRestart(): void;
  person: string | null;
  events: LiveEvent[];
  tiles?: ProductTile[];
  integration: string[];
  callouts: CalloutSpec[];
  consoleTabs: ConsoleTab[];
  consoleOpen: boolean;
  consoleTab: string;
  onConsole(open: boolean, tab?: string): void;
  /** The app has a dialog open: the feed folds on a phone. */
  quiet?: boolean;
  children: React.ReactNode;
}) {
  const appRef = React.useRef<HTMLDivElement>(null);
  const { auth } = useDidit();
  // After a reload the demo may not know the visitor yet; Authentication does.
  const visitor =
    person ?? (auth?.status === "signed-in" ? (auth.email ?? null) : null);

  return (
    <div className="dx" data-testid="demo-shell">
      <DemoBar
        demo={demo}
        done={done}
        step={step}
        onConsole={() => onConsole(true)}
        onRestart={onRestart}
        onStep={onStep}
      />
      <div className="dx-workspace">
        <div ref={appRef} className="dx-app" data-app={app}>
          {children}
        </div>
        <LiveFeed
          appRef={appRef}
          events={events}
          guide={<IndustryGuide app={app} step={step} />}
          highlights={(onLocate) => (
            <Callouts
              callouts={callouts}
              container={appRef}
              onLocate={onLocate}
            />
          )}
          integration={integration}
          person={visitor}
          quiet={quiet}
          tiles={tiles}
          onConsole={() => onConsole(true)}
        />
      </div>
      <ConsoleView
        app={{ name: demo.brand.name, initial: demo.brand.initial }}
        open={consoleOpen}
        tab={consoleTab}
        tabs={consoleTabs}
        onClose={() => onConsole(false)}
        onTab={(tab) => onConsole(true, tab)}
      />
    </div>
  );
}
