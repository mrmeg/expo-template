/**
 * Expo Router fills any Android tab bar color the layout leaves unset from the
 * phone's wallpaper palette (`Color.android.dynamic.*`, Material You). An unset
 * `rippleColor` flashed the wallpaper's primary across the accent pill on every
 * tab switch. The layout therefore sets every one of those colors from the
 * theme, so the bar looks the same on every phone.
 */
import React from "react";
import { Platform } from "react-native";
import { render } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

interface TabBarProps {
  backgroundColor?: string;
  indicatorColor?: string;
  rippleColor?: string;
  iconColor?: { default?: string; selected?: string };
  labelStyle?: { default?: { color?: string }; selected?: { color?: string } };
}

const mockTabs: { props: TabBarProps } = { props: {} };

jest.mock("expo-router", () => ({
  useIsFocused: () => true,
}));
jest.mock("@/client/features/keyboard/platform", () => ({
  useKeyboardVisible: () => false,
}));

jest.mock("expo-router/native-tabs", () => {
  const React = require("react");
  const { View } = require("react-native");
  const NativeTabs = ({ children, ...props }: { children: React.ReactNode }) => {
    mockTabs.props = props;
    return <View>{children}</View>;
  };
  const Trigger = ({ children }: { children: React.ReactNode }) => <View>{children}</View>;
  Trigger.Label = () => null;
  Trigger.Icon = () => null;
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});

import TabLayout from "@/app/(main)/(tabs)/_layout.native";

const INSETS = { top: 24, bottom: 16, left: 0, right: 0 };

async function tabBarProps(os: typeof Platform.OS) {
  const originalOS = Platform.OS;
  Platform.OS = os;
  mockTabs.props = {};
  try {
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <TabLayout />
      </SafeAreaInsetsContext.Provider>
    );
  } finally {
    Platform.OS = originalOS;
  }
  return mockTabs.props;
}

describe("native tab bar colors", () => {
  it("sets every Android color the wallpaper would otherwise fill", async () => {
    const props = await tabBarProps("android");
    const colors = {
      backgroundColor: props.backgroundColor,
      indicatorColor: props.indicatorColor,
      rippleColor: props.rippleColor,
      icon: props.iconColor?.default,
      selectedIcon: props.iconColor?.selected,
      label: props.labelStyle?.default?.color,
      selectedLabel: props.labelStyle?.selected?.color,
    };
    for (const [name, value] of Object.entries(colors)) {
      expect({ name, type: typeof value }).toEqual({ name, type: "string" });
    }
  });

  it("draws the Android press ripple as a faint theme tint, not a solid color", async () => {
    const { rippleColor } = await tabBarProps("android");
    expect(rippleColor).toMatch(/^rgba\(\d+, \d+, \d+, 0\.12\)$/);
  });

  it("passes no Android-only colors on iOS", async () => {
    const props = await tabBarProps("ios");
    expect(props.rippleColor).toBeUndefined();
    expect(props.indicatorColor).toBeUndefined();
  });
});
