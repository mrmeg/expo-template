/**
 * SegmentedControl WCAG contrast tests across every shipped look, color scheme,
 * contrast setting, size, and platform.
 *
 * Uses the real `useTheme`, `useThemeStore`, and `applyLook` (no theme mock)
 * so contrast ratios are computed directly from the kit's actual palette tokens.
 */
import React from "react";
import { Platform, StyleSheet } from "react-native";
import { cleanup, fireEvent, render, screen } from "@testing-library/react-native";

import { resolveRawColor } from "../../constants/colors";
import { applyLook, classicLook, lumenLook, refinedLook, type Look } from "../../state/looks";
import { useThemeStore, type ResolvedContrast, type ResolvedTheme } from "../../state/themeStore";

// Capture the exact props sent to the iOS community SwiftUI segmented control.
jest.mock("@expo/ui/community/segmented-control", () => {
  const { View, Text, Pressable } = require("react-native");
  function SegmentedControl({ values, selectedIndex, enabled, onValueChange, tintColor, appearance }: any) {
    return (
      <View
        testID="ios-segmented"
        accessibilityState={{ disabled: enabled === false }}
        accessibilityValue={{ now: selectedIndex }}
        {...{ tintColor, appearance }}
      >
        {values.map((label: string) => (
          <Pressable key={label} onPress={() => onValueChange?.(label)}>
            <Text>{label}</Text>
          </Pressable>
        ))}
      </View>
    );
  }
  return { SegmentedControl };
});

// Capture the exact Material 3 colors and Host colorScheme sent on Android.
jest.mock("@expo/ui/jetpack-compose", () => {
  const { View, Text, Pressable } = require("react-native");
  const Host = ({ children, colorScheme }: any) => (
    <View testID="android-segmented-host" {...{ colorScheme }}>
      {children}
    </View>
  );
  const SingleChoiceSegmentedButtonRow = ({ children }: any) => <View>{children}</View>;
  const SegmentedButton = ({ children, selected, onClick, colors }: any) => (
    <Pressable testID="android-segmented-button" accessibilityState={{ selected }} onPress={onClick} {...{ colors }}>
      {children}
    </Pressable>
  );
  SegmentedButton.Label = function Label({ children }: any) {
    return <View>{children}</View>;
  };
  return { Host, SingleChoiceSegmentedButtonRow, SegmentedButton, Text };
});

// Route `./nativeSegmentedControl` to the real iOS implementation on iOS and the
// real Android implementation on Android so each test exercises the real code.
jest.mock("../nativeSegmentedControl", () => {
  const { Platform: RNPlatform } = require("react-native");
  const ios = jest.requireActual("../nativeSegmentedControl");
  const android = jest.requireActual("../nativeSegmentedControl.android");
  return {
    NativeSegmentedControl: (props: any) =>
      RNPlatform.OS === "android"
        ? android.NativeSegmentedControl(props)
        : ios.NativeSegmentedControl(props),
  };
});

import { SegmentedControl } from "../SegmentedControl";

const SHIPPED_LOOKS: readonly Look[] = [refinedLook, lumenLook, classicLook];
const SCHEMES: readonly ResolvedTheme[] = ["light", "dark"];
const CONTRASTS: readonly ResolvedContrast[] = ["standard", "more"];
const MIN_CONTRAST_RATIO = 4.5;

