/**
 * Accordion on web, in a DOM, swapping one open item for another and back.
 *
 * Set up like Collapsible.web.test.tsx (react-dom renders react-native-web,
 * the web `@rn-primitives/accordion` on Radix, the web `useCollapse` and the
 * web `MotionView`), plus a small stand-in for what the browser does and jsdom
 * does not:
 *
 * - Height transitions. After every step the suite reads each clip's inline
 *   style. A numeric height that changes to another numeric height with a
 *   non-zero duration starts a transition, which dispatches `transitionend` on
 *   the clip when it finishes. A change to or from no height (`auto`) cancels
 *   it, as a browser does (`auto` does not interpolate), with no end event.
 * - ResizeObserver. A content view reports its layout when it starts being
 *   observed, and every observed content view reports again whenever a content
 *   view mounts or unmounts: in a shrink-wrapped accordion the item's width
 *   follows the widest mounted content.
 *
 * Time moves in 4 ms steps, so frames, timers, layout events and transition
 * ends interleave as they would on a page.
 *
 * Regression: swapping back to the first item left the second open (its
 * trigger collapsed, its content at full height). The layout event the
 * second item's content got when the first unmounted left a no-op stage
 * update pending at default priority; the click's adjust while rendering was
 * then kept for the request but dropped for the stage (see `useCollapse`).
 */
import React from "react";
import { JSDOM } from "jsdom";

const CONTENT_HEIGHT = 33;
const STEP_MS = 4;

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>");
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
for (const name of ["Element", "HTMLElement", "Node", "ShadowRoot", "CSSStyleSheet"]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

/** Height each content view reports, by its text's test id. */
const contentHeights = new Map<string, number>();

type Observed = { target: Element; callback: (entries: Array<{ target: Element }>) => void };
const observed = new Set<Observed>();

class StandInResizeObserver {
  constructor(private readonly callback: (entries: Array<{ target: Element }>) => void) {}
  observe(target: Element) {
    const entry = { target, callback: this.callback };
    observed.add(entry);
    setTimeout(() => this.callback([{ target }]), 0);
  }
  unobserve(target: Element) {
    for (const entry of observed) if (entry.target === target) observed.delete(entry);
  }
  disconnect() {}
}
(dom.window as unknown as Record<string, unknown>).ResizeObserver = StandInResizeObserver;
Object.defineProperty(dom.window.HTMLElement.prototype, "offsetHeight", {
  configurable: true,
  get(this: HTMLElement) {
    const text = this.querySelector("[data-testid]");
    const id = text?.getAttribute("data-testid");
    return (id && contentHeights.get(id)) ?? CONTENT_HEIGHT;
  },
});

// See Collapsible.web.test.tsx for each of these.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("@rn-primitives/accordion", () => {
  const { dirname, join } = jest.requireActual("path");
  return jest.requireActual(
    join(dirname(require.resolve("@rn-primitives/accordion")), "accordion.web.js"),
  );
});
jest.mock("../../hooks/useCollapse", () => jest.requireActual("../../hooks/useCollapse.ts"));
jest.mock("../../lib/MotionView", () => jest.requireActual("../../lib/MotionView.tsx"));
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: { colors: { foreground: "#111", border: "#ddd", textDim: "#666" } },
    getFocusRingStyle: () => ({}),
  }),
}));

const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { Text } = require("react-native") as typeof import("react-native");
const { Accordion, AccordionContent, AccordionItem, AccordionTrigger } =
  require("../Accordion") as typeof import("../Accordion");

