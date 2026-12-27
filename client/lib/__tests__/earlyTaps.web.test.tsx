/**
 * The page's early-tap script against the installed React DOM: its own server
 * render and hydration of the kit's `Button`, as react-native-web draws it.
 * A React upgrade that renames the private keys the script reads fails here.
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { runScripts: "outside-only", pretendToBeVisual: true });
const { window } = dom;
const { document } = window;
const globals = globalThis as unknown as Record<string, unknown>;
Object.assign(globals, { window, document, navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true });
for (const name of ["Element", "HTMLElement", "Node", "ShadowRoot", "CSSStyleSheet"]) {
  globals[name] = (window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = window.getComputedStyle.bind(window);

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("@mrmeg/expo-ui/components/Icon", () => ({ Icon: () => null, registerIcons: () => {} }));

// After the DOM is in place: react-dom and react-native-web read it as they load.
const { act } = require("react") as typeof import("react");
const { hydrateRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { renderToString } = require("react-dom/server") as typeof import("react-dom/server");
const { Button } = require("@mrmeg/expo-ui/components/Button") as typeof import("@mrmeg/expo-ui/components/Button");
const { EARLY_TAP_CSS, EARLY_TAP_SCRIPT, keepsEarlyTap } = require("../earlyTaps") as typeof import("../earlyTaps");

const log: string[] = [];
let offAtStart = false;

function Page() {
  const [off, setOff] = React.useState(false);
  React.useEffect(() => setOff(offAtStart), []);
  return (
    <>
      <Button {...keepsEarlyTap} testID="menu" text="Open menu" disabled={off} onPress={() => log.push("menu")} />
      <Button testID="pay" text="Pay" onPress={() => log.push("pay")} />
      <a href="#there" id="link">There</a>
      <input data-testid="email" defaultValue="" />
    </>
  );
}

const root = document.documentElement;
let box: HTMLElement;
let app: { unmount: () => void } | undefined;
/** What is under the finger; jsdom has no layout. */
let under: Element | null;
const at = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
const send = (el: Element, type: string) =>
  el.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 }));
const tap = (el: Element) => {
  under = el;
  act(() => {
    send(el, "pointerdown");
    send(el, "click");
  });
};
/** Look by look, so React draws in between as it does in a browser. */
const wait = (ms: number) => {
  for (let gone = 0; gone < ms; gone += 50) act(() => void jest.advanceTimersByTime(50));
};
const hydrate = () => act(() => { app = hydrateRoot(box, <Page />); });

beforeEach(() => {
  jest.useFakeTimers();
  Object.assign(window, { setTimeout: globalThis.setTimeout, Date: globalThis.Date });
  document.elementFromPoint = () => under;
  log.length = 0;
  offAtStart = false;
  // Each test is a page of its own, where React has not started.
  for (const key of Object.keys(document)) {
    if (key.startsWith("_reactListening")) delete (document as unknown as Record<string, unknown>)[key];
  }
  box = document.createElement("div");
  box.innerHTML = renderToString(<Page />);
  document.body.append(box);
  window.eval(EARLY_TAP_SCRIPT);
});
afterEach(() => {
  act(() => app?.unmount());
  app = undefined;
  box.remove();
  jest.advanceTimersByTime(31_000);
  jest.useRealTimers();
});

