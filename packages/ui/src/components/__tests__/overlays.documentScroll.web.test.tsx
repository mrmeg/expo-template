/**
 * The kit's overlays under web document scrolling, and without it.
 *
 * Opted in (`WebDocumentScrollContext` true, as `UIProvider webDocumentScroll`
 * provides it), an overlay covers the window (`position: fixed`), holds the
 * page while open where it owns the lock (Drawer), and its content is not the
 * page: a `Screen scroll` inside keeps its own ScrollView. A `Screen scroll`
 * beside a docked Drawer is still the page.
 *
 * Not opted in, nothing changes: the layer is `absoluteFill`, nothing locks,
 * and `Screen scroll` is a ScrollView everywhere.
 */
import "./forceWebPlatform";
import "@/test/mockTheme";

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { AlertDialog, AlertDialogContent, Dialog, DialogContent } from "../Dialog";
import { BottomSheet } from "../BottomSheet";
import { Drawer } from "../Drawer";
import { MediaViewer, type MediaViewerItem } from "../MediaViewer";
import { Popover } from "../Popover";
import { Screen } from "../Screen";
import { WebDocumentScrollContext } from "../../state/webDocumentScroll";

// Every `useWebDocumentScrollLock(active)` call, in order. A plain array: the
// jest config's `restoreMocks` would wipe a jest.fn implementation.
const lockCalls: boolean[] = [];
jest.mock("../../lib/webDocumentScroll", () => ({
  ...jest.requireActual("../../lib/webDocumentScroll"),
  useWebDocumentScrollLock: (active: boolean) => {
    lockCalls.push(active);
  },
}));
jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../../hooks/useDimensions", () => ({ useDimensions: () => ({ width: 1024, height: 768 }) }));
// Portals render their children in place so the overlay content is queryable.
jest.mock("@rn-primitives/portal", () => ({
  Portal: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PortalHost: () => null,
}));
jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("@expo/ui/community/bottom-sheet", () => {
  const { View: MockView } = jest.requireActual("react-native");
  return {
    BottomSheet: ({ children }: { children: React.ReactNode }) => <MockView testID="sheet">{children}</MockView>,
  };
});
// MediaViewer's media and browser APIs, as MediaViewer.web.test.tsx mocks them.
jest.mock("expo-video", () => require("@/test/mocks/expoVideo"));
jest.mock("expo-image", () => {
  const { View: MockView } = jest.requireActual("react-native");
  return { Image: (props: Record<string, unknown>) => <MockView {...props} testID="expo-image" /> };
});
jest.mock("../../lib/webFullscreen", () => ({
  supportsElementFullscreen: () => false,
  getFullscreenElement: () => null,
  enterElementFullscreen: () => {},
  exitElementFullscreen: () => {},
  subscribeFullscreenChange: () => () => {},
}));
jest.mock("../../lib/webZoomEvents", () => ({ attachZoomEvents: () => () => {} }));
jest.mock("@rn-primitives/popover", () => {
  const { View: MockView } = jest.requireActual("react-native");
  const Pass = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return {
    Root: Pass,
    Trigger: Pass,
    Portal: Pass,
    Overlay: Pass,
    Close: Pass,
    Content: ({ children, style }: { children?: React.ReactNode; style?: unknown }) => <MockView style={style}>{children}</MockView>,
    useRootContext: () => ({ open: true, onOpenChange: () => {}, triggerPosition: { pageX: 0, pageY: 0, width: 10, height: 10 }, contentLayout: { width: 200, height: 100 } }),
  };
});

beforeEach(() => {
  lockCalls.length = 0;
});

/** A `Screen scroll` an app might put inside an overlay. */
const inner = (
  <Screen scroll edges={[]} testID="inner">
    <Text>inside</Text>
  </Screen>
);

/** True when the Screen rendered a ScrollView (its own scroller), not the document's page. */
function ownsScrollView(testID: string): boolean {
  const node = screen.getByTestId(testID);
  return node.props.dataSet === undefined && node.props.contentContainerStyle !== undefined;
}

/** Host views whose style puts them at `position: fixed` (every render is wrapped in one View, so `root` spans it all). */
function fixedLayers(): number {
  const root = screen.root!;
  return [root, ...root.queryAll(() => true)].filter(
    (node) => StyleSheet.flatten(node?.props.style as never)?.position === ("fixed" as never),
  ).length;
}

function plain(element: React.ReactElement) {
  return render(<View>{element}</View>);
}

function optedIn(element: React.ReactElement) {
  return plain(<WebDocumentScrollContext.Provider value>{element}</WebDocumentScrollContext.Provider>);
}

