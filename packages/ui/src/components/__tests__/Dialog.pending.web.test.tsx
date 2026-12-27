/**
 * Web dialogs whose code has not arrived yet, and a change of screen that calls
 * `closeFloatingOverlays({ dialogs: true })`: the kit's own `Dialog` and lazy parts in
 * jsdom, with a loader that waits for the test.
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
// The lazy web parts; Jest would resolve the native ones.
jest.mock("../overlayPrimitives/dialog", () => jest.requireActual("../overlayPrimitives/dialog.ts"));
jest.mock("../overlayPrimitives/alertDialog", () => jest.requireActual("../overlayPrimitives/alertDialog.ts"));
// The real loader, whose chunk arrives when the test says so.
let mockArrive = () => {};
let mockSubscribe: (listener: () => void) => () => void;
jest.mock("../overlayPrimitives/overlayLoader", () => {
  const actual = jest.requireActual("../overlayPrimitives/overlayLoader");
  return {
    createOverlayLoader: () => {
      // Required: Jest cannot run the kit's `import()`.
      const loader = actual.createOverlayLoader(
        () => new Promise((resolve) => (mockArrive = () => resolve(jest.requireActual("../overlayPrimitives/engine")))),
      );
      mockSubscribe = loader.subscribe;
      return loader;
    },
  };
});
// The engine takes each primitive's web build; Jest would resolve the native one.
jest.mock("@rn-primitives/dialog", () => {
  const path = require("node:path") as typeof import("node:path");
  return jest.requireActual(path.join(path.dirname(require.resolve("@rn-primitives/dialog")), "dialog.web.js"));
});
jest.mock("@rn-primitives/alert-dialog", () => {
  const path = require("node:path") as typeof import("node:path");
  return jest.requireActual(path.join(path.dirname(require.resolve("@rn-primitives/alert-dialog")), "alert-dialog.web.js"));
});
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("../../lib/MotionView", () => jest.requireActual("../../lib/MotionView.tsx"));
jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../../hooks/useWindowInsets", () => ({ useWindowInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => children,
}));

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { AlertDialog, Dialog } = require("../Dialog") as typeof import("../Dialog");
const { closeFloatingOverlays } = require("../../lib/floatingOverlays") as typeof import("../../lib/floatingOverlays");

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

const show = (element: React.ReactNode) => act(async () => root.render(element));

const screenRef: { change: () => void } = { change: () => {} };
const heard = { controlled: jest.fn(), uncontrolled: jest.fn(), next: jest.fn() };

function Closer({ path }: { path: string }) {
  React.useEffect(() => closeFloatingOverlays({ dialogs: true }), [path]);
  return null;
}
function Named({ name, ...props }: { name: string } & Omit<React.ComponentProps<typeof Dialog>, "children">) {
  return (
    <Dialog {...props}>
      <Dialog.Content aria-describedby={undefined}>
        <Dialog.Title>{name}</Dialog.Title>
      </Dialog.Content>
    </Dialog>
  );
}
/** `next` stays mounted and closed on the first screen, and opens as the second one shows. */
function App() {
  const [path, setPath] = React.useState("/a");
  const [open, setOpen] = React.useState(true);
  React.useLayoutEffect(() => {
    screenRef.change = () => setPath("/b");
  }, []);
  return (
    <>
      <Closer path={path} />
      <Named
        name="Controlled"
        open={open}
        onOpenChange={(value) => {
          heard.controlled(value);
          setOpen(value);
        }}
      />
      <Named name="Uncontrolled" defaultOpen onOpenChange={heard.uncontrolled} />
      <AlertDialog open={path === "/b"} onOpenChange={heard.next}>
        <AlertDialog.Content>
          <AlertDialog.Title>Next screen</AlertDialog.Title>
          <AlertDialog.Description>Opened with it.</AlertDialog.Description>
        </AlertDialog.Content>
      </AlertDialog>
    </>
  );
}

beforeEach(() => Object.values(heard).forEach((mock) => mock.mockClear()));

function expectOnlyTheNext() {
  expect(document.body.textContent).toBe("Next screenOpened with it.");
  expect(heard.controlled.mock.calls).toEqual([[false]]);
  expect(heard.uncontrolled.mock.calls).toEqual([[false]]);
  expect(heard.next).not.toHaveBeenCalled();
}

// In this order: the chunk arrives once per file.
it("a change of screen before the chunk arrives closes the dialogs that wait for it, once each", async () => {
  await show(<App />);
  await act(async () => screenRef.change());
  expect(heard.controlled.mock.calls).toEqual([[false]]);
  expect(heard.uncontrolled.mock.calls).toEqual([[false]]);
  expect(heard.next).not.toHaveBeenCalled();
});

it("a chunk that arrives in the same update as the change of screen shows only the next screen's", async () => {
  await show(<App />);
  const unsubscribe = mockSubscribe(() => screenRef.change());
  await act(async () => mockArrive());
  await act(async () => new Promise<void>((done) => setTimeout(done, 20)));
  unsubscribe();
  expectOnlyTheNext();
});
