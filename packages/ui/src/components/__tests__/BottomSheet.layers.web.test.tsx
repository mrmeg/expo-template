/**
 * Web tests for overlays and toasts opened over a `BottomSheet`.
 *
 * Uses a real jsdom document, `react-dom/client`, `react-native-web`, and the
 * real web builds of `@rn-primitives/*` through `overlayPrimitives/*.ts` so
 * Radix portals, sub-menus, `BottomSheet.Content`'s `<dialog>` layer host, and
 * `Notification`'s `WebPortal` are exercised against real DOM nodes.
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>");
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
for (const name of [
  "CSSStyleSheet",
  "CustomEvent",
  "DocumentFragment",
  "Element",
  "Event",
  "FocusEvent",
  "HTMLElement",
  "HTMLInputElement",
  "KeyboardEvent",
  "MouseEvent",
  "MutationObserver",
  "Node",
  "NodeFilter",
  "ShadowRoot",
]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
if (typeof globals.PointerEvent === "undefined") {
  globals.PointerEvent = dom.window.MouseEvent;
}
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globals.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
if (typeof dom.window.Element.prototype.scrollIntoView !== "function") {
  dom.window.Element.prototype.scrollIntoView = () => {};
}
if (typeof dom.window.HTMLElement.prototype.hasPointerCapture !== "function") {
  dom.window.HTMLElement.prototype.hasPointerCapture = () => false;
}
if (typeof dom.window.HTMLElement.prototype.releasePointerCapture !== "function") {
  dom.window.HTMLElement.prototype.releasePointerCapture = () => {};
}

/** Jest resolves the packages' native build; this reads the web build beside it. */
function mockWebPrimitive(
  name: "alert-dialog" | "dialog" | "dropdown-menu" | "popover" | "select" | "tooltip",
) {
  const path = require("node:path") as typeof import("node:path");
  const entry = require.resolve(`@rn-primitives/${name}`);
  return jest.requireActual(path.join(path.dirname(entry), `${name}.web.js`));
}

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("@rn-primitives/alert-dialog", () => mockWebPrimitive("alert-dialog"));
jest.mock("@rn-primitives/dialog", () => mockWebPrimitive("dialog"));
jest.mock("@rn-primitives/dropdown-menu", () => mockWebPrimitive("dropdown-menu"));
jest.mock("@rn-primitives/popover", () => mockWebPrimitive("popover"));
jest.mock("@rn-primitives/select", () => mockWebPrimitive("select"));
jest.mock("@rn-primitives/tooltip", () => mockWebPrimitive("tooltip"));
jest.mock("../overlayPrimitives/lazyPart", () => {
  const actual = jest.requireActual("../overlayPrimitives/lazyPart.tsx");
  const { createOverlayLoader } = jest.requireActual("../overlayPrimitives/overlayLoader.ts");
  const loader = createOverlayLoader(() =>
    Promise.resolve(jest.requireActual("../overlayPrimitives/engine.ts")),
  );
  return {
    ...actual,
    ...actual.createLazyOverlayHelpers(loader),
  };
});
jest.mock("../overlayPrimitives/alertDialog", () => jest.requireActual("../overlayPrimitives/alertDialog.ts"));
jest.mock("../overlayPrimitives/dialog", () => jest.requireActual("../overlayPrimitives/dialog.ts"));
jest.mock("../overlayPrimitives/dropdownMenu", () => jest.requireActual("../overlayPrimitives/dropdownMenu.ts"));
jest.mock("../overlayPrimitives/popover", () => jest.requireActual("../overlayPrimitives/popover.ts"));
jest.mock("../overlayPrimitives/select", () => jest.requireActual("../overlayPrimitives/select.ts"));
jest.mock("../overlayPrimitives/tooltip", () => jest.requireActual("../overlayPrimitives/tooltip.ts"));
jest.mock("../WebPortal", () => jest.requireActual("../WebPortal.tsx"));

jest.mock("@expo/ui/community/bottom-sheet", () => {
  const ReactMod = jest.requireActual("react") as typeof import("react");
  // Mirrors `@expo/ui`'s web `BottomSheetDialog`: mounts a `<dialog>` once
  // opened (with an overlay and panel child) and keeps it mounted after close.
  function FakeWebBottomSheet({
    index,
    children,
  }: {
    index: number;
    children?: React.ReactNode;
  }) {
    const open = index >= 0;
    const [mounted, setMounted] = ReactMod.useState(open);
    ReactMod.useEffect(() => {
      if (open) setMounted(true);
    }, [open]);
    if (!mounted) return null;
    return ReactMod.createElement(
      "dialog",
      { "data-expo-ui-bottom-sheet": "", open: open || undefined },
      ReactMod.createElement("div", { "data-testid": "expo-ui-bottom-sheet-overlay" }),
      ReactMod.createElement("div", { "data-expo-ui-bottom-sheet-panel": "" }, children),
    );
  }
  return { BottomSheet: FakeWebBottomSheet };
});

jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../../hooks/useWindowInsets", () => ({
  useWindowInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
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
        card: "#FFFFFF",
        foreground: "#0F172A",
        popover: "#FFFFFF",
        popoverForeground: "#0F172A",
        background: "#FFFFFF",
        border: "#E2E8F0",
        overlay: "rgba(0,0,0,0.5)",
        primary: "#18181B",
        primaryForeground: "#FAFAFA",
        secondary: "#F5F5F5",
        secondaryForeground: "#18181B",
        muted: "#F1F5F9",
        mutedForeground: "#64748B",
        accent: "#0F766E",
        destructive: "#DC2626",
        success: "#16A34A",
        warning: "#D97706",
        text: "#0F172A",
        textDim: "#64748B",
      },
    },
    getContrastingColor: (_bg: string, _light: string, dark: string) => dark,
    getShadowStyle: () => ({}),
    getFocusRingStyle: () => ({}),
  }),
}));

const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { renderToStaticMarkup } = require("react-dom/server") as typeof import("react-dom/server");
const { Text, View } = require("react-native") as typeof import("react-native");
const { preloadOverlays } = require("../overlayPrimitives/lazyPart") as typeof import("../overlayPrimitives/lazyPart");
const { BottomSheet } = require("../BottomSheet") as typeof import("../BottomSheet");
const {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} = require("../Dialog") as typeof import("../Dialog");
const {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} = require("../DropdownMenu") as typeof import("../DropdownMenu");
const { Popover, PopoverTrigger, PopoverContent } = require("../Popover") as typeof import("../Popover");
const { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } = require("../Select") as typeof import("../Select");
const { Tooltip, TooltipTrigger, TooltipContent } = require("../Tooltip") as typeof import("../Tooltip");
const { Notification } = require("../Notification") as typeof import("../Notification");
const { globalUIStore } = require("../../state/globalUIStore") as typeof import("../../state/globalUIStore");
const { notify } = require("../../state/notify") as typeof import("../../state/notify");

function findTextElement(text: string): HTMLElement | null {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node.textContent?.trim() === text) {
      return node.parentElement;
    }
  }
  return null;
}

function sheetPanelOf(dialog: Element): Element {
  const panel = dialog.querySelector("[data-expo-ui-bottom-sheet-panel]");
  if (!panel) throw new Error("Expected sheet panel inside dialog");
  return panel;
}

