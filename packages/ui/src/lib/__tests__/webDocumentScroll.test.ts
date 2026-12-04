/**
 * The page lock modal overlays hold under web document scrolling. The React
 * Native preset has no DOM, so the test builds the few pieces the lock and the
 * other lockers on a page read and write, and answers the two questions that
 * matter the way a browser would: can the page scroll, and how wide is the
 * content (did anything shift sideways).
 */
import { getGapWidth } from "react-remove-scroll-bar/dist/es5/utils";

import { WEB_DOCUMENT_SCROLL_LOCKED_ATTRIBUTE, getWebDocumentScrollCss } from "../webDocumentScroll";

// Loaded fresh for every test: the lock counts its holders at module scope,
// and a failed test must not leave a hold behind for the next one.
let lockWebDocumentScroll: typeof import("../webDocumentScroll").lockWebDocumentScroll;
beforeEach(() => {
  jest.isolateModules(() => {
    ({ lockWebDocumentScroll } = require("../webDocumentScroll") as typeof import("../webDocumentScroll"));
  });
});
const LOCKED = WEB_DOCUMENT_SCROLL_LOCKED_ATTRIBUTE;

type Style = Record<string, string>;
type FakeElement = { style: Style; attributes: Map<string, string> };

const WIDTH = 1280;
const g = globalThis as unknown as { document?: unknown; window: Record<string, unknown> };
const saved = { document: g.document, innerWidth: g.window.innerWidth, getComputedStyle: g.window.getComputedStyle };

let html: FakeElement;
let body: FakeElement;
let scrollbar = 0;
let pageScrollY = 0;

const element = (): FakeElement => ({ style: {}, attributes: new Map() });
const px = (value: string | undefined) => parseFloat(value ?? "") || 0;

/** Radix's stylesheet (react-remove-scroll-bar), applied while `data-scroll-locked` is on body. */
let radixGap: ReturnType<typeof getGapWidth> | null = null;

/** The viewport stops scrolling when html, or else body, is `overflow: hidden` (CSS overflow propagation). */
function pageLocked(): boolean {
  if (html.style.overflow === "hidden") return true;
  if (radixGap) return true;
  return body.style.overflow === "hidden";
}

function computed(el: FakeElement) {
  const radix = el === body && radixGap;
  return {
    marginLeft: radix ? "0px" : (el.style.marginLeft ?? "0px"),
    marginTop: radix ? "0px" : (el.style.marginTop ?? "0px"),
    marginRight: radix ? `${radixGap!.gap}px` : (el.style.marginRight ?? "0px"),
    paddingRight: radix ? `${radixGap!.right}px` : (el.style.paddingRight ?? "0px"),
  };
}

/** Width left for the page's content: the window, less a scrollbar the page still shows, less html's and body's right-hand margin and padding. */
function contentWidth(): number {
  const bar = pageLocked() ? 0 : scrollbar;
  const b = computed(body);
  return WIDTH - bar - px(computed(html).paddingRight) - px(b.marginRight) - px(b.paddingRight);
}

function page({ scrollbarWidth = 0 } = {}) {
  scrollbar = scrollbarWidth;
  html = element();
  body = element();
  radixGap = null;
  pageScrollY = 600;
  const documentElement = {
    get clientWidth() {
      return WIDTH - (pageLocked() ? 0 : scrollbar);
    },
    style: html.style,
    setAttribute: (name: string, value: string) => html.attributes.set(name, value),
    removeAttribute: (name: string) => html.attributes.delete(name),
  };
  g.document = { body: { style: body.style }, documentElement };
  g.window.innerWidth = WIDTH;
  g.window.getComputedStyle = (el: { style: Style }) => computed(el.style === html.style ? html : body);
}

/**
 * `@expo/ui`'s BottomSheet lock, as in node_modules/@expo/ui/build/web/BottomSheetDialog.js
 * (`lockBodyScroll` / `unlockBodyScroll`): saves body's inline styles, pins body, restores them.
 */
function sheetLock(): () => void {
  const before = { overflow: body.style.overflow ?? "", position: body.style.position ?? "", top: body.style.top ?? "", width: body.style.width ?? "", scrollY: pageScrollY };
  body.style.overflow = "hidden";
  body.style.position = "fixed";
  body.style.top = `-${pageScrollY}px`;
  body.style.width = "100%";
  return () => {
    body.style.overflow = before.overflow;
    body.style.position = before.position;
    body.style.top = before.top;
    body.style.width = before.width;
  };
}

/** Radix Dialog's lock (react-remove-scroll-bar): measures the gap with its own `getGapWidth`, then applies its stylesheet. */
function radixLock(): () => void {
  radixGap = getGapWidth("margin");
  return () => {
    radixGap = null;
  };
}

afterEach(() => {
  g.document = saved.document;
  g.window.innerWidth = saved.innerWidth;
  g.window.getComputedStyle = saved.getComputedStyle;
});