function parseHexOrRgb(color: string): [number, number, number] {
  const rgbMatch = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  let hex = color.trim().replace(/^#/, "");
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  const match = /^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!match) {
    throw new Error(`Unable to parse color "${color}"`);
  }
  return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linear = [r, g, b].map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrastRatio(color1: string, color2: string, scheme: ResolvedTheme, contrast: ResolvedContrast): number {
  const resolved1 = resolveRawColor(color1, scheme, contrast);
  const resolved2 = resolveRawColor(color2, scheme, contrast);
  const lum1 = relativeLuminance(parseHexOrRgb(resolved1));
  const lum2 = relativeLuminance(parseHexOrRgb(resolved2));
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (lighter + 0.05) / (darker + 0.05);
}

function setEnvironment(look: Look, scheme: ResolvedTheme, contrast: ResolvedContrast) {
  applyLook(look);
  useThemeStore.setState({
    userTheme: scheme,
    systemTheme: scheme,
    userContrast: contrast,
    systemContrast: contrast,
    hasLoadedTheme: true,
  });
}

const MATRIX: Array<[string, Look, ResolvedTheme, ResolvedContrast]> = [];
for (const look of SHIPPED_LOOKS) {
  for (const scheme of SCHEMES) {
    for (const contrast of CONTRASTS) {
      MATRIX.push([`${look.name} / ${scheme} / ${contrast}`, look, scheme, contrast]);
    }
  }
}

describe("SegmentedControl WCAG contrast", () => {
  const originalOS = Platform.OS;

  afterEach(async () => {
    await cleanup();
    Platform.OS = originalOS;
    applyLook(refinedLook);
    useThemeStore.setState({
      userTheme: "system",
      systemTheme: "light",
      userContrast: "system",
      systemContrast: "standard",
      hasLoadedTheme: true,
    });
  });

  describe("iOS default size (md)", () => {
    beforeEach(() => {
      Platform.OS = "ios";
    });

    it.each(MATRIX)(
      "%s does not tint UIKit's pill without a matching label color (avoids system label on accent pill)",
      async (_label, look, scheme, contrast) => {
        setEnvironment(look, scheme, contrast);
        await render(<SegmentedControl values={["Day", "Week"]} value="Day" />);

        const control = screen.getByTestId("ios-segmented");
        expect(control.props.appearance).toBe(scheme);

        // `@expo/ui`'s SwiftUI Picker sets `selectedSegmentTintColor` from
        // `tintColor` while keeping UIKit's fixed system label color (#000000
        // in light, #FFFFFF in dark). Forwarding `tintColor` produces 1.86:1
        // in dark mode (#FFFFFF on #2dd4bf) and 3.84:1 in light more-contrast
        // (#000000 on #0F766E), so iOS must leave the system pill untinted.
        if (control.props.tintColor !== undefined) {
          const systemLabel = scheme === "dark" ? "#FFFFFF" : "#000000";
          const ratio = contrastRatio(systemLabel, control.props.tintColor, scheme, contrast);
          expect(ratio).toBeGreaterThanOrEqual(MIN_CONTRAST_RATIO);
        }
        expect(control.props.tintColor).toBeUndefined();
      },
    );

    it("leaves iOS untinted even when a dark brand tintColor is passed", async () => {
      setEnvironment(refinedLook, "light", "standard");
      await render(<SegmentedControl values={["Day", "Week"]} value="Day" tintColor="#1D5FC4" />);

      const control = screen.getByTestId("ios-segmented");
      expect(control.props.tintColor).toBeUndefined();
    });
  });

  describe("Android default size (md)", () => {
    beforeEach(() => {
      Platform.OS = "android";
    });

    it.each(MATRIX)(
      "%s pairs activeContentColor against activeContainerColor at >= 4.5:1",
      async (_label, look, scheme, contrast) => {
        setEnvironment(look, scheme, contrast);
        await render(<SegmentedControl values={["Day", "Week"]} value="Day" />);

        const host = screen.getByTestId("android-segmented-host");
        expect(host.props.colorScheme).toBe(scheme);

        const [selectedButton] = screen.getAllByTestId("android-segmented-button");
        const { activeContainerColor, activeContentColor } = selectedButton.props.colors;
        const ratio = contrastRatio(activeContentColor, activeContainerColor, scheme, contrast);
        expect(ratio).toBeGreaterThanOrEqual(MIN_CONTRAST_RATIO);
      },
    );

    it.each([
      ["dark blue tint in light", "light", "#1D5FC4"],
      ["dark teal tint in light", "light", "#0F766E"],
      ["warm amber tint in dark", "dark", "#F5D27A"],
    ] as const)(
      "keeps >= 4.5:1 for custom tintColor (%s)",
      async (_name, scheme, tintColor) => {
        setEnvironment(refinedLook, scheme, "standard");
        await render(<SegmentedControl values={["Day", "Week"]} value="Day" tintColor={tintColor} />);

        const [selectedButton] = screen.getAllByTestId("android-segmented-button");
        const { activeContainerColor, activeContentColor } = selectedButton.props.colors;
        expect(activeContainerColor).toBe(tintColor);
        expect(contrastRatio(activeContentColor, activeContainerColor, scheme, "standard")).toBeGreaterThanOrEqual(
          MIN_CONTRAST_RATIO,
        );
      },
    );
  });

  describe("Drawn control (native size='lg' and web size='md' / 'lg')", () => {
    const assertDrawnContrast = async (
      platform: "ios" | "android" | "web",
      size: "md" | "lg",
      look: Look,
      scheme: ResolvedTheme,
      contrast: ResolvedContrast,
    ) => {
      Platform.OS = platform;
      setEnvironment(look, scheme, contrast);
      await render(<SegmentedControl size={size} values={["Day", "Week"]} value="Day" />);

      const track = screen.getByTestId("segmented-control");
      await fireEvent(track, "layout", { nativeEvent: { layout: { width: 300, height: size === "lg" ? 44 : 32 } } });

      const trackBg = StyleSheet.flatten(track.props.style).backgroundColor as string;
      const pillBg = StyleSheet.flatten(screen.getByTestId("segmented-control-pill").props.style)
        .backgroundColor as string;
      const selectedLabelColor = StyleSheet.flatten(screen.getByText("Day").props.style).color as string;
      const unselectedLabelColor = StyleSheet.flatten(screen.getByText("Week").props.style).color as string;

      expect(contrastRatio(selectedLabelColor, pillBg, scheme, contrast)).toBeGreaterThanOrEqual(MIN_CONTRAST_RATIO);
      expect(contrastRatio(unselectedLabelColor, trackBg, scheme, contrast)).toBeGreaterThanOrEqual(MIN_CONTRAST_RATIO);
    };

    it.each(MATRIX)(
      "native size='lg' meets >= 4.5:1 for selected and unselected labels (%s)",
      async (_label, look, scheme, contrast) => {
        await assertDrawnContrast("ios", "lg", look, scheme, contrast);
      },
    );

    it.each(MATRIX)(
      "web size='md' meets >= 4.5:1 for selected and unselected labels (%s)",
      async (_label, look, scheme, contrast) => {
        await assertDrawnContrast("web", "md", look, scheme, contrast);
      },
    );

    it.each(MATRIX)(
      "web size='lg' meets >= 4.5:1 for selected and unselected labels (%s)",
      async (_label, look, scheme, contrast) => {
        await assertDrawnContrast("web", "lg", look, scheme, contrast);
      },
    );
  });
});