describe("BottomSheet web layers", () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot> | null = null;

  beforeAll(async () => {
    await preloadOverlays();
  });

  beforeEach(() => {
    globalUIStore.getState().hide();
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
    globalUIStore.getState().hide();
    document.body.innerHTML = "";
  });

  async function mount(element: React.ReactElement) {
    await act(async () => {
      root!.render(element);
    });
    await act(async () => {
      await Promise.resolve();
    });
  }

  it("portals Dialog and AlertDialog into the sheet dialog inside a sheet and into body outside", async () => {
    await mount(
      <View>
        <Dialog open onOpenChange={() => {}}>
          <DialogContent>
            <DialogTitle>Outside dialog</DialogTitle>
            <DialogDescription>Outside description</DialogDescription>
          </DialogContent>
        </Dialog>
        <AlertDialog open onOpenChange={() => {}}>
          <AlertDialogContent>
            <AlertDialogTitle>Outside alert</AlertDialogTitle>
            <AlertDialogDescription>Outside alert description</AlertDialogDescription>
          </AlertDialogContent>
        </AlertDialog>
        <BottomSheet open onOpenChange={() => {}}>
          <BottomSheet.Content>
            <Dialog open onOpenChange={() => {}}>
              <DialogContent>
                <DialogTitle>Inside dialog</DialogTitle>
                <DialogDescription>Inside description</DialogDescription>
              </DialogContent>
            </Dialog>
            <AlertDialog open onOpenChange={() => {}}>
              <AlertDialogContent>
                <AlertDialogTitle>Inside alert</AlertDialogTitle>
                <AlertDialogDescription>Inside alert description</AlertDialogDescription>
              </AlertDialogContent>
            </AlertDialog>
          </BottomSheet.Content>
        </BottomSheet>
      </View>,
    );

    const dialog = document.querySelector("dialog")!;
    const panel = sheetPanelOf(dialog);
    const insideDialog = findTextElement("Inside dialog");
    const insideAlert = findTextElement("Inside alert");
    const outsideDialog = findTextElement("Outside dialog");
    const outsideAlert = findTextElement("Outside alert");

    expect(insideDialog).toBeTruthy();
    expect(dialog.contains(insideDialog)).toBe(true);
    expect(panel.contains(insideDialog)).toBe(false);

    expect(insideAlert).toBeTruthy();
    expect(dialog.contains(insideAlert)).toBe(true);
    expect(panel.contains(insideAlert)).toBe(false);

    expect(outsideDialog).toBeTruthy();
    expect(outsideDialog!.closest("dialog")).toBeNull();

    expect(outsideAlert).toBeTruthy();
    expect(outsideAlert!.closest("dialog")).toBeNull();
  });

  it("portals Popover into the sheet dialog inside a sheet and into body outside", async () => {
    await mount(
      <View>
        <Popover>
          <PopoverTrigger testID="outside-popover-trigger">
            <Text>Outside trigger</Text>
          </PopoverTrigger>
          <PopoverContent>
            <Text>Outside popover</Text>
          </PopoverContent>
        </Popover>
        <BottomSheet open onOpenChange={() => {}}>
          <BottomSheet.Content>
            <Popover>
              <PopoverTrigger testID="inside-popover-trigger">
                <Text>Inside trigger</Text>
              </PopoverTrigger>
              <PopoverContent>
                <Text>Inside popover</Text>
              </PopoverContent>
            </Popover>
          </BottomSheet.Content>
        </BottomSheet>
      </View>,
    );

    await act(async () => {
      (document.querySelector("[data-testid=\"outside-popover-trigger\"]") as HTMLElement).click();
    });
    const outsideContent = findTextElement("Outside popover");
    expect(outsideContent).toBeTruthy();
    expect(outsideContent!.closest("dialog")).toBeNull();

    await act(async () => {
      (document.querySelector("[data-testid=\"inside-popover-trigger\"]") as HTMLElement).click();
    });
    const dialog = document.querySelector("dialog")!;
    const panel = sheetPanelOf(dialog);
    const insideContent = findTextElement("Inside popover");
    expect(insideContent).toBeTruthy();
    expect(dialog.contains(insideContent)).toBe(true);
    expect(panel.contains(insideContent)).toBe(false);
  });

  it("portals Select into the sheet dialog inside a sheet and into body outside", async () => {
    await mount(
      <View>
        <Select>
          <SelectTrigger testID="outside-select-trigger">
            <SelectValue placeholder="Outside select" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="a" label="Outside option" />
          </SelectContent>
        </Select>
        <BottomSheet open onOpenChange={() => {}}>
          <BottomSheet.Content>
            <Select>
              <SelectTrigger testID="inside-select-trigger">
                <SelectValue placeholder="Inside select" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="b" label="Inside option" />
              </SelectContent>
            </Select>
          </BottomSheet.Content>
        </BottomSheet>
      </View>,
    );

    const openSelect = async (testID: string) => {
      const trigger = document.querySelector(`[data-testid="${testID}"]`) as HTMLElement & {
        open?: () => void;
      };
      await act(async () => {
        trigger.open?.();
      });
      await act(async () => {
        await Promise.resolve();
      });
    };

    await openSelect("outside-select-trigger");
    const outsideOption = findTextElement("Outside option");
    expect(outsideOption).toBeTruthy();
    expect(outsideOption!.closest("dialog")).toBeNull();

    await openSelect("inside-select-trigger");
    const dialog = document.querySelector("dialog")!;
    const panel = sheetPanelOf(dialog);
    const insideOption = findTextElement("Inside option");
    expect(insideOption).toBeTruthy();
    expect(dialog.contains(insideOption)).toBe(true);
    expect(panel.contains(insideOption)).toBe(false);
  });

  it("portals DropdownMenu and its sub-menu into the sheet dialog inside a sheet and into body outside", async () => {
    await mount(
      <View>
        <DropdownMenu>
          <DropdownMenuTrigger testID="outside-menu-trigger">
            <Text>Outside menu</Text>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>
              <Text>Outside item</Text>
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger testID="outside-sub-trigger">
                <Text>Outside more</Text>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem>
                  <Text>Outside sub item</Text>
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
        <BottomSheet open onOpenChange={() => {}}>
          <BottomSheet.Content>
            <DropdownMenu>
              <DropdownMenuTrigger testID="inside-menu-trigger">
                <Text>Inside menu</Text>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem>
                  <Text>Inside item</Text>
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger testID="inside-sub-trigger">
                    <Text>Inside more</Text>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuItem>
                      <Text>Inside sub item</Text>
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuContent>
            </DropdownMenu>
          </BottomSheet.Content>
        </BottomSheet>
      </View>,
    );

    const openTrigger = async (testID: string) => {
      const trigger = document.querySelector(`[data-testid="${testID}"]`) as HTMLElement;
      await act(async () => {
        trigger.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
        trigger.click();
      });
      await act(async () => {
        await Promise.resolve();
      });
    };

    await openTrigger("outside-menu-trigger");
    const outsideItem = findTextElement("Outside item");
    expect(outsideItem).toBeTruthy();
    expect(outsideItem!.closest("dialog")).toBeNull();

    await openTrigger("outside-sub-trigger");
    const outsideSub = findTextElement("Outside sub item");
    expect(outsideSub).toBeTruthy();
    expect(outsideSub!.closest("dialog")).toBeNull();

    await openTrigger("inside-menu-trigger");
    const dialog = document.querySelector("dialog")!;
    const panel = sheetPanelOf(dialog);
    const insideItem = findTextElement("Inside item");
    expect(insideItem).toBeTruthy();
    expect(dialog.contains(insideItem)).toBe(true);
    expect(panel.contains(insideItem)).toBe(false);

    await openTrigger("inside-sub-trigger");
    const insideSub = findTextElement("Inside sub item");
    expect(insideSub).toBeTruthy();
    expect(dialog.contains(insideSub)).toBe(true);
    expect(panel.contains(insideSub)).toBe(false);
  });

  it("portals Tooltip into the sheet dialog inside a sheet and into body outside", async () => {
    await mount(
      <View>
        <Tooltip delayDuration={0}>
          <TooltipTrigger testID="outside-tooltip-trigger">
            <Text>Outside tip trigger</Text>
          </TooltipTrigger>
          <TooltipContent>
            <Text>Outside tip</Text>
          </TooltipContent>
        </Tooltip>
        <BottomSheet open onOpenChange={() => {}}>
          <BottomSheet.Content>
            <Tooltip delayDuration={0}>
              <TooltipTrigger testID="inside-tooltip-trigger">
                <Text>Inside tip trigger</Text>
              </TooltipTrigger>
              <TooltipContent>
                <Text>Inside tip</Text>
              </TooltipContent>
            </Tooltip>
          </BottomSheet.Content>
        </BottomSheet>
      </View>,
    );

    await act(async () => {
      (document.querySelector("[data-testid=\"outside-tooltip-trigger\"]") as HTMLElement).click();
    });
    const outsideTip = findTextElement("Outside tip");
    expect(outsideTip).toBeTruthy();
    expect(outsideTip!.closest("dialog")).toBeNull();

    await act(async () => {
      (document.querySelector("[data-testid=\"inside-tooltip-trigger\"]") as HTMLElement).click();
    });
    const dialog = document.querySelector("dialog")!;
    const panel = sheetPanelOf(dialog);
    const insideTip = findTextElement("Inside tip");
    expect(insideTip).toBeTruthy();
    expect(dialog.contains(insideTip)).toBe(true);
    expect(panel.contains(insideTip)).toBe(false);
  });

  it("moves a toast over the top open sheet and back without restarting its timer", async () => {
    jest.useFakeTimers();
    try {
      function Harness({ firstOpen, secondOpen }: { firstOpen: boolean; secondOpen: boolean }) {
        return (
          <View>
            <Notification />
            <BottomSheet open={firstOpen} onOpenChange={() => {}}>
              <BottomSheet.Content testID="first-sheet">
                <Text>First</Text>
              </BottomSheet.Content>
            </BottomSheet>
            <BottomSheet open={secondOpen} onOpenChange={() => {}}>
              <BottomSheet.Content testID="second-sheet">
                <Text>Second</Text>
              </BottomSheet.Content>
            </BottomSheet>
          </View>
        );
      }

      await mount(<Harness firstOpen secondOpen={false} />);
      const onAction = jest.fn();
      await act(async () => {
        notify.success("Saved", {
          duration: 3000,
          action: { label: "Undo", onPress: onAction },
        });
      });

      const firstDialog = document
        .querySelector("[data-testid=\"first-sheet\"]")!
        .closest("dialog")!;
      let toast = document.querySelector("[data-testid=\"ui-notification\"]")!;
      expect(toast).toBeTruthy();
      expect(firstDialog.contains(toast)).toBe(true);
      expect(sheetPanelOf(firstDialog).contains(toast)).toBe(false);

      // Advance 1.5s, then open a second sheet on top.
      await act(async () => {
        jest.advanceTimersByTime(1500);
      });
      await mount(<Harness firstOpen secondOpen />);
      const secondDialog = document
        .querySelector("[data-testid=\"second-sheet\"]")!
        .closest("dialog")!;
      toast = document.querySelector("[data-testid=\"ui-notification\"]")!;
      expect(toast).toBeTruthy();
      expect(secondDialog.contains(toast)).toBe(true);
      expect(firstDialog.contains(toast)).toBe(false);

      // Close the second sheet: toast returns to the first sheet.
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      await mount(<Harness firstOpen secondOpen={false} />);
      toast = document.querySelector("[data-testid=\"ui-notification\"]")!;
      expect(toast).toBeTruthy();
      expect(firstDialog.contains(toast)).toBe(true);

      // Close the first sheet: toast returns to the host outside any dialog,
      // and still dismisses after the remaining 1s (not a fresh 3s).
      await mount(<Harness firstOpen={false} secondOpen={false} />);
      toast = document.querySelector("[data-testid=\"ui-notification\"]")!;
      expect(toast).toBeTruthy();
      expect(toast.closest("dialog")).toBeNull();
      expect(host.contains(toast)).toBe(true);

      await act(async () => {
        jest.advanceTimersByTime(900);
      });
      expect(document.querySelector("[data-testid=\"ui-notification\"]")).toBeTruthy();

      await act(async () => {
        jest.advanceTimersByTime(200);
      });
      expect(document.querySelector("[data-testid=\"ui-notification\"]")).toBeNull();

      // Action button inside the sheet's toast is pressable.
      await mount(<Harness firstOpen secondOpen={false} />);
      await act(async () => {
        notify.info("Archived", {
          duration: 0,
          action: { label: "Undo", onPress: onAction },
        });
      });
      const undo = findTextElement("Undo")!;
      expect(firstDialog.contains(undo)).toBe(true);
      await act(async () => {
        undo.click();
      });
      expect(onAction).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("removes the layer container from the dialog when the sheet closes or unmounts", async () => {
    function Harness({ mounted, open }: { mounted: boolean; open: boolean }) {
      return (
        <View>
          {mounted && (
            <BottomSheet open={open} onOpenChange={() => {}}>
              <BottomSheet.Content>
                <Text>Body</Text>
              </BottomSheet.Content>
            </BottomSheet>
          )}
        </View>
      );
    }

    await mount(<Harness mounted open={false} />);
    expect(document.querySelector("[data-expo-ui-sheet-layers]")).toBeNull();

    await mount(<Harness mounted open />);
    const dialog = document.querySelector("dialog")!;
    const layerHost = dialog.querySelector("[data-expo-ui-sheet-layers]");
    expect(layerHost).toBeTruthy();
    expect(dialog.lastElementChild).toBe(layerHost);
    expect(sheetPanelOf(dialog).contains(layerHost)).toBe(false);

    // Closing keeps the dialog mounted (as @expo/ui does) but removes the layer container.
    await mount(<Harness mounted open={false} />);
    expect(document.querySelector("dialog")).toBe(dialog);
    expect(dialog.querySelector("[data-expo-ui-sheet-layers]")).toBeNull();

    // Reopening creates it again, and unmounting cleans it up.
    await mount(<Harness mounted open />);
    expect(dialog.querySelector("[data-expo-ui-sheet-layers]")).toBeTruthy();
    await mount(<Harness mounted={false} open />);
    expect(document.querySelector("[data-expo-ui-sheet-layers]")).toBeNull();
  });

  it("renders without touching document during SSR and portals once mounted on the client", async () => {
    const savedDocument = globals.document;
    globals.document = undefined;
    let html: string;
    try {
      html = renderToStaticMarkup(
        <View>
          <Notification />
          <BottomSheet open onOpenChange={() => {}}>
            <BottomSheet.Content>
              <Text>Server body</Text>
            </BottomSheet.Content>
          </BottomSheet>
        </View>,
      );
    } finally {
      globals.document = savedDocument;
    }
    expect(html).toContain("Server body");

    await mount(
      <View>
        <Notification />
        <BottomSheet open onOpenChange={() => {}}>
          <BottomSheet.Content>
            <Text>Client body</Text>
          </BottomSheet.Content>
        </BottomSheet>
      </View>,
    );
    await act(async () => {
      notify.info("Client toast", { duration: 0 });
    });
    const dialog = document.querySelector("dialog")!;
    expect(dialog.contains(document.querySelector("[data-testid=\"ui-notification\"]"))).toBe(true);
  });
});
