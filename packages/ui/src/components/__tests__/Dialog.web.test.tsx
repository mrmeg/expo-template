/**
 * A web `Dialog` against a real jsdom document, `react-dom/client`,
 * `react-native-web`, Radix and the kit's overlay engine: what it says about its
 * description, and what happens to it when the screen changes.
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { url: "https://kit.test/" });
const globals = globalThis as unknown as Record<string, unknown>;
// jsdom has no layout, so no window height either.
Object.defineProperty(dom.window.document.documentElement, "clientHeight", { value: 600 });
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
jest.mock("../overlayPrimitives/dialog", () => jest.requireActual("../overlayPrimitives/engine").dialog);
jest.mock("../overlayPrimitives/alertDialog", () => jest.requireActual("../overlayPrimitives/engine").alertDialog);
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
let mockReducedMotion = true;
jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => mockReducedMotion }));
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
  mockReducedMotion = true;
});

const dialog = () => document.querySelector("[role=dialog]")!;
const show = (element: React.ReactNode) => act(async () => root.render(element));
const missing = () => warn.mock.calls.filter(([message]) => String(message).includes("Description"));

describe("a dialog's layer", () => {
  // `Dialog`'s overlay is `asChild` on web: its props land on its direct child,
  // so a wrapper there that ignores them loses the layer order.
  it.each([
    ["Dialog", Dialog, "50"],
    ["AlertDialog", AlertDialog, "52"],
  ] as const)("%s keeps its z-index, and lets presses through while it closes", async (_name, Kind, zIndex) => {
    const at = (open: boolean) => (
      <Kind open={open}>
        <Kind.Content aria-describedby={undefined}>
          <Kind.Title>Rename</Kind.Title>
        </Kind.Content>
      </Kind>
    );
    const layer = () => {
      let el = document.querySelector<HTMLElement>("[role=dialog],[role=alertdialog]");
      while (el && el.style.zIndex !== zIndex) el = el.parentElement;
      return el;
    };
    // Reduced motion closes at once: there is no closing state to look at.
    mockReducedMotion = false;
    await show(at(true));
    expect(layer()).not.toBeNull();
    // A close before the enter has started unmounts at once.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 150)));
    await show(at(false));
    expect(layer()!.style.pointerEvents || getComputedStyle(layer()!).pointerEvents).toBe("none");
  });
});

it("a dialog's card has its own height limit: Radix's element around it does not shrink", async () => {
  await show(
    <Dialog open>
      <Dialog.Content testID="card" aria-describedby={undefined} style={{ maxHeight: 200 }}>
        <Dialog.Title>Rename</Dialog.Title>
      </Dialog.Content>
    </Dialog>,
  );
  const card = () => document.querySelector<HTMLElement>("[data-testid=card]")!;
  expect(card().style.maxHeight).toBe("200px");
  await show(
    <Dialog open>
      <Dialog.Content testID="card" aria-describedby={undefined}>
        <Dialog.Title>Rename</Dialog.Title>
      </Dialog.Content>
    </Dialog>,
  );
  expect(card().style.maxHeight).toBe("510px");
});

describe("a dialog's description", () => {
  it("warns when it is neither there nor ruled out", async () => {
    await show(
      <Dialog open>
        <Dialog.Content>
          <Dialog.Title>Rename</Dialog.Title>
        </Dialog.Content>
      </Dialog>,
    );
    expect(missing()).toHaveLength(1);
  });

  it("`aria-describedby={undefined}` says there is none", async () => {
    await show(
      <Dialog open>
        <Dialog.Content aria-describedby={undefined}>
          <Dialog.Title>Rename</Dialog.Title>
        </Dialog.Content>
      </Dialog>,
    );
    expect(missing()).toEqual([]);
    expect(dialog().hasAttribute("aria-describedby")).toBe(false);
  });

  it("an id of the app's own reaches the dialog", async () => {
    await show(
      <Dialog open>
        <Dialog.Content aria-describedby="own" testID="card">
          <Dialog.Title>Rename</Dialog.Title>
          <p id="own">Everyone in the group sees the new name.</p>
        </Dialog.Content>
      </Dialog>,
    );
    expect(dialog().getAttribute("aria-describedby")).toBe("own");
    expect(document.querySelectorAll("[aria-describedby]")).toHaveLength(1);
  });

  it("a `Dialog.Description` is linked as before", async () => {
    await show(
      <Dialog open>
        <Dialog.Content>
          <Dialog.Title>Rename</Dialog.Title>
          <Dialog.Description>Everyone sees it.</Dialog.Description>
        </Dialog.Content>
      </Dialog>,
    );
    expect(missing()).toEqual([]);
    expect(document.getElementById(dialog().getAttribute("aria-describedby")!)?.textContent).toBe("Everyone sees it.");
  });
});

/** The app: `path` is the screen, `opens` a dialog that screen shows as it mounts. */
function App({ path, dialogs, onOpenChange, opens }: {
  path: string;
  dialogs?: boolean;
  onOpenChange: (open: boolean) => void;
  opens?: boolean;
}) {
  return (
    <>
      <Closer path={path} dialogs={dialogs} />
      <Dialog defaultOpen onOpenChange={onOpenChange}>
        <Dialog.Content>
          <Dialog.Title>First screen</Dialog.Title>
        </Dialog.Content>
      </Dialog>
      {opens ? (
        <AlertDialog defaultOpen>
          <AlertDialog.Content>
            <AlertDialog.Title>Second screen</AlertDialog.Title>
            <AlertDialog.Description>Opened with it.</AlertDialog.Description>
          </AlertDialog.Content>
        </AlertDialog>
      ) : null}
    </>
  );
}
function Closer({ path, dialogs }: { path: string; dialogs?: boolean }) {
  React.useEffect(() => closeFloatingOverlays({ dialogs }), [path, dialogs]);
  return null;
}

