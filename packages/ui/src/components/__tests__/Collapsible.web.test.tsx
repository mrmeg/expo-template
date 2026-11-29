/**
 * Collapsible on web, in a DOM: react-dom renders react-native-web, the web
 * `@rn-primitives/collapsible` (Radix), the web `useCollapse` and the web
 * `MotionView`, whose `transitionend` listener sits on the clip's DOM node.
 * Jest resolves `.native` files by default, so the three web modules are
 * required by explicit path.
 *
 * The React Native preset's setup pins `window` in a way jest's jsdom
 * environment cannot redefine, so the suite runs in the default environment
 * and installs a jsdom window and document itself before loading react-dom.
 *
 * A closed item stays mounted until the clip's own `transitionend`; one that
 * bubbles up from inside the content does not count. The content is in normal
 * flow in every stage: only native positions it absolutely.
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>");
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
for (const name of ["Element", "HTMLElement", "Node", "ShadowRoot", "CSSStyleSheet"]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

// expo-modules-core, which jest-expo loads lazily behind the `fetch` global (jest's
// teardown reads every global), reads `TurboModuleRegistry` from `react-native`;
// react-native-web has none, and that read would warn after the tests finish.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
// test/setup.ts registers the app's icons through `Icon`, which Jest resolves
// to the native react-native-svg glyph; that reads `codegenNativeComponent`
// from the `react-native` root, which the react-native-web swap does not have.
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("@rn-primitives/collapsible", () => {
  const { dirname, join } = jest.requireActual("path");
  return jest.requireActual(
    join(dirname(require.resolve("@rn-primitives/collapsible")), "collapsible.web.js"),
  );
});
jest.mock("../../hooks/useCollapse", () => jest.requireActual("../../hooks/useCollapse.ts"));
jest.mock("../../lib/MotionView", () => jest.requireActual("../../lib/MotionView.tsx"));
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: { colors: { foreground: "#111" } },
    getFocusRingStyle: () => ({}),
  }),
}));

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { Text } = require("react-native") as typeof import("react-native");
const { Collapsible, CollapsibleContent, CollapsibleTrigger } =
  require("../Collapsible") as typeof import("../Collapsible");

type Root = ReturnType<typeof createRoot>;

let container: HTMLDivElement;
let root: Root;

function Example({ open, forceMount }: { open: boolean; forceMount?: boolean }) {
  return (
    <Collapsible open={open} onOpenChange={() => {}}>
      <CollapsibleTrigger>
        <Text>Toggle</Text>
      </CollapsibleTrigger>
      <CollapsibleContent forceMount={forceMount}>
        <Text testID="details">Hidden details</Text>
      </CollapsibleContent>
    </Collapsible>
  );
}

async function renderOpen(open: boolean, forceMount?: boolean) {
  await act(async () => {
    root.render(<Example open={open} forceMount={forceMount} />);
  });
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

const details = () => container.querySelector("[data-testid=\"details\"]");

/** The clip: the `MotionView` wrapping the content view that wraps the text. */
const clip = () => details()?.parentElement?.parentElement ?? null;

/** The content view is in normal flow, never absolutely positioned. */
function expectInFlow() {
  expect((details()!.parentElement as HTMLElement).style.position).not.toBe("absolute");
}

function dispatchTransitionEnd(node: Element) {
  const event = new dom.window.Event("transitionend", { bubbles: true });
  (event as Event & { propertyName?: string }).propertyName = "height";
  node.dispatchEvent(event);
}

describe("Collapsible (web)", () => {
  afterAll(() => {
    dom.window.close();
  });

  beforeEach(() => {
    jest.useFakeTimers();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    jest.useRealTimers();
  });

  it("renders open content on the first render with no height pinned", async () => {
    await renderOpen(true);

    const clipNode = clip() as HTMLElement;
    expect(details()).not.toBeNull();
    expect(clipNode.getAttribute("aria-hidden")).not.toBe("true");
    // In flow at its own height, with the transition declared from the start.
    expect(clipNode.style.height).toBe("");
    expect(clipNode.style.transitionProperty).toBe("height");
    expect(clipNode.style.transitionDuration).toBe("0ms");
  });

  it("keeps closed content mounted until the clip's own transitionend", async () => {
    await renderOpen(true);
    await renderOpen(false);
    // Past the two `waiting` frames, into `closing`, short of the fallback.
    await advance(100);

    const clipNode = clip() as HTMLElement;
    expect(details()).not.toBeNull();
    expect(clipNode.getAttribute("aria-hidden")).toBe("true");
    expect(clipNode.style.height).toBe("0px");
    expect(clipNode.style.transitionDuration).toBe("200ms");
    expect(clipNode.style.transitionTimingFunction).toBe("ease-in-out");

    // A transition inside the content bubbles up to the clip: not the clip's.
    await act(async () => {
      dispatchTransitionEnd(details()!.parentElement!);
    });
    expect(details()).not.toBeNull();

    await act(async () => {
      dispatchTransitionEnd(clipNode!);
    });
    expect(details()).toBeNull();
  });

  it("unmounts closed content on the fallback when no transitionend arrives", async () => {
    await renderOpen(true);
    await renderOpen(false);
    await advance(100);
    expect(details()).not.toBeNull();

    // Duration 200 ms plus the 400 ms settle fallback.
    await advance(600);
    expect(details()).toBeNull();
  });

  it("keeps the content in normal flow in every stage", async () => {
    await renderOpen(true);
    expectInFlow(); // open, at rest

    await renderOpen(false);
    expect((clip() as HTMLElement).style.height).toBe(""); // waiting, unmeasured here
    expectInFlow();
    await advance(100);
    expect((clip() as HTMLElement).style.height).toBe("0px"); // closing
    expectInFlow();
    await act(async () => {
      dispatchTransitionEnd(clip()!);
    });
    expect(details()).toBeNull();

    await renderOpen(true);
    expect((clip() as HTMLElement).style.height).toBe("0px"); // measuring
    expectInFlow();
    // No layout event in jsdom: the measuring fallback moves it to opening.
    await advance(100);
    expect((clip() as HTMLElement).style.transitionDuration).toBe("200ms"); // opening
    expectInFlow();
    await act(async () => {
      dispatchTransitionEnd(clip()!);
    });
    expect((clip() as HTMLElement).style.transitionDuration).toBe("0ms"); // open
    expectInFlow();
  });

  it("keeps force-mounted closed content in flow inside the 0-tall clip", async () => {
    await renderOpen(false, true);

    expect(details()).not.toBeNull();
    expect((clip() as HTMLElement).style.height).toBe("0px");
    expectInFlow();
  });
});
