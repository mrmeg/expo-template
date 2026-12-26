/**
 * `Glass` on web, in a DOM: an `Icon` placed straight inside it, with no
 * wrapping `View`, is painted over the tint and the edge, not under them.
 *
 * jsdom does not paint, so the suite checks the CSS that decides the order.
 * A browser paints a stacking context's parts in this order: its own
 * background, positioned boxes with a negative `z-index`, content that is not
 * positioned, then positioned boxes at `z-index: 0` or `auto`. The icon is a
 * bare `<svg>` (not positioned), so it is over the two layers only while the
 * `Glass` root is a stacking context and both layers have a negative
 * `z-index`. A `View` child is positioned at `z-index: 0` and is over them
 * either way.
 *
 * Set up like Collapsible.web.test.tsx: react-dom renders react-native-web in
 * a jsdom document the suite installs itself, with the web `glassLayer` and
 * the web `IconGlyph` required by explicit path.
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

// See Collapsible.web.test.tsx.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("../glassLayer", () => jest.requireActual("../glassLayer.tsx"));
jest.mock("../IconGlyph", () => jest.requireActual("../IconGlyph.tsx"));
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: { colors: { background: "#ffffff", foreground: "#111111" } },
    scheme: "light",
  }),
  withAlpha: (color: string, alpha: number) => `rgba(255,255,255,${alpha})`,
}));

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { View } = require("react-native") as typeof import("react-native");
const { Glass } = require("../Glass") as typeof import("../Glass");
const { Icon, registerIcons } = require("../Icon") as typeof import("../Icon");

registerIcons({ calendar: [["path", { d: "M8 2v4" }]] });

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

const computed = (element: Element) => dom.window.getComputedStyle(element);

async function renderGlass(props: Partial<React.ComponentProps<typeof Glass>> = {}) {
  await act(async () => {
    root.render(
      <Glass testID="glass" {...props}>
        <Icon name={"calendar" as never} size={20} testID="icon" decorative />
        <View testID="view" />
      </Glass>,
    );
  });
  const glass = container.querySelector("[data-testid=\"glass\"]")!;
  const children = Array.from(glass.children);
  const icon = container.querySelector("[data-testid=\"icon\"]")!;
  const view = container.querySelector("[data-testid=\"view\"]")!;
  return {
    glass,
    icon,
    view,
    // What `Glass` draws itself: everything that is not the caller's.
    layers: children.filter((child) => child !== icon && child !== view),
  };
}

describe("Glass on web", () => {
  afterAll(() => {
    dom.window.close();
  });

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it.each([
    ["blurred", {}],
    ["solid", { blur: false }],
  ])("paints an Icon straight inside it over the tint and the edge (%s)", async (_name, props) => {
    const { glass, icon, view, layers } = await renderGlass(props);

    // The icon is the Glass's own child: nothing wraps the content.
    expect(icon.tagName.toLowerCase()).toBe("svg");
    expect(icon.parentElement).toBe(glass);
    expect(view.parentElement).toBe(glass);

    // The root is a stacking context, so a negative z-index stays inside it.
    expect(computed(glass).position).toBe("relative");
    expect(computed(glass).zIndex).toBe("0");
    expect(computed(glass).getPropertyValue("isolation")).toBe("isolate");

    // The tint (with the blur) and the edge: positioned, behind in-flow content.
    expect(layers).toHaveLength(2);
    for (const layer of layers) {
      expect(computed(layer).position).toBe("absolute");
      expect(computed(layer).zIndex).toBe("-1");
      expect(computed(layer).pointerEvents).toBe("none");
    }

    // The icon is in-flow content, a View child is a positioned box at 0:
    // both are painted after the layers.
    expect(["", "static"]).toContain(computed(icon).position);
    expect(computed(view).position).toBe("relative");
    expect(computed(view).zIndex).toBe("0");
  });

  it("stays a stacking context under a caller style that would undo the reset's", async () => {
    // `position: static` and `z-index: auto` together are no stacking
    // context, and the two layers at -1 would fall behind the Glass itself.
    const { glass, layers } = await renderGlass({
      style: { position: "static", zIndex: "auto" } as never,
    });

    expect(computed(glass).position).toBe("static");
    expect(computed(glass).zIndex).toBe("auto");
    expect(computed(glass).getPropertyValue("isolation")).toBe("isolate");
    for (const layer of layers) expect(computed(layer).zIndex).toBe("-1");
  });

  it("keeps its stacking context when the caller's style names isolation", async () => {
    const { glass } = await renderGlass({ style: { isolation: "auto" } as never });

    expect(computed(glass).getPropertyValue("isolation")).toBe("isolate");
  });
});
