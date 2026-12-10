/**
 * Form validation demo: the page runs to the bottom of the screen and scrolls
 * under the home indicator. (A route file under `app/` can't hold its test:
 * Expo Router would load the test as a route.)
 */
import React from "react";
import { StyleSheet } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { render, screen } from "@testing-library/react-native";

import FormDemoScreen from "@/app/(main)/(demos)/form-demo";

const INSETS = { top: 59, bottom: 34, left: 0, right: 0 };

describe("FormDemoScreen", () => {
  it("pads the scroll content, not a frame around it, for the home indicator", async () => {
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <FormDemoScreen />
      </SafeAreaInsetsContext.Provider>,
    );

    const scroller = screen.getByTestId("form-demo-scroll");
    const content = StyleSheet.flatten(scroller.props.contentContainerStyle) as Record<string, number>;
    expect(content.paddingBottom).toBe(INSETS.bottom);

    // A safe-area wrapper (or any padded frame) above the scroll view would
    // stop the page 34 pt short of the screen edge and cut rows off there.
    for (let node = scroller.parent; node; node = node.parent) {
      const style = StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined;
      expect(style?.paddingBottom ?? 0).toBe(0);
      expect(node.props.edges).toBeUndefined();
    }
  });
});
