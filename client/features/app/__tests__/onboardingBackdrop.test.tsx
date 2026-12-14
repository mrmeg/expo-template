/**
 * The glow behind onboarding starts at the top of the screen, not below the
 * status bar: it must sit outside the padding that holds the safe-area inset.
 */
import React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { cleanup, render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { applyLook, lumenLook, refinedLook, ScreenBackdropContext } from "@mrmeg/expo-ui/state";

import OnboardingRoute from "@/app/(main)/(demos)/onboarding";
import { ScreenGlow } from "@/client/components/ScreenGlow";
import { OnboardingGate } from "@/client/features/app/OnboardingGate";

const INSETS = { top: 52, bottom: 24, left: 0, right: 0 };

describe("onboarding backdrop", () => {
  beforeEach(() => applyLook(lumenLook));
  afterEach(async () => {
    await cleanup();
    applyLook(refinedLook);
  });

  it.each([
    ["the first-launch gate", OnboardingGate],
    ["the demo route", OnboardingRoute],
  ])("draws one glow, under the status bar too, on %s", async (_name, Host) => {
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <ScreenBackdropContext.Provider value={<ScreenGlow />}>
          <View testID="screen-edge">
            <Host />
          </View>
        </ScreenBackdropContext.Provider>
      </SafeAreaInsetsContext.Provider>,
    );

    // Throws when there are two. Its own parent may be padded: an absolute
    // child is placed from the parent's edge. Padding further up moves it down.
    let node = screen.getByTestId("screen-glow", { includeHiddenElements: true }).parent?.parent ?? null;
    expect(node).not.toBeNull();
    while (node && node.props.testID !== "screen-edge") {
      const style = (StyleSheet.flatten(node.props.style as ViewStyle) ?? {}) as ViewStyle;
      expect(style.paddingTop ?? 0).toBe(0);
      node = node.parent;
    }

    // Nor may the flow paint over it.
    const flow = StyleSheet.flatten(screen.getByTestId("onboarding-flow").props.style as ViewStyle);
    expect(flow?.backgroundColor).toBeUndefined();
  });
});
