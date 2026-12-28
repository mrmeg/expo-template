/**
 * Drawer component tests
 *
 * Covers the overlay (modal) variant's open/close wiring plus the rail variant:
 * a docked, always-mounted collapsible sidebar that never unmounts when
 * collapsed and floats over content when expanded.
 */

import React from "react";
import { Animated, BackHandler, PanResponder, Platform, StyleSheet, Text } from "react-native";
import type { GestureResponderEvent, PanResponderCallbacks, PanResponderGestureState } from "react-native";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { Drawer, useDrawerClose } from "../Drawer";
import { configureExpoUiI18n } from "../../lib/i18n";

let mockReduceMotion = false;
jest.mock("../../hooks/useReduceMotion", () => ({
  useReducedMotion: () => mockReduceMotion,
}));

// The Drawer drives open/close (overlay) and width (rail) through Animated,
// whose timers would otherwise resolve after a test ends — firing setState on a
// torn-down tree and corrupting the next test's render. Stub timing/spring/
// parallel to settle synchronously (jumping each value straight to its target)
// so nothing animates across the test boundary. Animated.Value is left intact.
// Each timing/spring call is recorded so the reduced-motion tests can read its
// kind, target and duration. A plain array, not `jest.fn`: the jest config's
// `restoreMocks` would wipe a mock implementation installed in `beforeAll`.
const realAnimated = {
  timing: Animated.timing,
  spring: Animated.spring,
  parallel: Animated.parallel,
};

type AnimationCall = { kind: "timing" | "spring"; toValue: unknown; duration: unknown };
const animationCalls: AnimationCall[] = [];

beforeEach(() => {
  animationCalls.length = 0;
  mockReduceMotion = false;
});

beforeAll(() => {
  const settleSync = (kind: AnimationCall["kind"]) => (
    value: Animated.Value,
    config: { toValue?: unknown; duration?: unknown },
  ) => {
    animationCalls.push({ kind, toValue: config?.toValue, duration: config?.duration });
    return {
      start: (cb?: (result: { finished: boolean }) => void) => {
        if (typeof config?.toValue === "number") {
          value.setValue(config.toValue);
        }
        cb?.({ finished: true });
      },
      stop: () => {},
      reset: () => {},
    };
  };
  (Animated as unknown as { timing: unknown }).timing = settleSync("timing");
  (Animated as unknown as { spring: unknown }).spring = settleSync("spring");
  (Animated as unknown as { parallel: unknown }).parallel = (
    animations: Array<{ start?: () => void }>
  ) => ({
    start: (cb?: (result: { finished: boolean }) => void) => {
      animations.forEach((a) => a?.start?.());
      cb?.({ finished: true });
    },
    stop: () => {},
  });
});

afterAll(() => {
  (Animated as unknown as { timing: unknown }).timing = realAnimated.timing;
  (Animated as unknown as { spring: unknown }).spring = realAnimated.spring;
  (Animated as unknown as { parallel: unknown }).parallel = realAnimated.parallel;
});

// Mock useTheme — must expose getShadowStyle, which the rail uses for elevation.
// `surfaceSunken` is the chrome tier both drawer surfaces paint; keep it
// distinct from `background` so the tier assertion below is meaningful.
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
      },
    },
    getShadowStyle: () => ({}),
  }),
}));

// useDimensions runs a web-only window.addEventListener effect that the
// jest-expo environment can't satisfy; the Drawer only needs a width number.
jest.mock("../../hooks/useDimensions", () => ({
  useDimensions: () => ({ width: 1024, height: 768 }),
}));

// Portal/overlay wrappers render children inline so overlay content is queryable.
jest.mock("@rn-primitives/portal", () => ({
  Portal: ({ children }: any) => <>{children}</>,
}));

jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: any) => <>{children}</>,
}));

function findRenderedStyle(node: any, predicate: (style: any) => boolean): any {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findRenderedStyle(child, predicate);
      if (found) return found;
    }
    return undefined;
  }
  if (!node || typeof node === "string") {
    return undefined;
  }

  const style = StyleSheet.flatten(node.props?.style);
  if (style && predicate(style)) {
    return style;
  }

  return findRenderedStyle(node.children, predicate);
}