function Example() {
  return (
    <Accordion type="single" collapsible defaultValue="billing">
      <AccordionItem value="billing">
        <AccordionTrigger>
          <Text testID="billing-trigger">How does billing work?</Text>
        </AccordionTrigger>
        <AccordionContent>
          <Text testID="billing">Monthly or yearly, cancel anytime.</Text>
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="cancel">
        <AccordionTrigger>
          <Text testID="cancel-trigger">Can I cancel anytime?</Text>
        </AccordionTrigger>
        <AccordionContent>
          <Text testID="cancel">Yes, from settings.</Text>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

const text = (id: string) => container.querySelector(`[data-testid="${id}"]`);
const contentOf = (id: string) => (text(id)?.parentElement ?? null) as HTMLElement | null;
const clipOf = (id: string) => (contentOf(id)?.parentElement ?? null) as HTMLElement | null;

/** The stand-in browser's running height transitions, by clip. */
const transitions = new Map<HTMLElement, { endsAt: number }>();
const lastHeight = new Map<HTMLElement, string>();
let now = 0;
let mountedContent = new Set<string>();

function dispatchTransitionEnd(node: Element) {
  const event = new dom.window.Event("transitionend", { bubbles: true });
  (event as Event & { propertyName?: string }).propertyName = "height";
  node.dispatchEvent(event);
}

/** Read the DOM after a step: start, retarget or cancel transitions; report resizes. */
function observeBrowser() {
  for (const id of ["billing", "cancel"]) {
    const clip = clipOf(id);
    if (!clip) continue;
    const height = clip.style.height;
    const previous = lastHeight.get(clip);
    lastHeight.set(clip, height);
    if (previous === undefined || previous === height) continue;
    const numeric = (value: string) => value !== "" && value.endsWith("px");
    const duration = parseFloat(clip.style.transitionDuration || "0");
    if (numeric(previous) && numeric(height) && duration > 0) {
      transitions.set(clip, { endsAt: now + duration });
    } else {
      transitions.delete(clip);
    }
  }
  const nowMounted = new Set(["billing", "cancel"].filter((id) => text(id)));
  const changed =
    nowMounted.size !== mountedContent.size || [...nowMounted].some((id) => !mountedContent.has(id));
  mountedContent = nowMounted;
  if (changed) {
    for (const entry of observed) {
      if (entry.target.isConnected) setTimeout(() => entry.callback([{ target: entry.target }]), 0);
    }
  }
}

async function step() {
  await act(async () => {
    now += STEP_MS;
    jest.advanceTimersByTime(STEP_MS);
  });
  for (const [clip, transition] of [...transitions]) {
    if (transition.endsAt <= now) {
      transitions.delete(clip);
      await act(async () => {
        dispatchTransitionEnd(clip);
      });
    }
  }
  observeBrowser();
}

async function run(ms: number) {
  for (let elapsed = 0; elapsed < ms; elapsed += STEP_MS) await step();
}

async function press(triggerTextId: string) {
  // The kit's web trigger is a react-native-web Pressable: `click` is onPress.
  const trigger = text(triggerTextId)!.closest("[role=\"button\"]") as HTMLElement;
  await act(async () => {
    trigger.click();
  });
  observeBrowser();
}

/** Report a content view's layout now, as a resize would. */
function reportLayout(id: string) {
  const content = contentOf(id);
  for (const entry of observed) {
    if (entry.target === content) setTimeout(() => entry.callback([{ target: content! }]), 0);
  }
}

/** Visible: mounted and its clip is not closed to 0. */
function isShowing(id: string) {
  const clip = clipOf(id);
  return !!clip && clip.style.height !== "0px";
}

describe("Accordion (web) swap", () => {
  afterAll(() => {
    dom.window.close();
  });

  beforeEach(async () => {
    jest.useFakeTimers();
    now = 0;
    transitions.clear();
    lastHeight.clear();
    observed.clear();
    contentHeights.clear();
    mountedContent = new Set();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<Example />);
    });
    observeBrowser();
    await run(100);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    jest.useRealTimers();
  });

  it("closes the other item on every swap, there and back", async () => {
    expect(isShowing("billing")).toBe(true);
    expect(text("cancel")).toBeNull();

    await press("cancel-trigger");
    await run(700);
    expect(text("billing")).toBeNull();
    expect(isShowing("cancel")).toBe(true);
    expect(clipOf("cancel")!.style.height).toBe("");

    await press("billing-trigger");
    await run(700);
    expect(isShowing("billing")).toBe(true);
    expect(clipOf("billing")!.style.height).toBe("");
    expect(text("cancel")).toBeNull();

    await press("cancel-trigger");
    await run(700);
    expect(text("billing")).toBeNull();
    expect(isShowing("cancel")).toBe(true);
  });

  it.each([
    ["the same height", CONTENT_HEIGHT],
    ["a different height", CONTENT_HEIGHT + 25],
  ])("closes an item whose content reports %s while waiting and while closing", async (_label, height) => {
    await press("cancel-trigger");
    await run(700);
    expect(isShowing("cancel")).toBe(true);

    await press("billing-trigger");
    // `waiting`: the measured height, a layout event arrives.
    expect(clipOf("cancel")!.style.height).toBe(`${CONTENT_HEIGHT}px`);
    contentHeights.set("cancel", height);
    reportLayout("cancel");
    await step();
    await step();
    expect(text("cancel")).not.toBeNull();

    // Past the two frames, `closing`: another layout event mid-close.
    await run(40);
    expect(clipOf("cancel")!.style.height).toBe("0px");
    reportLayout("cancel");
    await run(8);
    expect(clipOf("cancel")!.style.height).toBe("0px");

    await run(700);
    expect(text("cancel")).toBeNull();
    expect(isShowing("billing")).toBe(true);
    expect(clipOf("billing")!.style.height).toBe("");
  });

  it("closes the second item by its own trigger after it got a layout event at rest", async () => {
    // Billing unmounting narrows the shrink-wrapped item, so the open cancel
    // content reports its layout while at rest.
    await press("cancel-trigger");
    await run(700);
    expect(text("billing")).toBeNull();
    expect(isShowing("cancel")).toBe(true);

    await press("cancel-trigger");
    expect(clipOf("cancel")!.style.height).toBe(`${CONTENT_HEIGHT}px`); // waiting, not back to rest
    await run(700);
    expect(text("cancel")).toBeNull();
  });

  it("closes the first item after it got a layout event at rest", async () => {
    // Any item that reports its layout while open and at rest (a resize, a
    // font arriving) used to be exposed, not only the second.
    reportLayout("billing");
    await step();

    await press("cancel-trigger");
    expect(clipOf("billing")!.style.height).toBe(`${CONTENT_HEIGHT}px`); // waiting
    await run(700);
    expect(text("billing")).toBeNull();
    expect(isShowing("cancel")).toBe(true);
  });
});
