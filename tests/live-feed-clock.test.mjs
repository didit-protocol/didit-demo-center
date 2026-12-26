import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import React from "react";
import ts from "typescript";

await import("./helpers/register.mjs");

const live = await import("../lib/didit/live.ts");

const LIVE_FEED_PATH = new URL(
  "../components/didit-live/live-feed.tsx",
  import.meta.url,
);

function createHooksReact() {
  let state = null;

  function render(Component, initialProps) {
    let props = initialProps;
    let tree = null;
    let dirty = false;
    const hooks = [];

    const depsChanged = (prev, next) =>
      !prev ||
      !next ||
      prev.length !== next.length ||
      next.some((item, index) => !Object.is(item, prev[index]));

    const flush = () => {
      for (let pass = 0; pass < 20; pass += 1) {
        dirty = false;
        const pendingEffects = [];

        state = {
          hooks,
          cursor: 0,
          pendingEffects,
          markDirty() {
            dirty = true;
          },
        };

        try {
          tree = Component(props);
        } finally {
          state = null;
        }

        for (const effect of pendingEffects) {
          const slot = hooks[effect.index];

          if (effect.first || depsChanged(slot.deps, effect.deps)) {
            slot.cleanup?.();
            slot.deps = effect.deps;
            const cleanup = effect.fn();

            slot.cleanup = typeof cleanup === "function" ? cleanup : undefined;
          }
        }

        if (!dirty) return tree;
      }

      throw new Error("Too many re-renders");
    };

    flush();

    return {
      tree: () => tree,
      rerender(nextProps) {
        props = nextProps;

        return flush();
      },
      act(fn) {
        fn();

        return flush();
      },
      unmount() {
        for (const slot of hooks) {
          if (slot && slot.kind === "effect") {
            slot.cleanup?.();
            slot.cleanup = undefined;
          }
        }
      },
    };
  }

  const fakeReact = {
    ...React,
    useState(initial) {
      const current = state;
      const index = current.cursor++;

      if (index >= current.hooks.length) {
        const value = typeof initial === "function" ? initial() : initial;

        current.hooks.push({ kind: "state", value });
      }
      const slot = current.hooks[index];
      const setState = (next) => {
        const value = typeof next === "function" ? next(slot.value) : next;

        if (!Object.is(value, slot.value)) {
          slot.value = value;
          current.markDirty();
        }
      };

      return [slot.value, setState];
    },
    useRef(initial) {
      const current = state;
      const index = current.cursor++;

      if (index >= current.hooks.length) {
        current.hooks.push({ kind: "ref", ref: { current: initial } });
      }

      return current.hooks[index].ref;
    },
    useEffect(fn, deps) {
      const current = state;
      const index = current.cursor++;
      const first = index >= current.hooks.length;

      if (first) {
        current.hooks.push({ kind: "effect", deps: undefined, cleanup: undefined });
      }
      current.pendingEffects.push({ index, fn, deps, first });
    },
  };

  return { fakeReact, render };
}

function loadLiveFeedModule(fakeReact) {
  const source = fs.readFileSync(LIVE_FEED_PATH, "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: "live-feed.tsx",
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  });

  const StubIcon = () => null;
  const stubs = {
    react: fakeReact,
    "lucide-react": {
      ArrowRight: StubIcon,
      Minus: StubIcon,
      PanelRightClose: StubIcon,
      SquareTerminal: StubIcon,
    },
    "./icons": {
      DiditRing: StubIcon,
      ToneIcon: StubIcon,
      TONE_CLASS: {
        auth: "t-auth",
        sig: "t-sig",
        ver: "t-ver",
        txn: "t-txn",
        hold: "t-hold",
        stop: "t-stop",
      },
    },
    "@/lib/didit/live": live,
  };

  const mod = { exports: {} };
  const localRequire = (specifier) => {
    if (specifier in stubs) return stubs[specifier];
    throw new Error(`Unexpected import in live-feed.tsx: ${specifier}`);
  };

  new Function("require", "module", "exports", outputText)(
    localRequire,
    mod,
    mod.exports,
  );

  return mod.exports;
}