const overlays: Array<{
  name: string;
  element: React.ReactElement;
  /** The overlay pins its layer to the viewport itself. */
  fixed: boolean;
  /** The overlay holds the page with the kit's lock (Radix's dialogs bring their own). */
  locks: boolean;
}> = [
  {
    name: "Drawer (overlay)",
    element: (
      <Drawer open onOpenChange={() => {}}>
        <Drawer.Content>{inner}</Drawer.Content>
      </Drawer>
    ),
    fixed: true,
    locks: true,
  },
  {
    name: "Dialog",
    element: (
      <Dialog open onOpenChange={() => {}}>
        <DialogContent>{inner}</DialogContent>
      </Dialog>
    ),
    fixed: true,
    locks: false,
  },
  {
    name: "AlertDialog",
    element: (
      <AlertDialog open onOpenChange={() => {}}>
        <AlertDialogContent>{inner}</AlertDialogContent>
      </AlertDialog>
    ),
    fixed: true,
    locks: false,
  },
  {
    name: "BottomSheet",
    element: (
      <BottomSheet open onOpenChange={() => {}}>
        <BottomSheet.Content>{inner}</BottomSheet.Content>
      </BottomSheet>
    ),
    fixed: false,
    locks: false,
  },
  {
    name: "Popover",
    element: (
      // Uncontrolled; the mocked root context above reports it open.
      <Popover>
        <Popover.Content>{inner}</Popover.Content>
      </Popover>
    ),
    fixed: false,
    locks: false,
  },
];

describe.each(overlays)("$name under web document scrolling", ({ element, fixed, locks }) => {
  it("opted in: covers the window, holds the page, and its content is not the page", async () => {
    await optedIn(element);
    expect(ownsScrollView("inner")).toBe(true);
    if (fixed) expect(fixedLayers()).toBeGreaterThan(0);
    if (locks) expect(lockCalls.at(-1)).toBe(true);
  });

  it("not opted in: nothing changes", async () => {
    await plain(element);
    expect(ownsScrollView("inner")).toBe(true);
    expect(fixedLayers()).toBe(0);
    expect(lockCalls.every((active) => active === false)).toBe(true);
  });
});

describe("a docked Drawer under web document scrolling", () => {
  const shell = (
    <View>
      <Drawer variant="rail" expanded>
        <Drawer.Content>{inner}</Drawer.Content>
      </Drawer>
      <Screen scroll edges={[]} testID="pane">
        <Text>page</Text>
      </Screen>
    </View>
  );

  it("opted in: the rail's content keeps its scroller, the pane beside it is the page", async () => {
    await optedIn(shell);
    expect(ownsScrollView("inner")).toBe(true);
    expect(screen.getByTestId("pane").props.dataSet).toEqual({ documentScrollPage: "true" });
    expect(fixedLayers()).toBe(0);
  });

  it("not opted in: both are ScrollViews", async () => {
    await plain(shell);
    expect(ownsScrollView("inner")).toBe(true);
    expect(ownsScrollView("pane")).toBe(true);
  });
});

// Safari on iPhone tints its bar areas from the outermost fixed element at the
// window's edge, reading its colour when it appears: opted in, the dim is the
// fixed layer's own background from the first render, and the layer fades.
describe("the overlay Drawer's dim under web document scrolling", () => {
  const overlay = "var(--c-overlay)"; // web theme colours are CSS variables
  const drawer = (
    <Drawer open onOpenChange={() => {}}>
      <Drawer.Content>{inner}</Drawer.Content>
    </Drawer>
  );
  const styleOf = (node: { props: { style?: unknown } } | null) =>
    StyleSheet.flatten(node?.props.style as never) as Record<string, unknown>;
  const layer = () => {
    const root = screen.root!;
    return [root, ...root.queryAll(() => true)].find((node) => styleOf(node)?.position === "fixed") ?? null;
  };
  const backdrop = () => screen.getByLabelText("Close drawer", { includeHiddenElements: true }).parent;

  it("opted in: the fixed layer carries the dim from its first render, the backdrop inside is clear", async () => {
    await optedIn(drawer);
    expect(styleOf(layer())).toMatchObject({ backgroundColor: overlay, opacity: expect.any(Number) });
    expect(styleOf(backdrop()).backgroundColor).toBeUndefined();
  });

  it("not opted in: the backdrop carries the dim, as before", async () => {
    await plain(drawer);
    expect(layer()).toBeNull();
    expect(styleOf(backdrop())).toMatchObject({ backgroundColor: overlay, opacity: expect.any(Number) });
  });
});

// MediaViewer is a react-native Modal, not a portal: it takes the kit's lock itself.
describe("MediaViewer under web document scrolling", () => {
  const items: MediaViewerItem[] = [{ type: "image", key: "a", source: "https://example.com/a.jpg", alt: "A" }];
  const viewer = (visible: boolean) => <MediaViewer items={items} visible={visible} onClose={() => {}} />;
  const optedInTree = (visible: boolean) => (
    <View>
      <WebDocumentScrollContext.Provider value>{viewer(visible)}</WebDocumentScrollContext.Provider>
    </View>
  );

  it("opted in: holds the page while open and lets go when it closes", async () => {
    const view = await render(optedInTree(true));
    expect(lockCalls.at(-1)).toBe(true);
    await view.rerender(optedInTree(false));
    expect(lockCalls.at(-1)).toBe(false);
  });

  it("not opted in: never locks", async () => {
    const view = await plain(viewer(true));
    await view.rerender(<View>{viewer(false)}</View>);
    expect(lockCalls.length).toBeGreaterThan(0);
    expect(lockCalls.every((active) => active === false)).toBe(true);
  });
});
