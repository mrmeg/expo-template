/**
 * The keyboard on web controls that are not a `<button>`, against a real jsdom
 * document, `react-dom/client`, `react-native-web` and the web builds of the
 * primitives (Jest resolves their native builds, which have no key handling).
 *
 * Two react-native-web rules are behind these: it presses on Space only when
 * the element is a button, and it gives every `Pressable` a `tabIndex` of 0
 * that wins over `focusable={false}`.
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { url: "https://kit.test/" });
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
for (const name of [
  "Element",
  "HTMLElement",
  "HTMLButtonElement",
  "HTMLInputElement",
  "HTMLFormElement",
  "Node",
  "NodeFilter",
  "Event",
  "CustomEvent",
  "KeyboardEvent",
  "FocusEvent",
  "MutationObserver",
  "ShadowRoot",
  "CSSStyleSheet",
]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globals.localStorage = dom.window.localStorage;
globals.ResizeObserver = (dom.window as unknown as Record<string, unknown>).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

/** Jest resolves the packages' native build; this reads the web build beside it. */
function mockWebPrimitive(name: "checkbox" | "radio-group" | "switch" | "toggle-group") {
  const path = require("node:path") as typeof import("node:path");
  return jest.requireActual(path.join(path.dirname(require.resolve(`@rn-primitives/${name}`)), `${name}.web.js`));
}

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("@rn-primitives/checkbox", () => mockWebPrimitive("checkbox"));
jest.mock("@rn-primitives/radio-group", () => mockWebPrimitive("radio-group"));
jest.mock("@rn-primitives/switch", () => mockWebPrimitive("switch"));
jest.mock("@rn-primitives/toggle-group", () => mockWebPrimitive("toggle-group"));
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("../Image", () => ({ Image: () => null }));
jest.mock("../../lib/MotionView", () => jest.requireActual("../../lib/MotionView.tsx"));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaInsetsContext: require("react").createContext(null),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { Pressable, Text } = require("react-native") as typeof import("react-native");
const { Carousel } = require("../Carousel") as typeof import("../Carousel");
const { Checkbox } = require("../Checkbox") as typeof import("../Checkbox");
const { MediaTile } = require("../MediaTile") as typeof import("../MediaTile");
const { RadioGroup, RadioGroupItem } = require("../RadioGroup") as typeof import("../RadioGroup");
const { Switch } = require("../Switch") as typeof import("../Switch");
const { ThemeSelector } = require("../ThemeSelector") as typeof import("../ThemeSelector");
const { ToggleGroup, ToggleGroupItem } = require("../ToggleGroup") as typeof import("../ToggleGroup");
const { useThemeStore } = require("../../state/themeStore") as typeof import("../../state/themeStore");
const { webSpacePress } = require("../../lib/webSpacePress") as typeof import("../../lib/webSpacePress");

globals.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const render = (element: React.ReactElement) => act(async () => root.render(element));
const byRole = (role: string) => Array.from(host.querySelectorAll<HTMLElement>(`[role="${role}"]`));

/** Presses `key` on `element`, as the browser does: down, up, focus settled. Returns the keydown. */
async function press(element: HTMLElement, key: string, init: KeyboardEventInit = {}) {
  const down = new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  await act(async () => {
    element.focus();
    element.dispatchEvent(down);
    // Radix moves focus in a timeout.
    await new Promise((resolve) => setTimeout(resolve, 0));
    document.activeElement?.dispatchEvent(
      new dom.window.KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }),
    );
  });
  return down;
}

