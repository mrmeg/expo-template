import React from "react";
import { FlatList, Platform, StyleSheet } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { colors } from "@mrmeg/expo-ui/constants";
import { OnboardingFlow, type OnboardingPage } from "../OnboardingFlow";

const pages: OnboardingPage[] = [
  { id: "welcome", visual: null, title: "Welcome", description: "Start here" },
  { id: "explore", visual: null, title: "Explore", description: "See what is available" },
  { id: "finish", visual: null, title: "Finish", description: "You are ready" },
];

describe("OnboardingFlow", () => {
  it("moves to a pressed step indicator", async () => {
    const scrollToIndex = jest.spyOn(FlatList.prototype, "scrollToIndex");

    await render(<OnboardingFlow pages={pages} onComplete={jest.fn()} />);
    await fireEvent.press(screen.getByLabelText("Go to step 3 of 3: Finish"));

    expect(scrollToIndex).toHaveBeenCalledWith({ index: 2, animated: true });
  });

  it("exposes the current step to assistive technology", async () => {
    await render(<OnboardingFlow pages={pages} onComplete={jest.fn()} />);

    expect(screen.getByLabelText("Go to step 1 of 3: Welcome")).toHaveProp("accessibilityState", {
      selected: true,
    });
    expect(screen.getByLabelText("Go to step 2 of 3: Explore")).toHaveProp("accessibilityState", {
      selected: false,
    });
  });

  it("draws the other steps at 3:1 or more, in light and dark", async () => {
    await render(<OnboardingFlow pages={pages} onComplete={jest.fn()} />);
    const dot = StyleSheet.flatten(screen.getAllByTestId("onboarding-dot")[1].props.style);
    expect(dot.backgroundColor).toBe(colors.light.colors.input);

    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((at) => {
        const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const { colors: scheme } of [colors.light, colors.dark]) {
      const [high, low] = [luminance(scheme.input), luminance(scheme.background)].sort((a, b) => b - a);
      expect((high + 0.05) / (low + 0.05)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("OnboardingFlow on web, beside a docked sidebar", () => {
  const realOS = Platform.OS;
  beforeEach(() => {
    Platform.OS = "web";
  });
  afterEach(() => {
    Platform.OS = realOS;
  });

  it("sizes its pages and its paging to its own pane, not the window", async () => {
    await render(<OnboardingFlow pages={pages} onComplete={jest.fn()} />);

    // CSS sizes the page from the first paint, before anything is measured.
    expect(StyleSheet.flatten(screen.getByTestId("onboarding-flow").props.style).containerType).toBe("inline-size");
    expect(StyleSheet.flatten(screen.getAllByTestId("onboarding-page")[0].props.style).width).toBe("100cqw");

    await fireEvent(screen.getByTestId("onboarding-flow"), "layout", { nativeEvent: { layout: { width: 612 } } });
    expect(screen.getByTestId("onboarding-pages").props.snapToInterval).toBe(612);
  });
});