describe("a dialog open as the screen changes", () => {
  it("stays open by default: it can hold input", async () => {
    const onOpenChange = jest.fn();
    await show(<App path="/a" onOpenChange={onOpenChange} />);
    await show(<App path="/b" onOpenChange={onOpenChange} />);
    expect(document.body.textContent).toContain("First screen");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes with `dialogs`, and one the next screen opens stays", async () => {
    const onOpenChange = jest.fn();
    await show(<App dialogs path="/a" onOpenChange={onOpenChange} />);
    expect(document.body.textContent).toContain("First screen");
    await show(<App dialogs path="/b" onOpenChange={onOpenChange} opens />);
    expect(onOpenChange.mock.calls).toEqual([[false]]);
    expect(document.body.textContent).not.toContain("First screen");
    expect(document.body.textContent).toContain("Second screen");
  });

  it("tells an uncontrolled dialog's owner once when two things close it together", async () => {
    const onOpenChange = jest.fn();
    await show(<App path="/a" onOpenChange={onOpenChange} />);
    await act(async () => {
      closeFloatingOverlays({ dialogs: true });
      closeFloatingOverlays({ dialogs: true });
    });
    expect(onOpenChange.mock.calls).toEqual([[false]]);
  });

  it("tells the handler of the new screen's render, not the one before", async () => {
    const before = jest.fn();
    const after = jest.fn();
    const page = (path: string, onOpenChange: () => void) => (
      <>
        <Closer path={path} dialogs />
        <Dialog open onOpenChange={onOpenChange}>
          <Dialog.Content aria-describedby={undefined}>
            <Dialog.Title>Rename</Dialog.Title>
          </Dialog.Content>
        </Dialog>
      </>
    );
    await show(page("/a", before));
    await show(page("/b", after));
    expect(before).not.toHaveBeenCalled();
    expect(after.mock.calls).toEqual([[false]]);
  });

  it("an alert dialog closes too", async () => {
    await show(<App dialogs path="/a" onOpenChange={() => {}} opens />);
    await act(async () => closeFloatingOverlays({ dialogs: true }));
    expect(document.body.textContent).not.toContain("Second screen");
  });

  it("one whose app keeps `open` true stays", async () => {
    await show(
      <Dialog open onOpenChange={() => {}}>
        <Dialog.Content aria-describedby={undefined}>
          <Dialog.Title>Session ended</Dialog.Title>
        </Dialog.Content>
      </Dialog>,
    );
    await act(async () => closeFloatingOverlays({ dialogs: true }));
    expect(document.body.textContent).toContain("Session ended");
  });
});

