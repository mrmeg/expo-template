import "@/test/mockTheme";

import React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import {
  NATIVE_HEADER_BAR_HEIGHT,
  NativeAutoHideHeader,
  STATUS_BAR_VEIL_FADE_HEIGHT,
  resolveStatusBarVeilSpec,
} from "../NativeAutoHideHeader";
import { createNativeHeaderRegistry } from "../nativeHeaderStore";

const INSETS = { top: 44, bottom: 34, left: 0, right: 0 };

const flatStyle = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style) as Record<string, unknown>;

describe("NativeAutoHideHeader", () => {
  it("renders title and back button, calls goBack, and disables pointerEvents when hidden on scroll", async () => {
    const registry = createNativeHeaderRegistry();
    const goBack = jest.fn();

    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <NativeAutoHideHeader
          back={{ title: "Explore" }}
          options={{ title: "Components" }}
          route={{ key: "components-1", name: "components" }}
          navigation={{ goBack }}
          registry={registry}
        />
      </SafeAreaInsetsContext.Provider>,
    );

    expect(screen.getByText("Components")).toBeTruthy();
    const back = screen.getByTestId("native-header-back");
    await fireEvent.press(back);
    expect(goBack).toHaveBeenCalledTimes(1);

    const pointerEvents = () => flatStyle("native-auto-hide-header").pointerEvents as string | undefined;

    expect(pointerEvents()).toBe("box-none");

    // Scroll down past header height: header hides and turns off pointer events.
    await act(async () => {
      registry.reportScroll("components-1", { y: 240, maxY: 1600 }, 100);
    });
    expect(pointerEvents()).toBe("none");

    // Scroll up: header returns and re-enables pointer events.
    await act(async () => {
      registry.reportScroll("components-1", { y: 200, maxY: 1600 }, 100);
    });
    expect(pointerEvents()).toBe("box-none");
  });

  it("omits the back button on root routes", async () => {
    const registry = createNativeHeaderRegistry();
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <NativeAutoHideHeader
          options={{ title: "Explore" }}
          route={{ key: "tabs-1", name: "(tabs)" }}
          navigation={{ goBack: jest.fn() }}
          registry={registry}
        />
      </SafeAreaInsetsContext.Provider>,
    );

    expect(screen.getByText("Explore")).toBeTruthy();
    expect(screen.queryByTestId("native-header-back")).toBeNull();
    expect(screen.getByTestId("native-header-status-veil")).toBeTruthy();
  });

  it("F1: pins full-strength backdrop covering the status bar and never auto-hides on pinned routes", async () => {
    const registry = createNativeHeaderRegistry();
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <NativeAutoHideHeader
          back={{ title: "Templates" }}
          options={{ title: "Chat screen" }}
          route={{ key: "chat-1", name: "(demos)/screen-chat" }}
          navigation={{ goBack: jest.fn() }}
          registry={registry}
          pinnedBackdrop
        />
      </SafeAreaInsetsContext.Provider>,
    );

    // At rest (offset 0), backdrop is already at full strength and covers status bar + bar height.
    expect(flatStyle("native-header-backdrop").opacity).toBe(1);
    expect(flatStyle("native-auto-hide-header").height).toBe(INSETS.top + NATIVE_HEADER_BAR_HEIGHT);
    expect(flatStyle("native-auto-hide-header").opacity).toBe(1);
    expect(flatStyle("native-header-status-veil").opacity).toBe(0);

    // Scrolling through chat history never hides the header or drops the backdrop.
    await act(async () => {
      registry.reportScroll("chat-1", { y: 300, maxY: 1600 }, 100);
    });
    expect(flatStyle("native-auto-hide-header").pointerEvents).toBe("box-none");
    expect(flatStyle("native-header-backdrop").opacity).toBe(1);
    expect(flatStyle("native-auto-hide-header").transform).toEqual([{ translateY: 0 }]);
  });

  it("F3: renders full-strength backdrop with full wrapper opacity immediately on reveal", async () => {
    const registry = createNativeHeaderRegistry();
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <NativeAutoHideHeader
          options={{ title: "Explore" }}
          route={{ key: "explore-1", name: "(tabs)" }}
          navigation={{ goBack: jest.fn() }}
          registry={registry}
        />
      </SafeAreaInsetsContext.Provider>,
    );

    // At rest: fully transparent, no veil.
    expect(flatStyle("native-header-backdrop").opacity).toBe(0);
    expect(flatStyle("native-header-status-veil").opacity).toBe(0);

    // Hide on scroll down -> status-bar veil turns on at 1, backdrop pre-armed at 1.
    await act(async () => {
      registry.reportScroll("explore-1", { y: 240, maxY: 1600 }, 100);
    });
    expect(flatStyle("native-header-status-veil").opacity).toBe(1);
    expect(registry.getMotion("explore-1").backdropOpacity.value).toBe(1);

    // Reveal on scroll up -> wrapper opacity is 1 and backdrop opacity is 1 (no unbacked frames).
    await act(async () => {
      registry.reportScroll("explore-1", { y: 200, maxY: 1600 }, 100);
    });
    expect(flatStyle("native-auto-hide-header").opacity).toBe(1);
    expect(flatStyle("native-header-backdrop").opacity).toBe(1);
  });

  it("F5: renders a two-band status-bar veil (>= 90% over insets.top, 8–12 pt fade) across glass and Refined looks", async () => {
    const registry = createNativeHeaderRegistry();
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <NativeAutoHideHeader
          options={{ title: "Explore" }}
          route={{ key: "veil-1", name: "(tabs)" }}
          navigation={{ goBack: jest.fn() }}
          registry={registry}
        />
      </SafeAreaInsetsContext.Provider>,
    );

    expect(STATUS_BAR_VEIL_FADE_HEIGHT).toBeGreaterThanOrEqual(8);
    expect(STATUS_BAR_VEIL_FADE_HEIGHT).toBeLessThanOrEqual(12);
    expect(flatStyle("native-header-status-veil-bar").height).toBe(INSETS.top);
    expect(flatStyle("native-header-status-veil-fade").height).toBe(STATUS_BAR_VEIL_FADE_HEIGHT);
    expect(flatStyle("native-header-status-veil").height).toBe(INSETS.top + STATUS_BAR_VEIL_FADE_HEIGHT);

    // Pure veil spec checks across Light/Dark × Lumen(glass)/Refined(solid).
    for (const backgroundColor of ["#FFFFFF", "#0A0A0A"]) {
      const glassWithBlur = resolveStatusBarVeilSpec({
        backgroundColor,
        glassChrome: true,
        hasBlur: true,
      });
      expect(glassWithBlur.topAlpha).toBeGreaterThanOrEqual(0.9);
      expect(glassWithBlur.useBlur).toBe(true);
      expect(glassWithBlur.fadeHeight).toBeGreaterThanOrEqual(8);
      expect(glassWithBlur.fadeHeight).toBeLessThanOrEqual(12);
      expect(glassWithBlur.fadeBackgroundImage).toContain("0%)");
      expect(glassWithBlur.fadeBackgroundImage).toMatch(/0\)\s*100%\)$/);

      const glassWithoutBlur = resolveStatusBarVeilSpec({
        backgroundColor,
        glassChrome: true,
        hasBlur: false,
      });
      expect(glassWithoutBlur.topAlpha).toBeGreaterThanOrEqual(0.9);
      expect(glassWithoutBlur.useBlur).toBe(false);

      const refined = resolveStatusBarVeilSpec({
        backgroundColor,
        glassChrome: false,
        hasBlur: true,
      });
      expect(refined.topAlpha).toBe(1);
      expect(refined.topColor).toBe(backgroundColor);
      expect(refined.useBlur).toBe(false);
    }
  });
});
