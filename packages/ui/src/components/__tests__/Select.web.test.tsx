/**
 * The web `Select` trigger, against a real jsdom document, `react-dom/client`,
 * `react-native-web`, Radix and the web build of `@rn-primitives/select`: what a
 * screen reader is told, what a finger does, and what `disabled` stops.
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { url: "https://kit.test/" });
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
globals.localStorage = dom.window.localStorage;
for (const name of [
  "Element",
  "HTMLElement",
  "HTMLButtonElement",
  "HTMLInputElement",
  "HTMLFormElement",
  "HTMLSelectElement",
  "SVGElement",
  "Node",
  "NodeFilter",
  "DocumentFragment",
  "Event",
  "CustomEvent",
  "KeyboardEvent",
  "MouseEvent",
  "FocusEvent",
  "MutationObserver",
  "ShadowRoot",
  "CSSStyleSheet",
  "DOMRect",
]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.PointerEvent = dom.window.MouseEvent;
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globals.ResizeObserver = (dom.window as unknown as Record<string, unknown>).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
dom.window.Element.prototype.scrollIntoView = () => {};
dom.window.Element.prototype.hasPointerCapture = () => false;

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
// The engine directly: the lazy wrapper around it has its own tests (`overlayLoader.test.tsx`).
jest.mock("../overlayPrimitives/select", () => {
  const path = require("node:path") as typeof import("node:path");
  return jest.requireActual(path.join(path.dirname(require.resolve("@rn-primitives/select")), "select.web.js"));
});
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("../../lib/MotionView", () => jest.requireActual("../../lib/MotionView.tsx"));
jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => children,
}));

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } = require("../Select") as typeof import("../Select");

globals.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;
let warn: jest.SpyInstance;

beforeEach(() => {
  warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  warn.mockRestore();
});

const VALUE = { value: "a", label: "Apple" };
type Props = { select?: object; trigger?: object };

/** Renders a Select and returns the open states it went through. */
async function show({ select, trigger }: Props = {}) {
  const opened: boolean[] = [];
  await act(async () =>
    root.render(
      <Select value={VALUE} onOpenChange={(open) => opened.push(open)} {...select}>
        <SelectTrigger testID="trigger" {...trigger}>
          <SelectValue placeholder="Pick a fruit" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a" label="Apple" />
          <SelectItem value="b" label="Banana" />
        </SelectContent>
      </Select>,
    ),
  );
  return opened;
}
const trigger = () => document.querySelector<HTMLElement>("[data-testid=trigger]")!;
const fire = (type: string, init: object = {}) =>
  act(async () => {
    const Kind = type.startsWith("key") ? dom.window.KeyboardEvent : type.startsWith("touch") ? dom.window.Event : dom.window.MouseEvent;
    const event = new Kind(type, { bubbles: true, cancelable: true, ...init });
    if (type.startsWith("pointer")) Object.assign(event, { pointerType: (init as { pointerType?: string }).pointerType, pointerId: 1 });
    trigger().firstElementChild!.dispatchEvent(event);
  });

describe("what a screen reader is told", () => {
  it("a labeled trigger is a combobox with that name", async () => {
    await show({ trigger: { accessibilityLabel: "Fruit" } });

    expect(trigger().getAttribute("role")).toBe("combobox");
    expect(trigger().getAttribute("aria-label")).toBe("Fruit");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(trigger().textContent).toBe("Apple");
    expect(trigger().tabIndex).toBe(0);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([{ "aria-label": "Fruit" }, { "aria-labelledby": "fruit-title" }])("%p is a label too", async (label) => {
    await show({ trigger: label });
    expect(trigger().getAttribute("role")).toBe("combobox");
    expect(warn).not.toHaveBeenCalled();
  });

  it("without a label it stays a button, which its value names, and warns once", async () => {
    await show();
    await show({ trigger: { size: "sm" } });

    expect(trigger().tagName).toBe("BUTTON");
    expect(trigger().hasAttribute("aria-autocomplete")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("SelectTrigger: pass `accessibilityLabel`");
  });
});

describe.each([
  ["labeled", { accessibilityLabel: "Fruit" }],
  ["unlabeled", {}],
])("opening a trigger that is %s", (_name, label) => {
  it("a finger that lands on it to scroll the page does not open it, and a tap does", async () => {
    const touched = jest.fn();
    const pressed = jest.fn();
    const opened = await show({ trigger: { ...label, onTouchStart: touched, onPress: pressed } });
    await fire("pointerdown", { pointerType: "touch", button: 0 });
    await fire("touchstart");
    expect(touched).toHaveBeenCalledTimes(1);
    expect(opened).toEqual([]);

    await fire("click");
    expect(opened).toEqual([true]);
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("a mouse opens it as it goes down, once", async () => {
    const opened = await show({ trigger: label });
    await fire("pointerdown", { pointerType: "mouse", button: 0 });
    await fire("click");
    expect(opened).toEqual([true]);
  });

  it.each(["Enter", " ", "ArrowDown", "ArrowUp"])("the key %p opens it, once", async (key) => {
    const opened = await show({ trigger: label });
    trigger().focus();
    await act(async () => {
      for (const type of ["keydown", "keyup"]) {
        trigger().dispatchEvent(new dom.window.KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
      }
    });
    expect(opened).toEqual([true]);
  });
});

it.each([
  ["Select", { select: { disabled: true } }],
  ["SelectTrigger", { trigger: { disabled: true } }],
])("`disabled` on %s stops the mouse, a finger and the keys, and says so", async (_name, props) => {
  const opened = await show({ ...props, trigger: { accessibilityLabel: "Fruit", ...(props as Props).trigger } });
  await fire("pointerdown", { pointerType: "mouse", button: 0 });
  await fire("pointerdown", { pointerType: "touch", button: 0 });
  await fire("touchstart");
  await fire("click");
  await fire("keydown", { key: "Enter" });

  expect(opened).toEqual([]);
  expect(trigger().getAttribute("aria-disabled")).toBe("true");
  expect(trigger().tabIndex).toBe(-1);
});
