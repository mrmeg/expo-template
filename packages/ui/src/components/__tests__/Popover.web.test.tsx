/**
 * Where the keyboard focus goes when a web `Popover` opens and closes, against
 * a real jsdom document, `react-dom/client`, `react-native-web`, Radix and the
 * web build of `@rn-primitives/popover`.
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

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
// The engine directly: the lazy wrapper around it has its own tests (`overlayLoader.test.tsx`).
jest.mock("../overlayPrimitives/popover", () => {
  const path = require("node:path") as typeof import("node:path");
  return jest.requireActual(path.join(path.dirname(require.resolve("@rn-primitives/popover")), "popover.web.js"));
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
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { Popover, PopoverContent, PopoverTrigger } = require("../Popover") as typeof import("../Popover");
type TriggerRef = import("../Popover").PopoverTriggerRef;

globals.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;
const trigger = React.createRef<TriggerRef>();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const byId = (id: string) => document.getElementById(id)!;
/** Lets Radix's focus scope run: it releases focus in a timer after it unmounts. */
const settle = () => act(async () => new Promise<void>((done) => setTimeout(done, 20)));

/** A trigger holding `field`, over a panel whose first control is a button. */
async function show(field: React.ReactNode, content: object = {}, first?: React.ReactNode) {
  await act(async () =>
    root.render(
      <Popover>
        <PopoverTrigger asChild ref={trigger}>
          <View tabIndex={0} nativeID="bar">
            {field}
          </View>
        </PopoverTrigger>
        <PopoverContent {...content}>
          {first}
          <button id="first-result">First result</button>
        </PopoverContent>
      </Popover>,
    ),
  );
}
async function open() {
  await act(async () => trigger.current!.open());
  await settle();
  expect(byId("first-result")).not.toBeNull();
}
async function close() {
  await act(async () => trigger.current!.close());
  await settle();
  expect(byId("first-result")).toBeNull();
}

it.each([
  ["a text input", <input key="f" id="field" />],
  ["a search input", <input key="f" id="field" type="search" />],
  ["a textarea", <textarea key="f" id="field" />],
])("typing in %s inside the trigger keeps the focus as the results open and close", async (_name, field) => {
  await show(field);
  byId("field").focus();

  await open();
  expect(document.activeElement).toBe(byId("field"));

  await close();
  expect(document.activeElement).toBe(byId("field"));
});

it.each([
  ["the trigger itself", null, "bar"],
  ["a checkbox inside the trigger", <input key="f" id="box" type="checkbox" />, "box"],
])("with the focus on %s, focus moves into the popover and back to the trigger", async (_name, field, focused) => {
  await show(field);
  byId(focused).focus();

  await open();
  expect(document.activeElement).toBe(byId("first-result"));

  await close();
  expect(document.activeElement).toBe(byId("bar"));
});

it("the caller's own handlers still run, and can keep the focus for a field elsewhere", async () => {
  const onOpenAutoFocus = jest.fn((event: Event) => event.preventDefault());
  const onCloseAutoFocus = jest.fn();
  await show(null, { onOpenAutoFocus, onCloseAutoFocus });
  byId("bar").focus();

  await open();
  expect(onOpenAutoFocus).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(byId("bar"));

  await close();
  expect(onCloseAutoFocus).toHaveBeenCalledTimes(1);
});

const tab = (shiftKey = false) =>
  act(async () => {
    document.activeElement!.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true }),
    );
  });

it.each([
  ["a plain input", <input key="f" id="field" />],
  // It stops the key event before it reaches the document.
  ["a React Native TextInput", <TextInput key="f" nativeID="field" />],
])("Tab goes from %s into the results, and Shift+Tab back", async (_name, field) => {
  await show(field);
  byId("field").focus();
  await open();

  await tab();
  expect(document.activeElement).toBe(byId("first-result"));

  await tab(true);
  expect(document.activeElement).toBe(byId("field"));
});

it.each([
  ["a plain input", (onKey: (event: { preventDefault: () => void }) => void) => <input id="own" onKeyDown={onKey} />],
  ["a React Native TextInput", (onKey: (event: never) => void) => <TextInput nativeID="own" onKeyPress={onKey as never} />],
])("%s that takes Tab itself keeps it, in the trigger and in the results", async (_name, field) => {
  const onKey = jest.fn((event: { preventDefault: () => void }) => event.preventDefault());

  await show(field(onKey));
  byId("own").focus();
  await open();
  await tab();
  expect(onKey).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(byId("own"));
  await close();

  await show(<input key="f" id="field" />, {}, field(onKey));
  byId("field").focus();
  await open();
  await tab();
  expect(document.activeElement).toBe(byId("own"));
  await tab(true);
  expect(onKey).toHaveBeenCalledTimes(2);
});

it("a control after the field in the trigger keeps its place in the Tab order", async () => {
  await show([<input key="f" id="field" />, <span key="c" id="clear" tabIndex={0}>Clear</span>]);
  byId("field").focus();
  await open();

  await tab();
  // Left to the browser, which jsdom does not play.
  expect(document.activeElement).toBe(byId("field"));

  byId("clear").focus();
  await tab();
  expect(document.activeElement).toBe(byId("first-result"));
});

it("a read-only field in the trigger does not keep the focus", async () => {
  await show(<input key="f" id="field" readOnly />);
  byId("field").focus();
  await open();
  expect(document.activeElement).toBe(byId("first-result"));
});

it("focus that has moved on to the page is not taken back as the popover closes", async () => {
  const elsewhere = document.createElement("input");
  document.body.appendChild(elsewhere);
  await show(null);
  byId("bar").focus();
  await open();

  await act(async () => {
    trigger.current!.close();
    elsewhere.focus();
  });
  await settle();
  expect(document.activeElement).toBe(elsewhere);
  elsewhere.remove();
});
