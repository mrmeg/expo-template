import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { TestInstance } from "test-renderer";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { globalUIStore } from "../../state/globalUIStore";
import { spacing } from "../../constants/spacing";
import { Notification } from "../Notification";
import { useNotificationOffset } from "../../hooks/useNotificationOffset";
import { useThemeStore } from "../../state/themeStore";
import { colors } from "../../constants/colors";
import { contrastRatio, parseRgb } from "../../lib/colorContrast";
import { applyLook, classicLook, refinedLook } from "../../state/looks";

const mockIcon = jest.fn();
jest.mock("../Icon", () => {
  const actual = jest.requireActual("../Icon");
  return {
    ...actual,
    Icon: (props: { name: string; color: string }) => {
      mockIcon(props);
      return actual.Icon(props);
    },
  };
});

jest.mock("../../hooks/useReduceMotion", () => ({
  useReducedMotion: () => true,
}));

describe("Notification", () => {
  afterEach(async () => {
    cleanup();
    globalUIStore.setState({ alert: null });
  });

  it("renders the action label when present", async () => {
    await act(() => {
      globalUIStore.getState().show({
        type: "info",
        title: "Upload failed",
        messages: ["Try again when you are back online."],
        action: {
          label: "Retry",
          onPress: jest.fn(),
        },
      });
    });

    await render(<Notification />);

    expect(screen.getByText("Upload failed")).toBeTruthy();
    expect(screen.getByText("Try again when you are back online.")).toBeTruthy();
    expect(screen.getByText("Retry")).toBeTruthy();
  });

  it("calls the action handler and hides the notification when pressed", async () => {
    const onPress = jest.fn();

    await act(() => {
      globalUIStore.getState().show({
        type: "warning",
        title: "Sync paused",
        messages: ["Reconnect to keep syncing."],
        action: {
          label: "Reconnect",
          onPress,
        },
      });
    });

    await render(<Notification />);

    await act(() => {
      fireEvent.press(screen.getByText("Reconnect"));
    });

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(globalUIStore.getState().alert).toBeNull();
    expect(screen.queryByText("Reconnect")).toBeNull();
  });

  it("renders normally without an action", async () => {
    await act(() => {
      globalUIStore.getState().show({
        type: "success",
        title: "Saved",
        messages: ["Your changes are live."],
      });
    });

    await render(<Notification />);

    expect(screen.getByText("Saved")).toBeTruthy();
    expect(screen.getByText("Your changes are live.")).toBeTruthy();
    expect(screen.queryByText("Retry")).toBeNull();
  });
});

describe("Notification content", () => {
  afterEach(async () => {
    cleanup();
    globalUIStore.setState({ alert: null });
  });

  it("shows a message-only notification as the title, with no generic title above it", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "success", messages: ["Profile updated"] });
    });
    await render(<Notification />);

    expect(screen.getByText("Profile updated")).toBeTruthy();
    expect(screen.queryByText("Success")).toBeNull();
  });

  it("falls back to the type's title when there is neither a title nor a message", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "warning", messages: ["  "] });
    });
    await render(<Notification />);

    expect(screen.getByText("Warning")).toBeTruthy();
  });

  it("interrupts for an error and waits its turn for everything else", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "error", title: "Upload failed" });
    });
    await render(<Notification />);
    expect(screen.getByTestId("ui-notification").props.role).toBe("alert");
    expect(screen.getByTestId("ui-notification").props.accessibilityLiveRegion).toBe("assertive");

    await act(() => {
      globalUIStore.getState().show({ type: "success", title: "Saved" });
    });
    expect(screen.getByTestId("ui-notification").props.role).toBe("status");
    expect(screen.getByTestId("ui-notification").props.accessibilityLiveRegion).toBe("polite");
  });

  it("has no close button while it dismisses itself, and one when it is persistent", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "success", title: "Saved" });
    });
    await render(<Notification />);
    expect(screen.queryByLabelText("Dismiss")).toBeNull();

    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Offline", duration: 0 });
    });
    await act(() => {
      fireEvent.press(screen.getByLabelText("Dismiss"));
    });
    expect(globalUIStore.getState().alert).toBeNull();

    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Uploading", loading: true });
    });
    expect(screen.getByLabelText("Dismiss")).toBeTruthy();
  });
});

