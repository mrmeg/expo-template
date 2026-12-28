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
  SafeAreaInsetsContext: require("react").createContext(null),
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
const { useThemeStore } = require("../../state/themeStore") as typeof import("../../state/themeStore");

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

describe("nothing chosen", () => {
  let choose: (value: typeof VALUE | undefined) => void;
  function Fruit({ select, size }: { select?: object; size?: "sm" }) {
    const [value, setValue] = React.useState<typeof VALUE | undefined>();
    choose = setValue;
    return (
      <Select value={value} onValueChange={setValue as never} {...select}>
        <SelectTrigger testID="trigger" accessibilityLabel="Fruit">
          <SelectValue placeholder="Pick a fruit" size={size} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a" label="Apple" />
          <SelectItem value="b" label="Banana" />
        </SelectContent>
      </Select>
    );
  }
  const pick = async (index: number) => {
    await fire("click");
    await act(async () => {
      document.querySelectorAll("[role=option]")[index].dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, cancelable: true }));
    });
  };

  it("draws the placeholder and the choice in the kit's font and the trigger's size", async () => {
    await act(async () => useThemeStore.getState().setFonts({ families: { sansSerif: { regular: "Karla" } } }));
    await act(async () => root.render(<Fruit size="sm" />));
    /** The style the text takes: its own, or that of the nearest parent that sets one. */
    const drawn = () => {
      const text = document.createTreeWalker(trigger(), dom.window.NodeFilter.SHOW_TEXT).nextNode()!;
      let node = text.parentElement!;
      // `css-text-…` is a `Text` with a font of its own; one inside a `Text` inherits.
      while (!node.style.fontFamily && !/css-text-/.test(node.className) && node !== trigger()) node = node.parentElement!;
      return { text: text.textContent, fontFamily: node.style.fontFamily, fontSize: node.style.fontSize };
    };
    expect(drawn()).toEqual({ text: "Pick a fruit", fontFamily: "Karla", fontSize: "12px" });
    await pick(1);
    expect(drawn()).toEqual({ text: "Banana", fontFamily: "Karla", fontSize: "12px" });
    await act(async () => useThemeStore.getState().setFonts({}));
  });

  it("a first choice is made without a warning", async () => {
    await act(async () => root.render(<Fruit />));
    expect(trigger().textContent).toBe("Pick a fruit");
    await pick(1);
    expect(trigger().textContent).toBe("Banana");
    expect(warn).not.toHaveBeenCalled();
  });

  it("a choice that is cleared goes back to the placeholder, not to the first choice", async () => {
    await act(async () => root.render(<Fruit />));
    await pick(0);
    await pick(1);
    expect(trigger().textContent).toBe("Banana");
    await act(async () => choose(undefined));

    expect(trigger().textContent).toBe("Pick a fruit");
    expect(warn).not.toHaveBeenCalled();
  });

  it("without a `value` it keeps its own", async () => {
    await act(async () => root.render(<Fruit select={{ value: undefined, onValueChange: undefined }} />));
    await pick(1);
    expect(trigger().textContent).toBe("Banana");
  });
});

describe("options that draw their own content", () => {
  const { Text } = require("react-native") as typeof import("react-native");
  const showOwn = () =>
    act(async () =>
      root.render(
        <Select value={VALUE}>
          <SelectTrigger testID="trigger" accessibilityLabel="Fruit">
            <SelectValue placeholder="Pick a fruit" numberOfLines={1} testID="value" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="a" label="Apple"><Text>A red apple</Text></SelectItem>
          </SelectContent>
        </Select>,
      ),
    );

  it("still fill the trigger with their label, and have a name", async () => {
    await showOwn();
    expect(trigger().textContent).toBe("Apple");
    await fire("click");
    const option = document.querySelector("[role=option]")!;
    expect(document.getElementById(option.getAttribute("aria-labelledby")!)?.textContent).toBe("Apple");
    expect(option.textContent).toContain("A red apple");
  });

  it("`SelectValue` keeps the caller's text props", async () => {
    await showOwn();
    const value = document.querySelector<HTMLElement>("[data-testid=value]")!;
    expect(value.textContent).toBe("Apple");
    expect(value.className).toMatch(/textOverflow|css-textOneLine|r-/);
    expect(warn).not.toHaveBeenCalled();
  });
});