function createFakeBrowser(t, { phone = false, hidden = false } = {}) {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const originalRaf = globalThis.requestAnimationFrame;

  t.mock.timers.enable({ apis: ["setInterval", "Date"], now: 1_700_000_000_000 });

  const activeIntervals = new Set();
  const docListeners = new Map();
  const mediaListeners = new Set();
  let ticks = 0;
  let scheduled = 0;
  let cleared = 0;
  let isPhone = phone;
  let isHidden = hidden;

  const doc = {
    get visibilityState() {
      return isHidden ? "hidden" : "visible";
    },
    get hidden() {
      return isHidden;
    },
    addEventListener(type, listener) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      docListeners.get(type)?.delete(listener);
    },
    querySelector() {
      return null;
    },
  };

  const win = {
    setInterval(callback, delay) {
      scheduled += 1;
      const handle = globalThis.setInterval(() => {
        ticks += 1;
        callback();
      }, delay);

      activeIntervals.add(handle);

      return handle;
    },
    clearInterval(handle) {
      if (activeIntervals.delete(handle)) cleared += 1;
      globalThis.clearInterval(handle);
    },
    matchMedia() {
      return {
        get matches() {
          return isPhone;
        },
        addEventListener(type, listener) {
          if (type === "change") mediaListeners.add(listener);
        },
        removeEventListener(type, listener) {
          if (type === "change") mediaListeners.delete(listener);
        },
      };
    },
  };

  globalThis.window = win;
  globalThis.document = doc;
  globalThis.requestAnimationFrame = (callback) => {
    callback(0);

    return 0;
  };

  t.after(() => {
    for (const handle of activeIntervals) globalThis.clearInterval(handle);
    activeIntervals.clear();
    t.mock.timers.reset();
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
    globalThis.requestAnimationFrame = originalRaf;
  });

  return {
    get activeCount() {
      return activeIntervals.size;
    },
    get ticks() {
      return ticks;
    },
    get scheduled() {
      return scheduled;
    },
    get cleared() {
      return cleared;
    },
    visibilityListenerCount() {
      return docListeners.get("visibilitychange")?.size ?? 0;
    },
    resetTicks() {
      ticks = 0;
    },
    advance(ms) {
      t.mock.timers.tick(ms);
    },
    setHidden(nextHidden) {
      isHidden = nextHidden;
      for (const listener of [...(docListeners.get("visibilitychange") ?? [])]) {
        listener({ type: "visibilitychange" });
      }
    },
    setPhone(nextPhone) {
      isPhone = nextPhone;
      for (const listener of [...mediaListeners]) {
        listener({ matches: isPhone });
      }
    },
  };
}

function findElements(node, predicate, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) findElements(item, predicate, out);

    return out;
  }
  if (predicate(node)) out.push(node);
  if (node.props && "children" in node.props) {
    findElements(node.props.children, predicate, out);
  }

  return out;
}

function textOf(node) {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "object" && node.props && "children" in node.props) {
    return textOf(node.props.children);
  }

  return "";
}

function sampleEvent(at, id = "ev-1") {
  return {
    id,
    tone: "txn",
    product: "transactions",
    title: "Deposit approved",
    detail: "500.00 EUR",
    at,
  };
}

function baseProps(events) {
  return {
    events,
    person: "visitor@example.com",
    integration: [],
    onConsole() {},
  };
}

test("empty feed schedules zero intervals and runs zero ticks over an hour", (t) => {
  const env = createFakeBrowser(t);
  const { fakeReact, render } = createHooksReact();
  const { LiveFeed } = loadLiveFeedModule(fakeReact);

  const mounted = render(LiveFeed, baseProps([]));

  assert.equal(env.activeCount, 0);
  assert.equal(env.visibilityListenerCount(), 0);

  env.advance(3_600_000);
  assert.equal(env.ticks, 0);

  // Visibility changes while empty do not start an interval.
  mounted.act(() => env.setHidden(true));
  mounted.act(() => env.setHidden(false));
  assert.equal(env.activeCount, 0);
  env.advance(60_000);
  assert.equal(env.ticks, 0);

  mounted.unmount();
});

test("folded feed on phone schedules zero intervals even with events", (t) => {
  const env = createFakeBrowser(t, { phone: true });
  const { fakeReact, render } = createHooksReact();
  const { LiveFeed } = loadLiveFeedModule(fakeReact);

  const event = sampleEvent(Date.now());
  const mounted = render(LiveFeed, baseProps([event]));

  assert.equal(env.scheduled, 0);
  assert.equal(env.activeCount, 0);

  env.advance(3_600_000);
  assert.equal(env.ticks, 0);

  // Opening the pill immediately refreshes the timestamp and starts one interval.
  const openButton = findElements(
    mounted.tree(),
    (el) => el.type === "button" && /Open the feed/.test(el.props?.["aria-label"] ?? ""),
  )[0];

  assert.ok(openButton, "expected pill opener button");
  mounted.act(() => openButton.props.onClick());

  assert.equal(env.activeCount, 1);
  const [timeEl] = findElements(mounted.tree(), (el) => el.type === "time");

  assert.equal(textOf(timeEl), "1 h");

  mounted.unmount();
  assert.equal(env.activeCount, 0);
});