describe("Notification swipe to dismiss", () => {
  afterEach(async () => {
    cleanup();
    globalUIStore.setState({ alert: null });
  });

  /**
   * Drag one finger vertically through the given offsets, the way the
   * responder system would call the container's handlers. Returns whether the
   * toast claimed the gesture. PanResponder measures the drag from the move
   * that claimed it, so the first offset only starts the gesture.
   */
  async function drag(offsets: number[]) {
    const target = () => screen.getByTestId("ui-notification").props;
    const startY = 100;
    let time = 1000;
    let y = startY;
    let previousY = y;
    let previousTime = time;
    const event = (active: boolean) => ({
      touchHistory: {
        touchBank: [{
          touchActive: active,
          startPageX: 50,
          startPageY: startY,
          startTimeStamp: 1000,
          currentPageX: 50,
          currentPageY: y,
          currentTimeStamp: time,
          previousPageX: 50,
          previousPageY: previousY,
          previousTimeStamp: previousTime,
        }],
        numberActiveTouches: active ? 1 : 0,
        indexOfSingleActiveTouch: active ? 0 : -1,
        mostRecentTimeStamp: time,
      },
      nativeEvent: { touches: active ? [{ identifier: 0, pageX: 50, pageY: y }] : [], changedTouches: [] },
      persist: () => {},
    });

    await act(async () => {
      target().onStartShouldSetResponderCapture(event(true));
    });
    let claimed = false;
    for (const offset of offsets) {
      previousY = y;
      previousTime = time;
      y = startY + offset;
      time += 100;
      await act(async () => {
        if (claimed) {
          target().onResponderMove(event(true));
          return;
        }
        // The capture phase is where PanResponder accumulates the movement.
        target().onMoveShouldSetResponderCapture(event(true));
        if (target().onMoveShouldSetResponder(event(true))) {
          claimed = true;
          target().onResponderGrant(event(true));
        }
      });
    }
    time += 100;
    if (claimed) {
      await act(async () => {
        target().onResponderRelease(event(false));
      });
    }
    return claimed;
  }

  it("dismisses a top banner swiped up", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Top" });
    });
    await render(<Notification />);

    expect(await drag([-20, -40, -60])).toBe(true);
    expect(globalUIStore.getState().alert).toBeNull();
  });

  it("dismisses a bottom toast swiped down", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Bottom", position: "bottom" });
    });
    await render(<Notification />);

    expect(await drag([20, 40, 60])).toBe(true);
    expect(globalUIStore.getState().alert).toBeNull();
  });

  it("keeps a toast that was only nudged", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Top" });
    });
    await render(<Notification />);

    expect(await drag([-8, -10])).toBe(true);
    expect(globalUIStore.getState().alert?.title).toBe("Top");
  });

  it("ignores a drag away from the toast's edge", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Top" });
    });
    await render(<Notification />);

    expect(await drag([20, 40])).toBe(false);
    expect(globalUIStore.getState().alert?.title).toBe("Top");
  });
});