describe("a drawer that keeps its own state", () => {
  it("reports each opening and closing once, and nothing on mount", async () => {
    const onOpenChange = jest.fn();
    await render(
      <Drawer onOpenChange={onOpenChange}>
        <Drawer.Trigger>
          <Text>Open</Text>
        </Drawer.Trigger>
        <Drawer.Content>
          <Drawer.Close>
            <Text>Done</Text>
          </Drawer.Close>
        </Drawer.Content>
      </Drawer>
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Open"));
    expect(onOpenChange.mock.calls).toEqual([[true]]);
    await fireEvent.press(screen.getByText("Done"));
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it("reports a rail's width", async () => {
    const onExpandedChange = jest.fn();
    await render(
      <Drawer variant="rail" onExpandedChange={onExpandedChange}>
        <Drawer.Content>
          <Drawer.ToggleCollapse>
            <Text>Widen</Text>
          </Drawer.ToggleCollapse>
        </Drawer.Content>
      </Drawer>
    );
    expect(onExpandedChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button"));
    expect(onExpandedChange.mock.calls).toEqual([[true]]);
  });
});

describe("Drawer overlay variant", () => {
  it("opens via the trigger", async () => {
    const onOpenChange = jest.fn();
    await render(
      <Drawer open={false} onOpenChange={onOpenChange}>
        <Drawer.Trigger>
          <Text>Open</Text>
        </Drawer.Trigger>
        <Drawer.Content>
          <Drawer.Body>
            <Text>Body</Text>
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    );

    fireEvent.press(screen.getByRole("button"));
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("renders its content while open and closes via the Close button", async () => {
    const onOpenChange = jest.fn();
    await render(
      <Drawer open onOpenChange={onOpenChange}>
        <Drawer.Content>
          <Drawer.Body>
            <Text>Menu body</Text>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close>
              <Text>Close</Text>
            </Drawer.Close>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    );

    // Visible while open
    expect(screen.getByText("Menu body")).toBeTruthy();

    fireEvent.press(screen.getByText("Close"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("closes when the backdrop is pressed", async () => {
    const onOpenChange = jest.fn();
    await render(
      <Drawer open onOpenChange={onOpenChange}>
        <Drawer.Content>
          <Drawer.Body>
            <Text>Menu body</Text>
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    );

    // The backdrop sits inside a fade-in Animated.View that starts at opacity 0,
    // so it's "hidden" to default queries — include hidden elements to reach it.
    fireEvent.press(screen.getByLabelText("Close drawer", { includeHiddenElements: true }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("paints the panel on the sunken chrome tier, not the content background", async () => {
    const { toJSON } = await render(
      <Drawer open onOpenChange={jest.fn()}>
        <Drawer.Content>
          <Drawer.Body>
            <Text>Menu body</Text>
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    );

    const panel = findRenderedStyle(
      toJSON(),
      (style) => style?.backgroundColor === "#FAFAFA" && style?.position === "absolute"
    );
    expect(panel).toBeTruthy();
  });
});

describe("Drawer dismiss keys", () => {
  const overlay = (open: boolean, onOpenChange: (open: boolean) => void) => (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Body>
          <Text>Menu body</Text>
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  );

  function withPlatform(os: typeof Platform.OS, run: () => Promise<void>) {
    const originalOS = Platform.OS;
    Platform.OS = os;
    return run().finally(() => {
      Platform.OS = originalOS;
    });
  }

  it("closes on Android Back while open, and keeps Back from leaving the screen", async () => {
    await withPlatform("android", async () => {
      const remove = jest.fn();
      type BackListener = Parameters<typeof BackHandler.addEventListener>[1];
      const listeners: BackListener[] = [];
      const addEventListener = jest
        .spyOn(BackHandler, "addEventListener")
        .mockImplementation((_event, handler) => {
          listeners.push(handler);
          return { remove };
        });
      const onOpenChange = jest.fn();

      const { rerender } = await render(overlay(false, onOpenChange));
      // A closed drawer leaves Back to the navigator.
      expect(addEventListener).not.toHaveBeenCalled();

      await rerender(overlay(true, onOpenChange));
      expect(listeners).toHaveLength(1);

      let handled: boolean | null | undefined;
      await act(async () => {
        handled = listeners[0]({} as Parameters<BackListener>[0]);
      });
      expect(handled).toBe(true);
      expect(onOpenChange).toHaveBeenCalledWith(false);

      await rerender(overlay(false, onOpenChange));
      expect(remove).toHaveBeenCalledTimes(1);
    });
  });

  it("does not listen for Back on iOS", async () => {
    const addEventListener = jest.spyOn(BackHandler, "addEventListener");
    await render(overlay(true, jest.fn()));
    expect(addEventListener).not.toHaveBeenCalled();
  });

  describe("on web", () => {
    type KeyListener = (event: { key: string; defaultPrevented: boolean; preventDefault: () => void }) => void;
    const keyListeners = new Set<KeyListener>();
    const globalWithDocument = globalThis as { document?: unknown };
    let originalDocument: unknown;

    // Installed for the whole block, not per test: the library unmounts the
    // tree after each test's own hooks, and that unmount removes the listener.
    beforeAll(() => {
      originalDocument = globalWithDocument.document;
      globalWithDocument.document = {
        addEventListener: (type: string, listener: KeyListener) => {
          if (type === "keydown") keyListeners.add(listener);
        },
        removeEventListener: (type: string, listener: KeyListener) => {
          if (type === "keydown") keyListeners.delete(listener);
        },
      };
    });

    afterAll(() => {
      globalWithDocument.document = originalDocument;
    });

    const press = async (key: string, defaultPrevented = false) => {
      const event = { key, defaultPrevented, preventDefault: jest.fn() };
      await act(async () => {
        for (const listener of keyListeners) listener(event);
      });
      return event;
    };

    it("closes on Escape while open and stops listening once closed", async () => {
      await withPlatform("web", async () => {
        const onOpenChange = jest.fn();
        const { rerender } = await render(overlay(true, onOpenChange));
        expect(keyListeners.size).toBe(1);

        const event = await press("Escape");
        expect(onOpenChange).toHaveBeenCalledWith(false);
        expect(event.preventDefault).toHaveBeenCalled();

        await rerender(overlay(false, onOpenChange));
        expect(keyListeners.size).toBe(0);
      });
    });

    it("ignores other keys, and an Escape a layer inside the drawer already handled", async () => {
      await withPlatform("web", async () => {
        const onOpenChange = jest.fn();
        await render(overlay(true, onOpenChange));

        await press("Enter");
        await press("Escape", true);
        expect(onOpenChange).not.toHaveBeenCalled();
      });
    });

    it("leaves the docked rail alone: it is not a modal", async () => {
      await withPlatform("web", async () => {
        await render(
          <Drawer variant="rail" expanded>
            <Drawer.Content>
              <Drawer.Body>
                <Text>Home</Text>
              </Drawer.Body>
            </Drawer.Content>
          </Drawer>
        );
        expect(keyListeners.size).toBe(0);
      });
    });
  });
});

describe("Drawer rail variant", () => {
  it("lays out a brand icon and title with a trailing collapse action", async () => {
    const onExpandedChange = jest.fn();
    const { toJSON } = await render(
      <Drawer
        variant="rail"
        expanded
        onExpandedChange={onExpandedChange}
      >
        <Drawer.Content>
          <Drawer.Header
            testID="drawer-header"
            icon={<Text>Brand icon</Text>}
            title="Acme"
            action={
              <Drawer.ToggleCollapse>
                <Text>Sidebar icon</Text>
              </Drawer.ToggleCollapse>
            }
          />
        </Drawer.Content>
      </Drawer>
    );

    expect(screen.getByText("Brand icon")).toBeTruthy();
    expect(screen.getByText("Acme")).toBeTruthy();
    expect(screen.getByText("Sidebar icon")).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId("drawer-header").props.style)
    ).toMatchObject({
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      overflow: "hidden",
    });
    const structuredRowStyle = findRenderedStyle(
      toJSON(),
      (style) => style.width === 208
    );
    expect(structuredRowStyle).toMatchObject({
      width: 208,
      flexShrink: 0,
    });

    fireEvent.press(screen.getByLabelText("Collapse sidebar"));
    expect(onExpandedChange).toHaveBeenCalledWith(false);
  });

  it("renders a docked collapsed strip that stays mounted", async () => {
    await render(
      <Drawer variant="rail" collapsedWidth={72} expandedWidth={220}>
        <Drawer.Content>
          <Drawer.Body>
            <Text>Home</Text>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.ToggleCollapse>
              <Text>Toggle</Text>
            </Drawer.ToggleCollapse>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    );

    // Rail is docked & always mounted (no open/Portal gating): content is present
    // immediately even though nothing was "opened".
    expect(screen.getByText("Home")).toBeTruthy();
    // Collapsed → toggle advertises "Expand".
    expect(screen.getByLabelText("Expand sidebar")).toBeTruthy();
  });

  it("paints the rail on the sunken chrome tier, not the content background", async () => {
    await render(
      <Drawer variant="rail" collapsedWidth={72} expandedWidth={220}>
        <Drawer.Content testID="rail-panel">
          <Drawer.Body>
            <Text>Home</Text>
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    );

    const style = StyleSheet.flatten(
      screen.getByTestId("rail-panel").props.style
    ) as { backgroundColor?: string };
    expect(style.backgroundColor).toBe("#FAFAFA");
  });

  it("toggles expanded state via Drawer.ToggleCollapse", async () => {
    const onExpandedChange = jest.fn();
    await render(
      <Drawer variant="rail" expanded={false} onExpandedChange={onExpandedChange}>
        <Drawer.Content>
          <Drawer.Footer>
            <Drawer.ToggleCollapse>
              <Text>Toggle</Text>
            </Drawer.ToggleCollapse>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    );

    fireEvent.press(screen.getByLabelText("Expand sidebar"));
    expect(onExpandedChange).toHaveBeenCalledWith(true);
  });

  it("reflects the controlled expanded label", async () => {
    await render(
      <Drawer variant="rail" expanded onExpandedChange={jest.fn()}>
        <Drawer.Content>
          <Drawer.Footer>
            <Drawer.ToggleCollapse>
              <Text>Toggle</Text>
            </Drawer.ToggleCollapse>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    );

    // Expanded → toggle advertises "Collapse".
    expect(screen.getByLabelText("Collapse sidebar")).toBeTruthy();
  });

  it("keeps the border as the collapsed rail's edge, and floats the expanded rail on its shadow in light", async () => {
    const rail = (expanded: boolean) => (
      <Drawer variant="rail" collapsedWidth={72} expandedWidth={220} expanded={expanded}>
        <Drawer.Content testID="rail-panel">
          <Drawer.Body>
            <Text>Home</Text>
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    );
    const edge = () =>
      StyleSheet.flatten(screen.getByTestId("rail-panel").props.style) as { borderColor?: string; borderRightWidth?: number };

    const { rerender } = await render(rail(false));
    expect(edge()).toMatchObject({ borderColor: "#E2E8F0", borderRightWidth: 1 });

    await rerender(rail(true));
    // Light (the mock has no `dark`): one edge, the shadow; the border keeps its width.
    expect(edge()).toMatchObject({ borderColor: "transparent", borderRightWidth: 1 });
  });

  it("grows the panel to expandedWidth when expanded (web)", async () => {
    const originalOS = Platform.OS;
    // Force the web layout path so width resolves to a plain number we can assert
    // (native animates an Animated.Value instead).
    Platform.OS = "web";
    try {
      const { rerender } = await render(
        <Drawer variant="rail" collapsedWidth={72} expandedWidth={220} expanded={false}>
          <Drawer.Content testID="rail-panel">
            <Drawer.Body>
              <Text>Home</Text>
            </Drawer.Body>
          </Drawer.Content>
        </Drawer>
      );

      const collapsedWidth = StyleSheet.flatten(
        screen.getByTestId("rail-panel").props.style
      ).width;
      expect(collapsedWidth).toBe(72);

      await rerender(
        <Drawer variant="rail" collapsedWidth={72} expandedWidth={220} expanded>
          <Drawer.Content testID="rail-panel">
            <Drawer.Body>
              <Text>Home</Text>
            </Drawer.Body>
          </Drawer.Content>
        </Drawer>
      );

      const expandedWidth = StyleSheet.flatten(
        screen.getByTestId("rail-panel").props.style
      ).width;
      expect(expandedWidth).toBe(220);
    } finally {
      Platform.OS = originalOS;
    }
  });

  it("keeps a toggle-pinned rail open after a hover ends (web)", async () => {
    const originalOS = Platform.OS;
    Platform.OS = "web";
    try {
      await render(
        <Drawer variant="rail" collapsedWidth={72} expandedWidth={220} defaultExpanded={false}>
          <Drawer.Content testID="rail-panel">
            <Drawer.Header>
              <Drawer.ToggleCollapse>
                <Text>Toggle</Text>
              </Drawer.ToggleCollapse>
            </Drawer.Header>
          </Drawer.Content>
        </Drawer>
      );

      const panel = () => screen.getByTestId("rail-panel");
      const widthOf = () => StyleSheet.flatten(panel().props.style).width;

      // Pin open via the toggle.
      await act(async () => { fireEvent.press(screen.getByLabelText("Expand sidebar")); });
      expect(widthOf()).toBe(220);

      // A transient hover-in then hover-out must NOT collapse the pinned rail.
      // (fireEvent only maps standard RN events, so call the web hover handlers
      // directly inside an async act so the state update flushes.)
      await act(async () => { panel().props.onMouseEnter(); });
      await act(async () => { panel().props.onMouseLeave(); });
      expect(widthOf()).toBe(220);
    } finally {
      Platform.OS = originalOS;
    }
  });

  it("expands on hover and collapses on mouse leave when not pinned (web)", async () => {
    const originalOS = Platform.OS;
    Platform.OS = "web";
    try {
      await render(
        <Drawer variant="rail" collapsedWidth={72} expandedWidth={220}>
          <Drawer.Content testID="rail-panel">
            <Drawer.Body>
              <Text>Home</Text>
            </Drawer.Body>
          </Drawer.Content>
        </Drawer>
      );

      const panel = () => screen.getByTestId("rail-panel");
      const widthOf = () => StyleSheet.flatten(panel().props.style).width;

      expect(widthOf()).toBe(72);
      await act(async () => { panel().props.onMouseEnter(); });
      expect(widthOf()).toBe(220);
      await act(async () => { panel().props.onMouseLeave(); });
      expect(widthOf()).toBe(72);
    } finally {
      Platform.OS = originalOS;
    }
  });

  it("collapses when toggled off mid-hover, then peeks again on re-enter (web)", async () => {
    const originalOS = Platform.OS;
    Platform.OS = "web";
    try {
      await render(
        <Drawer variant="rail" collapsedWidth={72} expandedWidth={220} defaultExpanded>
          <Drawer.Content testID="rail-panel">
            <Drawer.Header>
              <Drawer.ToggleCollapse>
                <Text>Toggle</Text>
              </Drawer.ToggleCollapse>
            </Drawer.Header>
          </Drawer.Content>
        </Drawer>
      );

      const panel = () => screen.getByTestId("rail-panel");
      const widthOf = () => StyleSheet.flatten(panel().props.style).width;

      // Pinned open; pointer enters while open.
      expect(widthOf()).toBe(220);
      await act(async () => { panel().props.onMouseEnter(); });
      expect(widthOf()).toBe(220);

      // Toggle off WITHOUT leaving: hover must not hold it open.
      await act(async () => { fireEvent.press(screen.getByLabelText("Collapse sidebar")); });
      expect(widthOf()).toBe(72);

      // Leaving and re-entering re-enables peek-on-hover.
      await act(async () => { panel().props.onMouseLeave(); });
      await act(async () => { panel().props.onMouseEnter(); });
      expect(widthOf()).toBe(220);
    } finally {
      Platform.OS = originalOS;
    }
  });
});

describe("Drawer reduced motion", () => {
  const overlay = (open: boolean, onOpenChange: (open: boolean) => void = jest.fn()) => (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Body>
          <Text>Menu body</Text>
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  );

  const rail = (expanded: boolean) => (
    <Drawer variant="rail" collapsedWidth={72} expandedWidth={220} expanded={expanded}>
      <Drawer.Content testID="rail-panel">
        <Drawer.Body>
          <Text>Home</Text>
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  );

  // The overlay's pan responder is built on its first render; spy on the
  // factory before rendering to reach its release handler.
  function captureResponder() {
    const create = jest.spyOn(PanResponder, "create");
    return () => create.mock.calls.at(-1)?.[0] as PanResponderCallbacks;
  }

  const gesture = (dx: number, vx = 0) =>
    ({ dx, dy: 0, vx, vy: 0, moveX: 0, moveY: 0, x0: 0, y0: 0, numberActiveTouches: 0, stateID: 0 }) as PanResponderGestureState;

  const release = (callbacks: PanResponderCallbacks, state: PanResponderGestureState) =>
    act(async () => {
      callbacks.onPanResponderRelease?.({} as GestureResponderEvent, state);
    });

  it("slides the overlay open and closed over the normal duration by default", async () => {
    const { rerender } = await render(overlay(false));

    await rerender(overlay(true));
    expect(animationCalls).toEqual([
      { kind: "timing", toValue: 0, duration: 200 },
      { kind: "timing", toValue: 1, duration: 200 },
    ]);

    animationCalls.length = 0;
    await rerender(overlay(false));
    expect(animationCalls).toEqual([
      { kind: "timing", toValue: -300, duration: 200 },
      { kind: "timing", toValue: 0, duration: 200 },
    ]);
  });

  it("opens and closes the overlay in 0 ms under reduce motion", async () => {
    mockReduceMotion = true;
    const { rerender } = await render(overlay(false));

    await rerender(overlay(true));
    expect(animationCalls).toEqual([
      { kind: "timing", toValue: 0, duration: 0 },
      { kind: "timing", toValue: 1, duration: 0 },
    ]);

    animationCalls.length = 0;
    await rerender(overlay(false));
    expect(animationCalls).toEqual([
      { kind: "timing", toValue: -300, duration: 0 },
      { kind: "timing", toValue: 0, duration: 0 },
    ]);
  });

  it("springs a released swipe closed by default", async () => {
    const responder = captureResponder();
    const onOpenChange = jest.fn();
    await render(overlay(true, onOpenChange));
    animationCalls.length = 0;

    await release(responder(), gesture(-200));

    expect(animationCalls).toEqual([
      { kind: "spring", toValue: -300, duration: undefined },
      { kind: "timing", toValue: 0, duration: 200 },
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("settles a released swipe closed in 0 ms, with no spring, under reduce motion", async () => {
    mockReduceMotion = true;
    const responder = captureResponder();
    const onOpenChange = jest.fn();
    await render(overlay(true, onOpenChange));
    animationCalls.length = 0;

    await release(responder(), gesture(-200));

    expect(animationCalls).toEqual([
      { kind: "timing", toValue: -300, duration: 0 },
      { kind: "timing", toValue: 0, duration: 0 },
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("snaps a short swipe back open in 0 ms under reduce motion", async () => {
    mockReduceMotion = true;
    const responder = captureResponder();
    const onOpenChange = jest.fn();
    await render(overlay(true, onOpenChange));
    animationCalls.length = 0;

    await release(responder(), gesture(-20));

    expect(animationCalls).toEqual([
      { kind: "timing", toValue: 0, duration: 0 },
      { kind: "timing", toValue: 1, duration: 0 },
    ]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("animates the native rail width over the normal duration by default, and in 0 ms under reduce motion", async () => {
    const first = await render(rail(false));
    await first.rerender(rail(true));
    expect(animationCalls).toEqual([{ kind: "timing", toValue: 220, duration: 200 }]);
    await first.unmount();

    animationCalls.length = 0;
    mockReduceMotion = true;
    const { rerender } = await render(rail(false));
    await rerender(rail(true));
    expect(animationCalls).toEqual([{ kind: "timing", toValue: 220, duration: 0 }]);
  });

  it("drops the web rail's width transition under reduce motion", async () => {
    const originalOS = Platform.OS;
    Platform.OS = "web";
    try {
      const transition = () =>
        (StyleSheet.flatten(screen.getByTestId("rail-panel").props.style) as { transition?: string }).transition;

      const first = await render(rail(false));
      expect(transition()).toBe("width 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease");
      await first.unmount();

      mockReduceMotion = true;
      await render(rail(false));
      expect(transition()).toBe("box-shadow 0.18s ease, border-color 0.18s ease");
    } finally {
      Platform.OS = originalOS;
    }
  });
});

describe("Drawer i18n accessibility labels", () => {
  afterEach(() => {
    configureExpoUiI18n(null);
  });

  it("translates backdrop, close and sidebar toggle labels through configureExpoUiI18n", async () => {
    const es: Record<string, string> = {
      "drawer.closeDrawer": "Cerrar cajón",
      "drawer.close": "Cerrar",
      "drawer.collapseSidebar": "Contraer barra lateral",
      "drawer.expandSidebar": "Expandir barra lateral",
    };
    configureExpoUiI18n((key) => es[key] ?? key);

    const { rerender } = await render(
      <Drawer open onOpenChange={jest.fn()}>
        <Drawer.Content>
          <Drawer.Close>
            <Text>X</Text>
          </Drawer.Close>
          <Drawer.Close accessibilityLabel="Custom close">
            <Text>Custom</Text>
          </Drawer.Close>
        </Drawer.Content>
      </Drawer>
    );

    expect(screen.getByLabelText("Cerrar cajón", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText("Cerrar")).toBeTruthy();
    expect(screen.getByLabelText("Custom close")).toBeTruthy();

    await rerender(
      <Drawer variant="rail" expanded={false}>
        <Drawer.Content>
          <Drawer.ToggleCollapse>
            <Text>Toggle</Text>
          </Drawer.ToggleCollapse>
        </Drawer.Content>
      </Drawer>
    );
    expect(screen.getByLabelText("Expandir barra lateral")).toBeTruthy();

    await rerender(
      <Drawer variant="rail" expanded>
        <Drawer.Content>
          <Drawer.ToggleCollapse>
            <Text>Toggle</Text>
          </Drawer.ToggleCollapse>
        </Drawer.Content>
      </Drawer>
    );
    expect(screen.getByLabelText("Contraer barra lateral")).toBeTruthy();
  });

  it("names the backdrop from backdropLabel, over the key", async () => {
    configureExpoUiI18n((key) => ({ "drawer.closeDrawer": "Cerrar cajón" })[key] ?? key);

    await render(
      <Drawer open onOpenChange={jest.fn()}>
        <Drawer.Content backdropLabel="Close menu">
          <Text>Menu</Text>
        </Drawer.Content>
      </Drawer>
    );

    expect(screen.getByLabelText("Close menu", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByLabelText("Cerrar cajón", { includeHiddenElements: true })).toBeNull();
  });

  it("does not pass backdropLabel on to the rail, which has no backdrop", async () => {
    await render(
      <Drawer variant="rail" expanded>
        <Drawer.Content backdropLabel="Close menu" testID="rail">
          <Text>Menu</Text>
        </Drawer.Content>
      </Drawer>
    );

    expect(screen.queryByLabelText("Close menu", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId("rail").props.backdropLabel).toBeUndefined();
  });

  // An effect that ends in `return close()` would hand React the app's value as its cleanup.
  it("does not hand the app's own onOpenChange result back from useDrawerClose", async () => {
    let returned: unknown = "not called";
    function CloseButton() {
      const close = useDrawerClose();
      return <Text onPress={() => { returned = close(); }}>Close it</Text>;
    }
    const onOpenChange = jest.fn(() => "the app's value") as unknown as (open: boolean) => void;
    await render(
      <Drawer open onOpenChange={onOpenChange}>
        <Drawer.Content>
          <CloseButton />
        </Drawer.Content>
      </Drawer>
    );

    await fireEvent.press(screen.getByText("Close it", { includeHiddenElements: true }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(returned).toBeUndefined();
  });
});