test("folding, emptying, visibility changes and reactivation keep zero inactive ticks, immediate refresh and one active interval", (t) => {
  const env = createFakeBrowser(t);
  const { fakeReact, render } = createHooksReact();
  const { LiveFeed } = loadLiveFeedModule(fakeReact);

  const startedAt = Date.now();
  const event = sampleEvent(startedAt);
  const mounted = render(LiveFeed, baseProps([event]));

  // Active expanded feed with events: exactly one interval.
  assert.equal(env.activeCount, 1);
  assert.equal(
    textOf(findElements(mounted.tree(), (el) => el.type === "time")[0]),
    "now",
  );

  // Adding a second event keeps the single active interval without duplicating it.
  mounted.rerender(baseProps([sampleEvent(Date.now(), "ev-2"), event]));
  assert.equal(env.activeCount, 1);

  // Fold the feed: interval is cleared and zero ticks occur over an hour.
  const foldButton = findElements(
    mounted.tree(),
    (el) => el.type === "button" && el.props?.["aria-label"] === "Fold the feed",
  )[0];

  assert.ok(foldButton, "expected fold button");
  mounted.act(() => foldButton.props.onClick());
  assert.equal(env.activeCount, 0);
  assert.equal(env.visibilityListenerCount(), 0);

  env.resetTicks();
  env.advance(5 * 60_000);
  assert.equal(env.ticks, 0);

  // Reactivate by unfolding: timestamp refreshes immediately to "5 min" and one interval runs.
  const openButton = findElements(
    mounted.tree(),
    (el) => el.type === "button" && /Open the feed/.test(el.props?.["aria-label"] ?? ""),
  )[0];

  mounted.act(() => openButton.props.onClick());
  assert.equal(env.activeCount, 1);
  assert.equal(
    textOf(findElements(mounted.tree(), (el) => el.type === "time")[0]),
    "5 min",
  );

  // Emptying events clears the interval and produces zero ticks over an hour.
  mounted.rerender(baseProps([]));
  assert.equal(env.activeCount, 0);
  env.resetTicks();
  env.advance(10 * 60_000);
  assert.equal(env.ticks, 0);

  // Repopulating events immediately refreshes timestamp to "15 min" with one active interval.
  mounted.rerender(baseProps([event]));
  assert.equal(env.activeCount, 1);
  assert.equal(
    textOf(findElements(mounted.tree(), (el) => el.type === "time")[0]),
    "15 min",
  );

  // Hiding the document suspends the interval; zero ticks while hidden.
  mounted.act(() => env.setHidden(true));
  assert.equal(env.activeCount, 0);
  env.resetTicks();
  env.advance(45 * 60_000);
  assert.equal(env.ticks, 0);

  // Restoring visibility immediately refreshes timestamp to "1 h" and resumes one interval.
  mounted.act(() => env.setHidden(false));
  assert.equal(env.activeCount, 1);
  assert.equal(
    textOf(findElements(mounted.tree(), (el) => el.type === "time")[0]),
    "1 h",
  );

  // Duplicate visible events never stack a second interval.
  mounted.act(() => env.setHidden(false));
  assert.equal(env.activeCount, 1);

  // While active and visible, the interval fires 240 times per hour (every 15s).
  env.resetTicks();
  mounted.act(() => env.advance(3_600_000));
  assert.equal(env.ticks, 240);
  assert.equal(env.activeCount, 1);

  // Unmounting cleans up the interval and visibility listener.
  mounted.unmount();
  assert.equal(env.activeCount, 0);
  assert.equal(env.visibilityListenerCount(), 0);
});

test("reactivating while the document is hidden waits until visibility is restored", (t) => {
  const env = createFakeBrowser(t, { hidden: true });
  const { fakeReact, render } = createHooksReact();
  const { LiveFeed } = loadLiveFeedModule(fakeReact);

  const event = sampleEvent(Date.now());
  const mounted = render(LiveFeed, baseProps([event]));

  assert.equal(env.activeCount, 0);
  env.advance(2 * 60_000);
  assert.equal(env.ticks, 0);

  mounted.act(() => env.setHidden(false));
  assert.equal(env.activeCount, 1);
  assert.equal(
    textOf(findElements(mounted.tree(), (el) => el.type === "time")[0]),
    "2 min",
  );

  // Folding while hidden and then restoring visibility keeps zero intervals.
  mounted.act(() => env.setHidden(true));
  assert.equal(env.activeCount, 0);
  const foldButton = findElements(
    mounted.tree(),
    (el) => el.type === "button" && el.props?.["aria-label"] === "Fold the feed",
  )[0];

  mounted.act(() => foldButton.props.onClick());
  mounted.act(() => env.setHidden(false));
  assert.equal(env.activeCount, 0);
  env.resetTicks();
  env.advance(60_000);
  assert.equal(env.ticks, 0);

  mounted.unmount();
  assert.equal(env.activeCount, 0);
});

test("shrinking to phone folds and stops the clock; widening back refreshes immediately", (t) => {
  const env = createFakeBrowser(t);
  const { fakeReact, render } = createHooksReact();
  const { LiveFeed } = loadLiveFeedModule(fakeReact);

  const event = sampleEvent(Date.now());
  const mounted = render(LiveFeed, baseProps([event]));

  assert.equal(env.activeCount, 1);

  mounted.act(() => env.setPhone(true));
  assert.equal(env.activeCount, 0);
  env.resetTicks();
  env.advance(3 * 60_000);
  assert.equal(env.ticks, 0);

  mounted.act(() => env.setPhone(false));
  assert.equal(env.activeCount, 1);
  assert.equal(
    textOf(findElements(mounted.tree(), (el) => el.type === "time")[0]),
    "3 min",
  );

  mounted.unmount();
  assert.equal(env.activeCount, 0);
});
