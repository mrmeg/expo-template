/**
 * Accordion and Collapsible content open on the first render, on web: the
 * server markup carries the content at its full height, and hydrating it, and
 * the layout pass that follows, leave the clip as the server rendered it, with
 * no transition.
 *
 * Set up like Collapsible.web.test.tsx: react-dom renders react-native-web
 * and the web primitives, hooks and `MotionView` in a jsdom document the
 * suite installs itself. jsdom has no ResizeObserver, so react-native-web
 * would never call `onLayout`, and a test of the post-mount measurement would
 * pass without measuring anything. The suite installs one that reports every
 * observed node once, and an `offsetHeight` (what react-native-web measures,
 * rounded to whole pixels in a browser) of 33.
 *
 * In every stage the content stays in normal flow: absolutely positioned, it
 * stopped contributing to a shrink-wrapped parent's width, so its text wrapped
 * while it moved and the clip jumped by a line when it came to rest.
 */
import React from "react";
import { JSDOM } from "jsdom";

const MEASURED_HEIGHT = 33;

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>");
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
for (const name of ["Element", "HTMLElement", "Node", "ShadowRoot", "CSSStyleSheet"]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

class ReportOnceResizeObserver {
  constructor(private readonly callback: (entries: Array<{ target: Element }>) => void) {}
  observe(target: Element) {
    setTimeout(() => this.callback([{ target }]), 0);
  }
  unobserve() {}
  disconnect() {}
}
(dom.window as unknown as Record<string, unknown>).ResizeObserver = ReportOnceResizeObserver;
Object.defineProperty(dom.window.HTMLElement.prototype, "offsetHeight", {
  configurable: true,
  get: () => MEASURED_HEIGHT,
});

// See Collapsible.web.test.tsx for each of these.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("@rn-primitives/collapsible", () => {
  const { dirname, join } = jest.requireActual("path");
  return jest.requireActual(
    join(dirname(require.resolve("@rn-primitives/collapsible")), "collapsible.web.js"),
  );
});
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

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { hydrateRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { renderToString } = require("react-dom/server") as typeof import("react-dom/server");
const { Text } = require("react-native") as typeof import("react-native");
const { Collapsible, CollapsibleContent, CollapsibleTrigger } =
  require("../Collapsible") as typeof import("../Collapsible");
const { Accordion, AccordionContent, AccordionItem, AccordionTrigger } =
  require("../Accordion") as typeof import("../Accordion");

type Root = ReturnType<typeof hydrateRoot>;

function DefaultOpenCollapsible() {
  return (
    <Collapsible defaultOpen>
      <CollapsibleTrigger>
        <Text>Toggle</Text>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Text testID="details">Advanced options</Text>
      </CollapsibleContent>
    </Collapsible>
  );
}

function ControlledCollapsible({ open }: { open: boolean }) {
  return (
    <Collapsible open={open} onOpenChange={() => {}}>
      <CollapsibleTrigger>
        <Text>Toggle</Text>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Text testID="details">Advanced options</Text>
      </CollapsibleContent>
    </Collapsible>
  );
}

function DefaultOpenAccordion() {
  return (
    <Accordion type="single" collapsible defaultValue="billing">
      <AccordionItem value="billing">
        <AccordionTrigger>
          <Text>How does billing work?</Text>
        </AccordionTrigger>
        <AccordionContent>
          <Text testID="details">Monthly or yearly, cancel anytime.</Text>
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="cancel">
        <AccordionTrigger>
          <Text>Can I cancel anytime?</Text>
        </AccordionTrigger>
        <AccordionContent>
          <Text testID="closed-details">Yes, from settings.</Text>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

let container: HTMLDivElement;
let root: Root | null;
let recoverableErrors: unknown[];
let consoleError: jest.SpyInstance;

const details = (scope: ParentNode) => scope.querySelector("[data-testid=\"details\"]");
/** The clip: the `MotionView` wrapping the content view that wraps the text. */
const clipOf = (scope: ParentNode) =>
  (details(scope)?.parentElement?.parentElement ?? null) as HTMLElement | null;
const contentOf = (scope: ParentNode) =>
  (details(scope)?.parentElement ?? null) as HTMLElement | null;
/** An element's inline declarations, independent of how the attribute is serialized. */
function styleOf(element: HTMLElement): Record<string, string> {
  const declarations: Record<string, string> = {};
  for (const name of Array.from(element.style)) declarations[name] = element.style.getPropertyValue(name);
  return declarations;
}

/** The clip's resting, unclipped state: no height pinned, content in flow, no transition. */
function expectAtRest(scope: ParentNode) {
  const clip = clipOf(scope)!;
  expect(clip).not.toBeNull();
  expect(clip.getAttribute("aria-hidden")).not.toBe("true");
  expect(clip.style.height).toBe("");
  expect(clip.style.transitionProperty).toBe("height");
  expect(clip.style.transitionDuration).toBe("0ms");
  expectInFlow(scope);
}

/** The content is in normal flow: never absolutely positioned on web. */
function expectInFlow(scope: ParentNode) {
  expect(contentOf(scope)!.style.position).not.toBe("absolute");
}

function dispatchTransitionEnd(node: Element) {
  const event = new dom.window.Event("transitionend", { bubbles: true });
  (event as Event & { propertyName?: string }).propertyName = "height";
  node.dispatchEvent(event);
}

/** Server-render `element`, check the markup, then hydrate it in `container`. */
async function serverRenderAndHydrate(element: React.ReactElement) {
  const html = renderToString(element);
  container.innerHTML = html;

  // The server markup has the content, unclipped.
  expect(details(container)?.textContent).toBeTruthy();
  expectAtRest(container);
  const serverClip = clipOf(container);
  const serverStyle = styleOf(serverClip!);

  await act(async () => {
    root = hydrateRoot(container, element, {
      onRecoverableError: (error) => recoverableErrors.push(error),
    });
  });

  // Hydration kept the server's nodes and styles.
  expect(clipOf(container)).toBe(serverClip);
  expect(styleOf(serverClip!)).toEqual(serverStyle);
  return { serverClip: serverClip!, serverStyle };
}

/** Let the ResizeObserver report and react-native-web's measurement call `onLayout`. */
async function runLayoutPass() {
  await act(async () => {
    jest.advanceTimersByTime(50);
  });
}

describe("collapsible content open on the first render (web, server-rendered)", () => {
  afterAll(() => {
    dom.window.close();
  });

  beforeEach(() => {
    jest.useFakeTimers();
    recoverableErrors = [];
    consoleError = jest.spyOn(console, "error");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = null;
  });

  afterEach(async () => {
    await act(async () => {
      root?.unmount();
    });
    container.remove();
    consoleError.mockRestore();
    jest.useRealTimers();
  });

  function expectNoHydrationErrors() {
    expect(recoverableErrors).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
  }

  it("Collapsible with defaultOpen: whole on the server, unchanged through hydration and layout", async () => {
    const { serverClip, serverStyle } = await serverRenderAndHydrate(<DefaultOpenCollapsible />);

    await runLayoutPass();

    expect(clipOf(container)).toBe(serverClip);
    expect(styleOf(serverClip)).toEqual(serverStyle);
    expectAtRest(container);
    expectNoHydrationErrors();
  });

  it("Collapsible with open: whole on the server, unchanged through hydration and layout", async () => {
    const { serverClip, serverStyle } = await serverRenderAndHydrate(<ControlledCollapsible open />);

    await runLayoutPass();

    expect(styleOf(serverClip)).toEqual(serverStyle);
    expectAtRest(container);
    expectNoHydrationErrors();
  });

  it("Accordion with an item open by default: whole on the server, unchanged through hydration and layout", async () => {
    const { serverClip, serverStyle } = await serverRenderAndHydrate(<DefaultOpenAccordion />);
    // The closed item renders no content.
    expect(container.querySelector("[data-testid=\"closed-details\"]")).toBeNull();

    await runLayoutPass();

    expect(clipOf(container)).toBe(serverClip);
    expect(styleOf(serverClip)).toEqual(serverStyle);
    expectAtRest(container);
    expectNoHydrationErrors();
  });

  it("closes and reopens between 0 and the measured height with the content in flow throughout", async () => {
    await serverRenderAndHydrate(<ControlledCollapsible open />);
    await runLayoutPass();

    // `waiting`: the measured height, so the close has a number to leave.
    await act(async () => {
      root!.render(<ControlledCollapsible open={false} />);
    });
    let clip = clipOf(container)!;
    expect(clip.style.height).toBe(`${MEASURED_HEIGHT}px`);
    expectInFlow(container);

    // Two frames later, `closing`: height 0 over the duration.
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(clip.style.height).toBe("0px");
    expect(clip.style.transitionDuration).toBe("200ms");
    expectInFlow(container);

    await act(async () => {
      dispatchTransitionEnd(clip);
    });
    expect(details(container)).toBeNull();

    // Reopen: `measuring` at height 0, measured in flow inside the 0-tall clip.
    await act(async () => {
      root!.render(<ControlledCollapsible open />);
    });
    clip = clipOf(container)!;
    expect(clip.style.height).toBe("0px");
    expectInFlow(container);

    // The layout event moves it to `opening`, toward the measured height.
    await runLayoutPass();
    expect(clip.style.height).toBe(`${MEASURED_HEIGHT}px`);
    expect(clip.style.transitionDuration).toBe("200ms");
    expectInFlow(container);

    // The clip's own transition end brings it to rest: no height, still in flow.
    await act(async () => {
      dispatchTransitionEnd(clip);
    });
    expectAtRest(container);
    expectNoHydrationErrors();
  });
});