describe("while the page starts", () => {
  it("marks the page until every button works, then leaves nothing behind", () => {
    wait(2000);
    expect(root.getAttribute("data-starting")).toBe("");
    hydrate();
    wait(200);
    expect(root.hasAttribute("data-starting")).toBe(false);
    expect(document.querySelectorAll("[data-live]")).toHaveLength(0);
  });

  it("lets nobody type in a field that React may still draw again", () => {
    const style = document.createElement("style");
    style.textContent = EARLY_TAP_CSS;
    document.head.append(style);
    const takesTaps = () => window.getComputedStyle(at("email")).pointerEvents !== "none";
    wait(200);
    expect(takesTaps()).toBe(false);
    hydrate();
    wait(200);
    expect(takesTaps()).toBe(true);
    style.remove();
  });

  it("gives up on a page whose script never comes", () => {
    wait(31_000);
    expect(root.hasAttribute("data-starting")).toBe(false);
  });

  it("does not carry out a tap on an ordinary button, and shows at once that it waits", () => {
    tap(at("pay"));
    expect(root.getAttribute("data-starting")).toBe("tapped");
    hydrate();
    wait(1000);
    expect(log).toEqual([]);
    tap(at("pay"));
    expect(log).toEqual(["pay"]);
  });

  it("does not fade the page again for a tap on a button that was replaced as it started", () => {
    (document as unknown as Record<string, unknown>)["_reactListening-test"] = true;
    // Looked at after the page is done, as a busy phone may order it.
    const { setTimeout: later } = window;
    let look = () => {};
    window.setTimeout = ((run: () => void) => { look = run; }) as never;
    const old = at("pay");
    send(old, "click");
    window.setTimeout = later;
    hydrate();
    wait(500);
    expect(root.hasAttribute("data-starting")).toBe(false);
    // React drew a new button; the tapped one was never its own.
    for (const key of Object.keys(old)) if (key.startsWith("__react")) delete (old as never as Record<string, unknown>)[key];
    look();
    expect(root.hasAttribute("data-starting")).toBe(false);
  });

  it("leaves a link to the browser", () => {
    tap(document.querySelector("#link")!);
    expect(root.getAttribute("data-starting")).toBe("");
  });
});

describe("a control that keeps its early tap", () => {
  it("is pressed once when it works, however often it was tapped", () => {
    tap(at("menu"));
    tap(at("menu"));
    wait(500);
    expect(log).toEqual([]);
    hydrate();
    wait(5000);
    expect(log).toEqual(["menu"]);
  });

  it("is pressed once when the second tap comes just after it works", () => {
    tap(at("menu"));
    hydrate();
    tap(at("menu"));
    wait(1000);
    expect(log).toEqual(["menu"]);
  });

  it("answers its own taps once it works", () => {
    hydrate();
    tap(at("menu"));
    wait(500);
    expect(log).toEqual(["menu"]);
  });

  it("is pressed once when a screen reader, which sends only a click, activates it again", () => {
    tap(at("menu"));
    hydrate();
    act(() => void send(at("menu"), "click"));
    wait(1000);
    expect(log).toEqual(["menu"]);
  });

  it("ignores a click with a modifier key, as the control itself does", () => {
    at("menu").dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail: 1, altKey: true }));
    under = at("menu");
    hydrate();
    wait(1000);
    expect(log).toEqual([]);
  });

  it("is not pressed when the person went back in the moment React starts to listen", () => {
    (document as unknown as Record<string, unknown>)._reactListeningTest = true;
    tap(at("menu"));
    window.dispatchEvent(new window.Event("popstate"));
    wait(100);
    hydrate();
    wait(1000);
    expect(log).toEqual([]);
  });

  const drops: [string, () => void][] = [
    ["another button was pressed since", () => tap(at("pay"))],
    ["the page was scrolled since", () => void document.dispatchEvent(new window.Event("scroll"))],
    ["a key was pressed since", () => void document.body.dispatchEvent(new window.Event("keydown", { bubbles: true }))],
    ["the person left the page", () => void window.dispatchEvent(new window.Event("pagehide"))],
    ["the person went back and forward", () => void window.dispatchEvent(new window.Event("popstate"))],
    ["the address changed", () => window.eval("location.hash = '#other'")],
    ["something covers it", () => { under = document.body; }],
    ["it moved", () => { at("menu").getBoundingClientRect = () => ({ left: 0, top: 40, width: 80, height: 40 }) as DOMRect; }],
    ["it was replaced by one like it", () => { box.innerHTML = renderToString(<Page />); under = at("menu"); }],
    ["it is switched off as the page starts", () => { offAtStart = true; }],
    ["ten seconds have gone by", () => wait(10_500)],
  ];
  it.each(drops)("is not pressed when %s", (_, happen) => {
    tap(at("menu"));
    happen();
    hydrate();
    wait(1000);
    expect(log).toEqual([]);
  });

  it("is not pressed when it says something else by then", () => {
    tap(at("menu"));
    hydrate();
    at("menu").setAttribute("aria-label", "Close menu");
    wait(1000);
    expect(log).toEqual([]);
  });
});
