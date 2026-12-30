// Run: bun utils/scroll-engine.check.ts
import assert from "node:assert";
import type { ScrollConfig } from "@/types";
import { DEFAULT_CONFIG } from "./constants";

type Fake = {
  scrollHeight: number;
  clientHeight: number;
  scrollWidth: number;
  clientWidth: number;
  overflowY: string;
  overflowX: string;
  parentElement: Fake | null;
};

function el(over: Partial<Fake> = {}): Fake {
  return {
    scrollHeight: 100,
    clientHeight: 100,
    scrollWidth: 100,
    clientWidth: 100,
    overflowY: "visible",
    overflowX: "visible",
    parentElement: null,
    ...over,
  };
}

const html = el({ scrollHeight: 100, clientHeight: 100 });
const body = el({ parentElement: html });

let stack: Fake[] = [];

Object.assign(globalThis, {
  getComputedStyle: (e: Fake) => e,
  window: { innerWidth: 1000, innerHeight: 800, removeEventListener: () => {} },
  document: {
    scrollingElement: html,
    documentElement: html,
    body,
    elementsFromPoint: () => stack,
  },
});

const { isScrollable, pickScrollTarget, ScrollEngine } = await import("./scroll-engine");
const pick = pickScrollTarget as unknown as (h: Fake | null, v: boolean) => Fake;
const canScroll = isScrollable as unknown as (e: Fake, v: boolean) => boolean;

// A non-overflow <article> is not a scroller even though it is tall.
const article = el({ scrollHeight: 8000, clientHeight: 8000, parentElement: body });
assert.equal(canScroll(article, true), false, "tall non-overflow element");

// ...so the hint must fall through to the document.
html.scrollHeight = 9000;
assert.equal(pick(article, true), html, "falls back to document");

// A real overflow container wins over the document.
const reader = el({
  scrollHeight: 8000,
  clientHeight: 800,
  overflowY: "auto",
  parentElement: body,
});
assert.equal(pick(reader, true), reader, "overflow container is the target");

// App shell: document does not scroll, so the element under the viewport wins.
html.scrollHeight = 100;
stack = [el({ parentElement: body }), reader, body, html];
assert.equal(pick(null, true), reader, "viewport-center scroller");

// Nothing scrollable anywhere still yields a usable target.
stack = [];
assert.equal(pick(null, true), html, "always returns an element");

// Axis matters: a vertical scroller is not a horizontal one.
assert.equal(canScroll(reader, false), false, "vertical scroller, horizontal axis");

// Auto-advance trusts onFinished: true only when this run scrolled to the end.
let now = 0;
let next = () => {};
Object.assign(globalThis, {
  HTMLElement: class {},
  requestAnimationFrame: (run: (time: number) => void) => {
    next = () => run(now);
  },
  cancelAnimationFrame: () => {},
  setInterval: (run: () => void) => {
    next = run;
  },
  clearInterval: () => {},
});
Object.defineProperty(globalThis, "performance", { value: { now: () => now } });

function finish(config: Partial<ScrollConfig>, scrollHeight = 5000, scrollTop = 0) {
  const max = scrollHeight - 800;
  Object.assign(html, { scrollHeight, clientHeight: 800, scrollTop, scrollLeft: 0 });
  Object.assign(html, {
    scrollTo: ({ top }: { top: number }) =>
      Object.assign(html, { scrollTop: Math.max(0, Math.min(max, top)) }),
  });
  const engine = new ScrollEngine({
    ...DEFAULT_CONFIG,
    autoPauseOnInteraction: false,
    speed: 100,
    stepInterval: 16,
    ...config,
  });
  let reachedEnd: boolean | undefined;
  engine.setCallbacks({
    onFinished: (value) => {
      reachedEnd = value;
    },
  });
  engine.start();
  for (let i = 0; i < 1000 && reachedEnd === undefined; i++) {
    now += 16;
    next();
  }
  return reachedEnd;
}

for (const mode of ["smooth", "step"] as const) {
  assert.equal(finish({ mode }), true, `${mode}: scrolled to the end`);
  assert.equal(finish({ mode }, 800), false, `${mode}: nothing to scroll`);
  assert.equal(finish({ mode }, 5000, 4200), false, `${mode}: opened at the bottom`);
  assert.equal(finish({ mode, direction: "up" }), false, `${mode}: up, opened at the top`);
  const timer = { mode, timerEnabled: true, timerDurationMs: 100 };
  assert.equal(finish(timer, 90_000), false, `${mode}: timer ran out`);
}

console.log("ok");