describe("Notification placement", () => {
  const ISLAND = { top: 59, bottom: 34, left: 0, right: 0 };
  const containerStyle = () =>
    StyleSheet.flatten(screen.getByTestId("ui-notification").props.style) as Record<string, unknown>;

  afterEach(async () => {
    cleanup();
    globalUIStore.setState({ alert: null });
  });

  it("sits 8pt below the Dynamic Island inset for a top toast", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Top" });
    });
    await render(
      <SafeAreaInsetsContext.Provider value={ISLAND}>
        <Notification />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(containerStyle().top).toBe(59 + spacing.sm);
  });

  it("sits 8pt above the home indicator for a bottom toast", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Bottom", position: "bottom" });
    });
    await render(
      <SafeAreaInsetsContext.Provider value={ISLAND}>
        <Notification />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(containerStyle().bottom).toBe(34 + spacing.sm);
  });

  function RegisterOffset({ offset }: { offset: { top?: number; bottom?: number } | null }) {
    useNotificationOffset(offset);
    return null;
  }

  it("sits 8pt above a registered bottom offset (a tab bar) instead of the inset", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Bottom", position: "bottom" });
    });
    await render(
      <SafeAreaInsetsContext.Provider value={ISLAND}>
        <RegisterOffset offset={{ bottom: 83 }} />
        <Notification />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(containerStyle().bottom).toBe(83 + spacing.sm);
  });

  it("sits 8pt below a registered top offset", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Top" });
    });
    await render(
      <SafeAreaInsetsContext.Provider value={ISLAND}>
        <RegisterOffset offset={{ top: 100 }} />
        <Notification />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(containerStyle().top).toBe(100 + spacing.sm);
  });

  it("keeps the inset when the registered offset is smaller, and the largest registrant wins", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Bottom", position: "bottom" });
    });
    await render(
      <SafeAreaInsetsContext.Provider value={ISLAND}>
        <RegisterOffset offset={{ bottom: 20 }} />
        <RegisterOffset offset={{ bottom: 60 }} />
        <RegisterOffset offset={{ bottom: 40 }} />
        <Notification />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(containerStyle().bottom).toBe(60 + spacing.sm);
  });

  it("drops the offset when the registering screen unmounts or passes null", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Bottom", position: "bottom" });
    });
    const { rerender } = await render(
      <SafeAreaInsetsContext.Provider value={ISLAND}>
        <RegisterOffset offset={{ bottom: 83 }} />
        <Notification />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(containerStyle().bottom).toBe(83 + spacing.sm);

    await rerender(
      <SafeAreaInsetsContext.Provider value={ISLAND}>
        <RegisterOffset offset={null} />
        <Notification />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(containerStyle().bottom).toBe(34 + spacing.sm);

    await rerender(
      <SafeAreaInsetsContext.Provider value={ISLAND}>
        <Notification />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(containerStyle().bottom).toBe(34 + spacing.sm);
    expect(globalUIStore.getState().notificationOffsets).toEqual({});
  });

  it("keeps 20pt from the edge when no inset is known (no provider, web)", async () => {
    await act(() => {
      globalUIStore.getState().show({ type: "info", title: "Plain" });
    });
    await render(
      <SafeAreaInsetsContext.Provider value={null}>
        <Notification />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(containerStyle().top).toBe(20);
  });

  describe("long text and the edge", () => {
    const LONG = "The photo could not be uploaded because the connection dropped halfway through. Try again on Wi-Fi.";
    const toastStyle = () => {
      const toast = screen.getByTestId("ui-notification").children[0] as TestInstance;
      return StyleSheet.flatten(toast.props.style) as { borderColor?: string; borderWidth?: number };
    };

    afterEach(() => {
      useThemeStore.setState({ userTheme: "system", systemTheme: "light", userContrast: "system", systemContrast: "standard" });
    });

    it("never cuts off the title or the message", async () => {
      await act(() => {
        globalUIStore.getState().show({ type: "error", title: LONG, messages: [LONG + " Again."] });
      });
      await render(<Notification />);

      expect(screen.getByText(LONG).props.numberOfLines).toBeUndefined();
      expect(screen.getByText(LONG + " Again.").props.numberOfLines).toBeUndefined();
    });

    it("keeps the close button's slop clear of the action button", async () => {
      await act(() => {
        globalUIStore.getState().show({ type: "info", title: "Saved", duration: 0, action: { label: "Undo", onPress: jest.fn() } });
      });
      await render(<Notification />);

      // The row that holds both buttons: their nearest common ancestor.
      const ancestors = (node: TestInstance | null) => {
        const chain: TestInstance[] = [];
        for (let at = node; at; at = at.parent) chain.push(at);
        return chain;
      };
      const closeChain = new Set(ancestors(screen.getByLabelText("Dismiss")));
      const row = ancestors(screen.getByText("Undo")).find((node) => closeChain.has(node));
      const gap = StyleSheet.flatten(row?.props.style)?.gap as number;
      // The close IconButton (sm, 28) reaches verticalSlopFor(28) on each side.
      const slop = Math.ceil(Math.max(0, spacing.touchTarget - 28) / 2);
      expect(gap).toBeGreaterThan(slop);
    });

    it("draws one edge: a transparent border in light, the border in dark", async () => {
      await act(() => {
        globalUIStore.getState().show({ type: "info", title: "Saved" });
      });
      useThemeStore.setState({ userTheme: "light", hasLoadedTheme: true });
      const { rerender } = await render(<Notification />);
      expect(toastStyle()).toMatchObject({ borderColor: "transparent", borderWidth: 1 });

      await act(() => {
        useThemeStore.setState({ userTheme: "dark" });
      });
      await rerender(<Notification />);
      expect(toastStyle()).toMatchObject({ borderColor: colors.dark.colors.border, borderWidth: 1 });
    });
  });
});