describe("Space presses a control that is not a button", () => {
  it("selects a single-select ToggleGroup item, once, without scrolling the page", async () => {
    const onValueChange = jest.fn();
    await render(
      <ToggleGroup type="single" value="a" onValueChange={onValueChange}>
        <ToggleGroupItem value="a"><Text>A</Text></ToggleGroupItem>
        <ToggleGroupItem value="b"><Text>B</Text></ToggleGroupItem>
      </ToggleGroup>,
    );
    const down = await press(byRole("radio")[1], " ");
    expect(onValueChange.mock.calls).toEqual([["b"]]);
    expect(down.defaultPrevented).toBe(true);
  });

  it("selects the focused radio of a group with nothing chosen", async () => {
    const onValueChange = jest.fn();
    await render(
      <RadioGroup value={undefined} onValueChange={onValueChange}>
        <RadioGroupItem value="a" label="A" />
        <RadioGroupItem value="b" label="B" />
      </RadioGroup>,
    );
    await press(byRole("radio")[0], " ");
    expect(onValueChange.mock.calls).toEqual([["a"]]);
  });

  it("selects a ThemeSelector option", async () => {
    await act(async () => useThemeStore.getState().setTheme("light"));
    await render(<ThemeSelector testID="theme" />);
    await press(host.querySelector<HTMLElement>('[data-testid="theme-dark"]')!, " ");
    expect(useThemeStore.getState().userTheme).toBe("dark");
  });

  it("reaches a Carousel dot's press", async () => {
    await render(
      <Carousel testID="c" showDots>
        <Text>A</Text>
        <Text>B</Text>
      </Carousel>,
    );
    const down = await press(byRole("tab")[1], " ");
    expect(down.defaultPrevented).toBe(true);
  });

  it("does nothing on a disabled item, on a held key's repeats or with a modifier", async () => {
    const onValueChange = jest.fn();
    await render(
      <ToggleGroup type="single" value="a" onValueChange={onValueChange}>
        <ToggleGroupItem value="a"><Text>A</Text></ToggleGroupItem>
        <ToggleGroupItem value="b" disabled><Text>B</Text></ToggleGroupItem>
        <ToggleGroupItem value="c"><Text>C</Text></ToggleGroupItem>
      </ToggleGroup>,
    );
    const [, disabled, enabled] = byRole("radio");
    await press(disabled, " ");
    await press(enabled, " ", { repeat: true });
    await press(enabled, " ", { ctrlKey: true });
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("does not press a control around a disabled one", async () => {
    const open = jest.fn();
    await render(
      <Pressable onPress={open}>
        <RadioGroup value="a" onValueChange={() => {}}>
          <RadioGroupItem value="a" label="A" />
          <RadioGroupItem value="b" label="B" disabled />
        </RadioGroup>
      </Pressable>,
    );
    await press(byRole("radio")[1], " ");
    expect(open).not.toHaveBeenCalled();
  });

  it("runs the caller's onKeyDown first and lets it stop the press", async () => {
    const onPress = jest.fn();
    const onKeyDown = jest.fn((event: { preventDefault(): void }) => event.preventDefault());
    await render(<Pressable accessibilityRole="radio" onPress={onPress} {...webSpacePress(onKeyDown)} />);
    await press(byRole("radio")[0], " ");
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("leaves a real button to the browser, so it is not pressed twice", async () => {
    const onPress = jest.fn();
    await render(<Pressable accessibilityRole="button" onPress={onPress} {...webSpacePress()} />);
    const down = await press(byRole("button")[0], " ");
    expect(onPress).not.toHaveBeenCalled();
    expect(down.defaultPrevented).toBe(false);
  });
});

describe("Switch", () => {
  it("toggles once on Space without scrolling the page", async () => {
    const onCheckedChange = jest.fn();
    await render(<Switch checked={false} onCheckedChange={onCheckedChange} />);
    const down = await press(byRole("switch")[0], " ");
    expect(onCheckedChange.mock.calls).toEqual([[true]]);
    expect(down.defaultPrevented).toBe(true);
  });

  it("does not toggle on Space once a save has disabled it", async () => {
    const onCheckedChange = jest.fn();
    await render(<Switch checked={false} onCheckedChange={onCheckedChange} />);
    byRole("switch")[0].focus();
    await render(<Switch checked={false} disabled loading onCheckedChange={onCheckedChange} />);
    await press(byRole("switch")[0], " ");
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});

describe("ThemeSelector", () => {
  it("chooses with the arrow keys, and not once a save has disabled it", async () => {
    const onValueChange = jest.fn();
    await render(<ThemeSelector testID="theme" value="light" onValueChange={onValueChange} />);
    const light = host.querySelector<HTMLElement>('[data-testid="theme-light"]')!;
    await press(light, "ArrowRight");
    expect(onValueChange.mock.calls).toEqual([["dark"]]);

    light.focus();
    await render(<ThemeSelector testID="theme" value="light" onValueChange={onValueChange} disabled />);
    expect(document.activeElement).toBe(light);
    await press(light, "ArrowRight");
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });
});

describe("Tab stops", () => {
  /** What Tab can reach that says nothing about itself. */
  const namelessStops = () =>
    Array.from(host.querySelectorAll<HTMLElement>("[tabindex]")).filter(
      (element) => element.tabIndex >= 0 && (!element.getAttribute("role") || element.closest('[aria-hidden="true"]')),
    );

  it("a labeled RadioGroupItem or Checkbox is one stop, not two", async () => {
    await render(
      <>
        <RadioGroup value="a" onValueChange={() => {}}>
          <RadioGroupItem value="a" label="A" />
          <RadioGroupItem value="b" label="B" />
        </RadioGroup>
        <Checkbox checked={false} onCheckedChange={() => {}} label="C" />
      </>,
    );
    expect(namelessStops()).toEqual([]);
    expect(byRole("checkbox").map((element) => element.tabIndex)).toEqual([0]);
  });

  it("a MediaTile's hidden select target is not a stop", async () => {
    await render(<MediaTile id="1" kind="image" size={120} title="a.jpg" onToggleSelect={() => {}} />);
    expect(host.querySelector('[data-testid="media-tile-select-target"]')).not.toBeNull();
    expect(namelessStops()).toEqual([]);
  });

  it("a ToggleGroup is one stop, and the arrow keys move inside it", async () => {
    await render(
      <ToggleGroup type="single" value="a" onValueChange={() => {}}>
        <ToggleGroupItem value="a"><Text>A</Text></ToggleGroupItem>
        <ToggleGroupItem value="b"><Text>B</Text></ToggleGroupItem>
        <ToggleGroupItem value="c"><Text>C</Text></ToggleGroupItem>
      </ToggleGroup>,
    );
    const [a, b, c] = byRole("radio");
    expect([a, b, c].filter((element) => element.tabIndex >= 0).length).toBeLessThanOrEqual(1);
    await press(a, "ArrowRight");
    expect(document.activeElement).toBe(b);
    await press(b, "ArrowRight");
    await press(c, "ArrowRight");
    expect(document.activeElement).toBe(a);
  });
});