describe("lockWebDocumentScroll", () => {
  it("stops the page scrolling and lets it scroll again on release", () => {
    page();
    const release = lockWebDocumentScroll();
    expect(pageLocked()).toBe(true);
    release();
    expect(pageLocked()).toBe(false);
  });

  it("makes up for the scrollbar it removes, so nothing shifts sideways", () => {
    page({ scrollbarWidth: 15 });
    const width = contentWidth();
    const release = lockWebDocumentScroll();
    expect(contentWidth()).toBe(width);
    release();
    expect(contentWidth()).toBe(width);
  });

  it("adds nothing where scrollbars take no room (phones, overlay scrollbars)", () => {
    page();
    const release = lockWebDocumentScroll();
    expect(contentWidth()).toBe(WIDTH);
    release();
  });

  it("is counted: nested overlays release in any order", () => {
    page();
    const first = lockWebDocumentScroll();
    const second = lockWebDocumentScroll();
    first();
    expect(pageLocked()).toBe(true);
    // Releasing twice is harmless.
    first();
    expect(pageLocked()).toBe(true);
    second();
    expect(pageLocked()).toBe(false);
  });

  // Review item 3a: a BottomSheet and a Drawer or MediaViewer open together, closed in either order.
  it.each([
    ["the sheet closes first", ["sheet", "kit", "sheet-close", "kit-close"]],
    ["the kit's overlay closes first", ["kit", "sheet", "kit-close", "sheet-close"]],
    ["the sheet opens and closes inside", ["kit", "sheet", "sheet-close", "kit-close"]],
  ])("leaves the page scrollable after a BottomSheet when %s", (_name, steps) => {
    page();
    let releaseSheet = () => {};
    let releaseKit = () => {};
    for (const step of steps) {
      if (step === "sheet") releaseSheet = sheetLock();
      if (step === "kit") releaseKit = lockWebDocumentScroll();
      if (step === "sheet-close") releaseSheet();
      if (step === "kit-close") releaseKit();
      // Whatever is still open keeps the page held.
      if (step === "sheet-close" && steps.indexOf("kit-close") > steps.indexOf(step)) expect(pageLocked()).toBe(true);
      if (step === "kit-close" && steps.indexOf("sheet-close") > steps.indexOf(step)) expect(pageLocked()).toBe(true);
    }
    expect(pageLocked()).toBe(false);
    expect(body.style).toEqual({ overflow: "", position: "", top: "", width: "" });
  });

  // Review item 3b: a Radix Dialog opened over an open Drawer, desktop with classic scrollbars.
  it("lets a Radix Dialog stack on top without shifting the page", () => {
    page({ scrollbarWidth: 15 });
    const width = contentWidth();
    const releaseKit = lockWebDocumentScroll();
    const releaseRadix = radixLock();
    expect(contentWidth()).toBe(width);
    releaseRadix();
    expect(contentWidth()).toBe(width);
    releaseKit();
    expect(contentWidth()).toBe(width);
    expect(pageLocked()).toBe(false);
  });

  // Round 3, item D2: with classic scrollbars, the overlay opened first closing first.
  it.each([
    ["the kit's overlay", ["kit", "radix", "kit-close", "radix-close"]],
    ["the Radix dialog", ["radix", "kit", "radix-close", "kit-close"]],
  ])("widens the page by the scrollbar while %s, opened first, closes first, until the other closes", (_name, steps) => {
    page({ scrollbarWidth: 15 });
    const width = contentWidth();
    let releaseKit = () => {};
    let releaseRadix = () => {};
    const widths: number[] = [];
    for (const step of steps) {
      if (step === "kit") releaseKit = lockWebDocumentScroll();
      if (step === "radix") releaseRadix = radixLock();
      if (step === "kit-close") releaseKit();
      if (step === "radix-close") releaseRadix();
      widths.push(contentWidth());
      expect(pageLocked()).toBe(step !== steps[3]);
    }
    expect(widths).toEqual([width, width, width + 15, width]);
  });

  it("shifts nothing when they close in the reverse order they opened", () => {
    page({ scrollbarWidth: 15 });
    const width = contentWidth();
    const releaseRadix = radixLock();
    const releaseKit = lockWebDocumentScroll();
    expect(contentWidth()).toBe(width);
    releaseKit();
    expect(contentWidth()).toBe(width);
    releaseRadix();
    expect(contentWidth()).toBe(width);
  });

  // Round 3, item D1: under the kit's lock body must not become a scroll
  // container when Radix locks it too, or sticky bars stick to body.
  it("marks <html> while held, under a rule that keeps body visible over Radix's lock", () => {
    page();
    const first = lockWebDocumentScroll();
    const second = lockWebDocumentScroll();
    expect(html.attributes.has(LOCKED)).toBe(true);
    first();
    expect(html.attributes.has(LOCKED)).toBe(true);
    second();
    expect(html.attributes.has(LOCKED)).toBe(false);
    // Specificity (0,1,2) over Radix's `body[data-scroll-locked]` (0,1,1), both !important.
    expect(getWebDocumentScrollCss()).toContain(`html[${LOCKED}] body{overflow:visible !important}`);
  });

  it("does nothing outside the browser", () => {
    g.document = undefined;
    expect(() => lockWebDocumentScroll()()).not.toThrow();
  });
});