describe("the status glyph", () => {
  afterEach(async () => {
    await cleanup();
    globalUIStore.setState({ alert: null });
    applyLook(refinedLook);
    useThemeStore.setState({ userTheme: "system", systemTheme: "light" });
  });

  /** The color the toast's status glyph (its first icon) is drawn in. */
  const glyphOf = async (type: "error" | "success" | "warning" | "info") => {
    await act(() => {
      globalUIStore.getState().show({ type, title: "Sync paused" });
    });
    mockIcon.mockClear();
    await render(<Notification />);
    return mockIcon.mock.calls[0][0].color as string;
  };
  const ratio = (a: string, b: string) => contrastRatio(parseRgb(a)!, parseRgb(b)!);

  it("darkens the light amber to 3:1 on the toast and leaves the token alone", async () => {
    useThemeStore.setState({ userTheme: "light", hasLoadedTheme: true });
    const { warning, popover } = colors.light.colors;
    const glyph = await glyphOf("warning");

    expect(ratio(warning, popover)).toBeLessThan(3);
    expect(ratio(glyph, popover)).toBeGreaterThanOrEqual(3);
    expect(glyph).toBe("#C6800B");
    expect(warning).toBe("#F59E0B");
  });

  it.each([
    ["warning", "dark"], ["success", "light"], ["success", "dark"],
    ["error", "light"], ["error", "dark"], ["info", "light"],
  ] as const)("draws the %s color as it is where it already reads (%s)", async (type, scheme) => {
    useThemeStore.setState({ userTheme: scheme, hasLoadedTheme: true });
    const theme = colors[scheme].colors;
    const token = { warning: theme.warning, success: theme.success, error: theme.destructive, info: theme.popoverForeground }[type];
    expect(await glyphOf(type)).toBe(token);
  });

  it("shows the toast when an override leaves a color undefined", async () => {
    useThemeStore.setState({
      userTheme: "light",
      hasLoadedTheme: true,
      colorOverrides: { light: { popover: undefined, popoverForeground: undefined, warning: undefined } },
    });
    try {
      expect(await glyphOf("warning")).toBeUndefined();
      expect(screen.getByText("Sync paused")).toBeTruthy();
    } finally {
      useThemeStore.setState({ colorOverrides: {} });
    }
  });

  it("does the same for a look's own status colors", async () => {
    applyLook(classicLook);
    useThemeStore.setState({ userTheme: "light", hasLoadedTheme: true });
    const { success, popover } = classicLook.colors!.light! as { success: string; popover: string };

    expect(ratio(success, popover)).toBeLessThan(3);
    expect(ratio(await glyphOf("success"), popover)).toBeGreaterThanOrEqual(3);
  });
});
