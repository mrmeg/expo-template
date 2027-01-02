/**
 * Web Drawer focus management and background `aria-hidden` tests.
 *
 * Uses a real jsdom document, `react-dom/client`, `react-native-web`, and the
 * real `@rn-primitives/portal` (`PortalHost`) so focus movement, Tab/Shift+Tab
 * wrapping, Escape dismissal, focus restoration, and `aria-hidden` toggling on
 * the page behind the drawer are exercised against real DOM nodes.
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>");
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
for (const name of ["Element", "HTMLElement", "Node", "NodeFilter", "KeyboardEvent", "FocusEvent", "ShadowRoot", "CSSStyleSheet"]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../../hooks/useDimensions", () => ({ useDimensions: () => ({ width: 1024, height: 768 }) }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        foreground: "#0F172A",
        surfaceSunken: "#FAFAFA",
        background: "#FFFFFF",
        border: "#E2E8F0",
        overlay: "rgba(0,0,0,0.5)",
        primary: "#18181B",
        text: "#0F172A",
      },
    },
    getShadowStyle: () => ({}),
    getFocusRingStyle: () => ({}),
  }),
}));

const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { Modal, Pressable, Text, TextInput, View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rn-primitives/portal") as typeof import("@rn-primitives/portal");
const { Drawer } = require("../Drawer") as typeof import("../Drawer");

function dispatchKeyDown(key: string, opts: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts });
  act(() => {
    document.dispatchEvent(event);
  });
  return event;
}

async function dispatchKeyUp(key: string) {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }));
  });
}

function focusNode(el: HTMLElement) {
  act(() => {
    el.focus();
  });
}

describe("Drawer web keyboard focus and aria-hidden", () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot> | null = null;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root!.unmount();
      });
      root = null;
    }
    document.body.innerHTML = "";
  });

  async function mount(element: React.ReactElement) {
    await act(async () => {
      root!.render(element);
    });
    // Flush the second commit from @rn-primitives/portal's PortalHost effect.
    await act(async () => {
      await Promise.resolve();
    });
  }

  it("moves focus into the drawer, traps Tab and Shift+Tab, hides the page behind, and restores focus on Escape", async () => {
    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <View>
          <View testID="page-content">
            <Pressable testID="bg-action" onPress={() => {}}>
              <Text>Background</Text>
            </Pressable>
            <View aria-hidden={true} testID="already-hidden">
              <Text>Decorative</Text>
            </View>
            <Drawer open={open} onOpenChange={setOpen}>
              <Drawer.Trigger>
                <Text>Open drawer</Text>
              </Drawer.Trigger>
              <Drawer.Content testID="drawer-panel">
                <Drawer.Body>
                  <Pressable testID="first-item" onPress={() => {}}>
                    <Text>First</Text>
                  </Pressable>
                  <Pressable testID="last-item" onPress={() => {}}>
                    <Text>Last</Text>
                  </Pressable>
                </Drawer.Body>
              </Drawer.Content>
            </Drawer>
          </View>
          <PortalHost />
        </View>
      );
    }

    await mount(<Harness />);

    const page = host.querySelector('[data-testid="page-content"]') as HTMLElement;
    const alreadyHidden = host.querySelector('[data-testid="already-hidden"]') as HTMLElement;
    const bgAction = host.querySelector('[data-testid="bg-action"]') as HTMLElement;
    const trigger = Array.from(host.querySelectorAll('[role="button"]')).find(
      (el) => el.textContent === "Open drawer",
    ) as HTMLElement;

    expect(trigger).toBeTruthy();
    focusNode(trigger);
    expect(document.activeElement).toBe(trigger);

    // Open the drawer via click on the trigger.
    await act(async () => {
      trigger.click();
    });
    await act(async () => {
      await Promise.resolve();
    });

    const panel = host.querySelector('[data-testid="drawer-panel"]') as HTMLElement;
    const first = host.querySelector('[data-testid="first-item"]') as HTMLElement;
    const last = host.querySelector('[data-testid="last-item"]') as HTMLElement;

    expect(panel).toBeTruthy();
    // Focus moved inside the drawer onto its first focusable control.
    expect(document.activeElement).toBe(first);

    // Background page is hidden from screen readers; panel is not.
    expect(page.getAttribute("aria-hidden")).toBe("true");
    expect(panel.getAttribute("aria-hidden")).toBeNull();

    // Shift+Tab on the first item wraps to the last item inside the drawer.
    const shiftTab = dispatchKeyDown("Tab", { shiftKey: true });
    expect(shiftTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    // Tab on the last item wraps back to the first item inside the drawer.
    const forwardTab = dispatchKeyDown("Tab");
    expect(forwardTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    // Focus attempting to enter the covered background page is pulled back into the drawer.
    focusNode(bgAction);
    expect(panel.contains(document.activeElement)).toBe(true);

    // Escape closes the drawer, restores aria-hidden, and returns focus to the trigger.
    dispatchKeyDown("Escape");
    await act(async () => {
      await Promise.resolve();
    });

    expect(page.getAttribute("aria-hidden")).toBeNull();
    // Pre-existing aria-hidden elements keep their attribute.
    expect(alreadyHidden.getAttribute("aria-hidden")).toBe("true");
    expect(document.activeElement).toBe(trigger);
  });

  it("leaves Escape to a sheet that opened over it, and takes it when the sheet was there first", async () => {
    const onOpenChange = jest.fn();
    const drawer = (open: boolean) => (
      <View>
        <Drawer open={open} onOpenChange={onOpenChange}>
          <Drawer.Content testID="drawer-panel">
            <Text>Menu</Text>
          </Drawer.Content>
        </Drawer>
        <PortalHost />
      </View>
    );
    // `BottomSheet` on web is a `<dialog>`; this one stands in for a sheet.
    const sheet = document.createElement("dialog");
    document.body.appendChild(sheet);

    await mount(drawer(true));
    sheet.setAttribute("open", "");
    const forSheet = dispatchKeyDown("Escape");
    expect(forSheet.defaultPrevented).toBe(false);
    expect(onOpenChange).not.toHaveBeenCalled();

    sheet.removeAttribute("open");
    dispatchKeyDown("Escape");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);

    await mount(drawer(false));
    sheet.setAttribute("open", "");
    await mount(drawer(true));
    dispatchKeyDown("Escape");
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it("leaves Escape to a React Native Modal opened from inside it", async () => {
    // The Modal is a `div`, not a `<dialog>`, and it closes on keyup: a drawer
    // that took the keydown closed too, and what was typed in the Modal was lost.
    const closed: string[] = [];
    function Harness() {
      const [open, setOpen] = React.useState(true);
      const [editing, setEditing] = React.useState(false);
      return (
        <View>
          <Drawer
            open={open}
            onOpenChange={(next: boolean) => {
              if (!next) closed.push("drawer");
              setOpen(next);
            }}
          >
            <Drawer.Content testID="drawer-panel">
              <Pressable testID="edit" onPress={() => setEditing(true)}>
                <Text>Edit</Text>
              </Pressable>
              <Modal
                visible={editing}
                onRequestClose={() => {
                  closed.push("modal");
                  setEditing(false);
                }}
              >
                <TextInput testID="field" defaultValue="" />
              </Modal>
            </Drawer.Content>
          </Drawer>
          <PortalHost />
        </View>
      );
    }
    await mount(<Harness />);
    await act(async () => {
      (document.querySelector("[data-testid=\"edit\"]") as HTMLElement).click();
    });
    const field = document.querySelector("[data-testid=\"field\"]") as HTMLElement;
    expect(field.closest("[aria-modal=\"true\"]")!.tagName).toBe("DIV");
    focusNode(field);

    expect(dispatchKeyDown("Escape").defaultPrevented).toBe(false);
    await dispatchKeyUp("Escape");
    expect(closed).toEqual(["modal"]);

    dispatchKeyDown("Escape");
    await dispatchKeyUp("Escape");
    expect(closed).toEqual(["modal", "drawer"]);
  });

  it("closes the drawer on top when two are open", async () => {
    const closed: string[] = [];
    const drawers = (first: boolean, second: boolean) => (
      <View>
        <Drawer open={first} onOpenChange={() => closed.push("first")}>
          <Drawer.Content testID="first-panel">
            <Text>Menu</Text>
          </Drawer.Content>
        </Drawer>
        <Drawer open={second} onOpenChange={() => closed.push("second")}>
          <Drawer.Content testID="second-panel">
            <Text>Filters</Text>
          </Drawer.Content>
        </Drawer>
        <PortalHost />
      </View>
    );
    await mount(drawers(true, false));
    await mount(drawers(true, true));
    // Each keeps its own place in the portal: the second does not replace the first.
    expect(document.body.textContent).toContain("Menu");
    expect(document.body.textContent).toContain("Filters");
    dispatchKeyDown("Escape");
    expect(closed).toEqual(["second"]);

    await mount(drawers(true, false));
    expect(document.body.textContent).toContain("Menu");
    dispatchKeyDown("Escape");
    expect(closed).toEqual(["second", "first"]);
  });

  it("closes on Escape inside a Modal that was open before it", async () => {
    const onOpenChange = jest.fn();
    const inModal = (open: boolean) => (
      <View>
        <Modal visible>
          <Drawer open={open} onOpenChange={onOpenChange}>
            <Drawer.Content testID="drawer-panel">
              <Text>Menu</Text>
            </Drawer.Content>
          </Drawer>
          <PortalHost />
        </Modal>
      </View>
    );
    await mount(inModal(true));
    dispatchKeyDown("Escape");
    expect(onOpenChange).toHaveBeenCalledTimes(1);

    await mount(inModal(false));
    await mount(inModal(true));
    dispatchKeyDown("Escape");
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it("focuses the drawer panel itself when it contains no tabbable controls and keeps Tab inside", async () => {
    await mount(
      <View>
        <View testID="page-content">
          <Pressable testID="bg-button" onPress={() => {}}>
            <Text>Outside</Text>
          </Pressable>
          <Drawer open onOpenChange={() => {}}>
            <Drawer.Content testID="empty-drawer">
              <Text>Read-only notice</Text>
            </Drawer.Content>
          </Drawer>
        </View>
        <PortalHost />
      </View>,
    );

    const panel = host.querySelector('[data-testid="empty-drawer"]') as HTMLElement;
    expect(document.activeElement).toBe(panel);

    const tab = dispatchKeyDown("Tab");
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(panel);
  });

  it("gives the focus to `returnFocusRef` over the element that had it", async () => {
    const ref = React.createRef<any>();
    const at = (open: boolean) => (
      <View>
        <Pressable ref={ref} testID="wanted"><Text>Filters</Text></Pressable>
        <Drawer open={open} returnFocusRef={ref}><Drawer.Content><Text>Panel</Text></Drawer.Content></Drawer>
        <PortalHost />
      </View>
    );
    await mount(at(false));
    await mount(at(true));
    expect(document.activeElement!.textContent).toContain("Panel");
    await mount(at(false));
    expect(document.activeElement).toBe(host.querySelector('[data-testid="wanted"]'));
  });

  it("does not throw if the trigger that opened the drawer is unmounted before close", async () => {
    function Harness({ showTrigger, open }: { showTrigger: boolean; open: boolean }) {
      return (
        <View>
          <View>
            {showTrigger && (
              <Pressable testID="opener" onPress={() => {}}>
                <Text>Open</Text>
              </Pressable>
            )}
            <Drawer open={open} onOpenChange={() => {}}>
              <Drawer.Content testID="drawer-panel">
                <Pressable testID="inside" onPress={() => {}}>
                  <Text>Inside</Text>
                </Pressable>
              </Drawer.Content>
            </Drawer>
          </View>
          <PortalHost />
        </View>
      );
    }

    await mount(<Harness showTrigger open={false} />);
    const opener = host.querySelector('[data-testid="opener"]') as HTMLElement;
    focusNode(opener);
    expect(document.activeElement).toBe(opener);

    await mount(<Harness showTrigger open />);
    expect(document.activeElement).toBe(host.querySelector('[data-testid="inside"]'));

    // Opener leaves the DOM while the drawer is open, then the drawer closes.
    await mount(<Harness showTrigger={false} open />);
    await expect(mount(<Harness showTrigger={false} open={false} />)).resolves.toBeUndefined();
  });

  it("does not steal focus from a nested portaled overlay mounted outside the hidden background", async () => {
    await mount(
      <View>
        <View testID="page-content">
          <Drawer open onOpenChange={() => {}}>
            <Drawer.Content testID="drawer-panel">
              <Pressable testID="drawer-btn" onPress={() => {}}>
                <Text>In drawer</Text>
              </Pressable>
            </Drawer.Content>
          </Drawer>
        </View>
        <PortalHost />
      </View>,
    );

    // Simulate a nested Dialog/Select portal appended to document.body after the drawer opened.
    const nestedPortal = document.createElement("div");
    const nestedButton = document.createElement("button");
    nestedButton.textContent = "Nested";
    nestedPortal.appendChild(nestedButton);
    document.body.appendChild(nestedPortal);

    focusNode(nestedButton);
    expect(document.activeElement).toBe(nestedButton);

    const tab = dispatchKeyDown("Tab");
    expect(tab.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(nestedButton);
  });

  it("traps nothing and hides nothing in rail variant", async () => {
    await mount(
      <View>
        <Drawer variant="rail" expanded>
          <Drawer.Content testID="rail-panel">
            <Pressable testID="rail-item" onPress={() => {}}>
              <Text>Nav</Text>
            </Pressable>
          </Drawer.Content>
        </Drawer>
        <View testID="main-pane">
          <Pressable testID="page-button" onPress={() => {}}>
            <Text>Main button</Text>
          </Pressable>
        </View>
      </View>,
    );

    const mainPane = host.querySelector('[data-testid="main-pane"]') as HTMLElement;
    const pageButton = host.querySelector('[data-testid="page-button"]') as HTMLElement;

    expect(mainPane.getAttribute("aria-hidden")).toBeNull();
    focusNode(pageButton);
    expect(document.activeElement).toBe(pageButton);

    const tab = dispatchKeyDown("Tab");
    expect(tab.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(pageButton);
  });
});