describe("the focus after a dialog the app opens without a `Trigger`", () => {
  const kinds = [["Dialog", Dialog], ["AlertDialog", AlertDialog]] as const;
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

  it.each(kinds)("%s: goes back to the button that had it, also past a field with `autoFocus`", async (_name, Kind) => {
    const at = (open: boolean) => (
      <>
        <button id="opener">Rename</button>
        <Kind open={open}>
          <Kind.Content aria-describedby={undefined}>
            <Kind.Title>Rename</Kind.Title>
            <input id="name" autoFocus />
          </Kind.Content>
        </Kind>
      </>
    );
    await show(at(false));
    document.getElementById("opener")!.focus();
    await show(at(true));
    await settle();
    expect(document.activeElement!.id).toBe("name");
    await show(at(false));
    await settle();
    expect(document.activeElement!.id).toBe("opener");
  });

  it.each(kinds)("%s: goes to `returnFocusRef`, for a browser that does not focus a clicked button", async (_name, Kind) => {
    const ref = React.createRef<HTMLButtonElement>();
    const at = (open: boolean) => (
      <>
        <button id="opener" ref={ref}>Rename</button>
        <Kind open={open} returnFocusRef={ref}>
          <Kind.Content aria-describedby={undefined}><Kind.Title>Rename</Kind.Title></Kind.Content>
        </Kind>
      </>
    );
    await show(at(false));
    await show(at(true));
    await settle();
    await show(at(false));
    await settle();
    expect(document.activeElement!.id).toBe("opener");
  });

  it.each([true, false])("goes back past a dialog that closed as this one opened, to what opened that (reduced motion: %s)", async (reduced) => {
    mockReducedMotion = reduced;
    const at = (open: "a" | "b" | null) => (
      <>
        <button id="opener">Edit</button>
        {(["a", "b"] as const).map((name) => (
          <Dialog key={name} open={open === name}>
            <Dialog.Content aria-describedby={undefined}><Dialog.Title>{name}</Dialog.Title><button id={`in-${name}`}>Next</button></Dialog.Content>
          </Dialog>
        ))}
      </>
    );
    await show(at(null));
    document.getElementById("opener")!.focus();
    await show(at("a"));
    await settle();
    expect(document.activeElement!.id).toBe("in-a");
    await show(at("b"));
    await settle();
    expect(document.activeElement!.id).toBe("in-b");
    await show(at(null));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(document.activeElement!.id).toBe("opener");
  });

  it("does not go to what opened an earlier dialog, from a button in a panel that is gone", async () => {
    const at = (open: "a" | "b" | null, panel = false) => (
      <>
        <button id="opener">Edit</button>
        {panel && <div role="dialog"><button id="in-panel">Rename</button></div>}
        {(["a", "b"] as const).map((name) => (
          <Dialog key={name} open={open === name}>
            <Dialog.Content aria-describedby={undefined}><Dialog.Title>{name}</Dialog.Title></Dialog.Content>
          </Dialog>
        ))}
      </>
    );
    await show(at(null));
    document.getElementById("opener")!.focus();
    await show(at("a"));
    await settle();
    await show(at(null, true));
    await settle();
    document.getElementById("in-panel")!.focus();
    await show(at("b", true));
    await settle();
    await show(at("b"));
    await show(at(null));
    await settle();
    expect(document.activeElement!.id).toBe("");
  });

  it("goes to the trigger of a menu whose item opened it", async () => {
    const at = (open: boolean) => (
      <>
        <button id="menu-trigger">More</button>
        {!open && <div role="menu" aria-labelledby="menu-trigger"><button id="item">Rename</button></div>}
        <Dialog open={open}><Dialog.Content aria-describedby={undefined}><Dialog.Title>Rename</Dialog.Title></Dialog.Content></Dialog>
      </>
    );
    const menuStays = (
      <>
        <button id="menu-trigger">More</button>
        <div role="menu" aria-labelledby="menu-trigger"><button id="item">Rename</button></div>
        <Dialog open><Dialog.Content aria-describedby={undefined}><Dialog.Title>Rename</Dialog.Title></Dialog.Content></Dialog>
      </>
    );
    await show(at(false));
    document.getElementById("item")!.focus();
    await show(menuStays);
    await settle();
    await show(at(true));
    await show(
      <>
        <button id="menu-trigger">More</button>
        <Dialog open={false}><Dialog.Content aria-describedby={undefined}><Dialog.Title>Rename</Dialog.Title></Dialog.Content></Dialog>
      </>,
    );
    await settle();
    expect(document.activeElement!.id).toBe("menu-trigger");
  });

  it("stays where the app's own `onCloseAutoFocus` puts it", async () => {
    const onCloseAutoFocus = (event: Event) => {
      event.preventDefault();
      document.getElementById("other")!.focus();
    };
    const at = (open: boolean) => (
      <>
        <button id="opener">Rename</button>
        <button id="other">Other</button>
        <Dialog open={open}>
          <Dialog.Content aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}><Dialog.Title>Rename</Dialog.Title></Dialog.Content>
        </Dialog>
      </>
    );
    await show(at(false));
    document.getElementById("opener")!.focus();
    await show(at(true));
    await settle();
    await show(at(false));
    await settle();
    expect(document.activeElement!.id).toBe("other");
  });
});
