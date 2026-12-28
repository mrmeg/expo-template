/**
 * Settings "Increase contrast" row: the switch shows the RESOLVED contrast and
 * a toggle that lands on the device's own level goes back to following the
 * device. (`react-i18next` is mocked in test/setup.ts: `t` returns the key.)
 */
import React from "react";
import { Platform } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useThemeStore } from "@mrmeg/expo-ui/state";

import SettingsRoute from "@/app/(main)/(tabs)/settings";

jest.mock("expo-router", () => ({
  useFocusEffect: jest.fn(),
  useIsFocused: () => true,
  useNavigation: () => ({ getParent: () => undefined }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

// Wide enough for the sidebar, where a tab and a page alike title themselves.
jest.mock("@/client/features/navigation/navRail", () => ({
  ...jest.requireActual("@/client/features/navigation/navRail"),
  useNavRailDocks: () => true,
}));

const SWITCH = "settings-contrast-switch";

beforeEach(() => {
  useThemeStore.setState({
    userTheme: "system",
    systemTheme: "light",
    userContrast: "system",
    systemContrast: "standard",
    hasLoadedTheme: true,
  });
});

describe("Settings contrast row", () => {
  it("shows the resolved level and the matches-device note while following the device", async () => {
    await render(<SettingsRoute />);

    expect(screen.getByText("settings.contrastTitle")).toBeTruthy();
    expect(screen.getByText("settings.contrastMatchesDevice")).toBeTruthy();
    expect(screen.getByTestId(SWITCH).props.accessibilityState?.checked).toBe(false);

    await act(() => {
      useThemeStore.getState().setSystemContrast("more");
    });
    expect(screen.getByTestId(SWITCH).props.accessibilityState?.checked).toBe(true);
  });

  it("forces more when the device is standard, and returns to the device on toggling back", async () => {
    await render(<SettingsRoute />);

    await fireEvent.press(screen.getByTestId(SWITCH));
    expect(useThemeStore.getState().userContrast).toBe("more");
    expect(screen.queryByText("settings.contrastMatchesDevice")).toBeNull();
    expect(screen.getByTestId(SWITCH).props.accessibilityState?.checked).toBe(true);

    await fireEvent.press(screen.getByTestId(SWITCH));
    expect(useThemeStore.getState().userContrast).toBe("system");
    expect(screen.getByText("settings.contrastMatchesDevice")).toBeTruthy();
  });

  it("forces standard when the device asks for more, and follows the device when toggled back", async () => {
    useThemeStore.setState({ systemContrast: "more" });
    await render(<SettingsRoute />);

    await fireEvent.press(screen.getByTestId(SWITCH));
    expect(useThemeStore.getState().userContrast).toBe("standard");
    expect(screen.getByTestId(SWITCH).props.accessibilityState?.checked).toBe(false);

    await fireEvent.press(screen.getByTestId(SWITCH));
    expect(useThemeStore.getState().userContrast).toBe("system");
  });
});

it("titles its page on web, where the shell hides the header", async () => {
  const realOS = Platform.OS;
  Platform.OS = "web";
  try {
    await render(<SettingsRoute />);
    const levels = screen.getAllByRole("header").map((node) => node.props["aria-level"]);
    expect(screen.getByRole("header", { name: "Settings" }).props["aria-level"]).toBe(1);
    expect(levels.filter((level) => level === 1 || level === undefined)).toHaveLength(1);
  } finally {
    Platform.OS = realOS;
  }
});
