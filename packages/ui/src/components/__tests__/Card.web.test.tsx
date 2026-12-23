/**
 * `CardHeader` on web, in a DOM: its padding is one longhand per edge, and
 * every caller style still resolves to what 0.47.0 rendered.
 *
 * 0.47.0's header set `padding` and then `paddingBottom`. react-native-web
 * writes those as two rules, and on a server-rendered page they can reach the
 * browser in two sheets, where the shorthand won (#257). In one sheet, as
 * here, that composition was right, so it is the reference: each case renders
 * the header beside a `View` styled the way 0.47.0 styled it and compares
 * what the browser computes for the four edges.
 *
 * Set up like Glass.web.test.tsx: react-dom renders react-native-web in a
 * jsdom document the suite installs itself.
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
jest.mock("../IconGlyph", () => jest.requireActual("../IconGlyph.tsx"));

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { StyleSheet, View } = require("react-native") as typeof import("react-native");
const { Card, CardHeader } = require("../Card") as typeof import("../Card");
const { spacing } = require("../../constants/spacing") as typeof import("../../constants/spacing");

type Style = import("react-native").StyleProp<import("react-native").ViewStyle>;

/** The style 0.47.0's `CardHeader` registered. */
const reference = StyleSheet.create({
  header: { padding: spacing.cardPadding, paddingBottom: spacing.xs, gap: spacing.xs },
});
/** Caller styles made with `StyleSheet.create`: classes on web, where a plain object is a `style` attribute. */
const registered = StyleSheet.create({
  padding: { padding: 24 },
  paddingVertical: { paddingVertical: 24 },
  paddingHorizontal: { paddingHorizontal: 2 },
  paddingTop: { paddingTop: 3 },
  paddingBottom: { paddingBottom: 5 },
});

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

/** Render the header, and beside it 0.47.0's composition of the same caller style. */
async function renderHeader(caller?: Style) {
  await act(async () => {
    root.render(
      <Card>
        <CardHeader style={caller}>
          <View testID="child" />
        </CardHeader>
        <View testID="reference" style={[reference.header, caller]} />
      </Card>,
    );
  });
  return {
    header: container.querySelector("[data-testid=\"child\"]")!.parentElement!,
    was: container.querySelector("[data-testid=\"reference\"]")!,
  };
}

function edges(element: Element) {
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = dom.window.getComputedStyle(element);
  return { paddingTop, paddingRight, paddingBottom, paddingLeft };
}

/** The atomic class react-native-web gives the `padding` shorthand. */
const hasShorthand = (element: Element) =>
  Array.from(element.classList).some((name) => name.startsWith("r-padding-"));

describe("CardHeader on web", () => {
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

  it("pads each edge with a longhand, and has no padding shorthand under them", async () => {
    const { header, was } = await renderHeader();

    expect(edges(header)).toEqual({
      paddingTop: `${spacing.cardPadding}px`,
      paddingRight: `${spacing.cardPadding}px`,
      paddingBottom: `${spacing.xs}px`,
      paddingLeft: `${spacing.cardPadding}px`,
    });
    expect(hasShorthand(header)).toBe(false);
    // The premise: 0.47.0's composition did have one.
    expect(hasShorthand(was)).toBe(true);
  });

  const EDGES = ["padding", "paddingVertical", "paddingHorizontal", "paddingTop", "paddingBottom"] as const;
  const VALUES = [24, 0, undefined, null] as const;
  const callerStyles: Array<[string, Style]> = [
    ...EDGES.flatMap((edge) =>
      VALUES.map((value): [string, Style] => [`${edge}: ${String(value)}`, { [edge]: value } as Style]),
    ),
    ...EDGES.map((edge): [string, Style] => [`a registered ${edge}`, registered[edge]]),
    ["one side", { paddingLeft: 8 }],
    ["every edge at once", { padding: 1, paddingVertical: 2, paddingHorizontal: 3, paddingTop: 4, paddingBottom: 5 }],
    ["padding with an undefined top", { padding: 24, paddingTop: undefined }],
    ["padding with a null bottom", { padding: 24, paddingBottom: null }],
    ["an array", [{ gap: 2 }, { padding: 0 }]],
    ["a registered style under a plain one", [registered.padding, { paddingTop: 3 }]],
  ];

  it.each(callerStyles)("resolves %s as 0.47.0 did", async (_name, caller) => {
    const { header, was } = await renderHeader(caller);

    expect(edges(header)).toEqual(edges(was));
  });

  it("leaves the gap under the header to paddingBottom for a registered style, and to a plain style's shorthand", async () => {
    // A registered `padding` is a class, and the header's `padding-bottom`
    // class comes later in the sheet.
    expect(edges((await renderHeader(registered.padding)).header).paddingBottom).toBe(`${spacing.xs}px`);
    expect(edges((await renderHeader(registered.paddingVertical)).header).paddingBottom).toBe(`${spacing.xs}px`);
    // A plain object is the element's `style` attribute, which beats a class.
    expect(edges((await renderHeader({ padding: 24 })).header).paddingBottom).toBe("24px");
    expect(edges((await renderHeader({ paddingVertical: 24 })).header).paddingBottom).toBe("24px");
    // Either way `paddingBottom` sets it.
    expect(edges((await renderHeader(registered.paddingBottom)).header).paddingBottom).toBe("5px");
    expect(edges((await renderHeader({ paddingBottom: 5 })).header).paddingBottom).toBe("5px");
  });

  it("keeps 0.47.0's composition for a caller style that holds a null padding", async () => {
    // `null` unsets the property, and the edge falls back to the header's
    // own `padding`: only the shorthand can be that fallback.
    const { header } = await renderHeader({ paddingTop: null });

    expect(hasShorthand(header)).toBe(true);
    expect(edges(header).paddingTop).toBe(`${spacing.cardPadding}px`);
  });
});
