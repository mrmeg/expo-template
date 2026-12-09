import "@/test/mockTheme";

import React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { NativeAutoHideHeader } from "../NativeAutoHideHeader";
import { createNativeHeaderRegistry } from "../nativeHeaderStore";

const INSETS = { top: 44, bottom: 34, left: 0, right: 0 };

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

    const pointerEvents = () =>
      (StyleSheet.flatten(screen.getByTestId("native-auto-hide-header").props.style) as { pointerEvents?: string })
        .pointerEvents;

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
});
