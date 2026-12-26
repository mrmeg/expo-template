/**
 * Slider on Android: Material draws a dot per step and has a color slot for
 * each state. The kit sets every slot from the theme (unset ones take Material
 * You colors, which follow the wallpaper) and hides the dots when there are too
 * many to tell apart.
 */

import React from "react";
import { render, screen } from "@testing-library/react-native";
import { Slider } from "../Slider";
import { NativeSlider } from "../nativeSlider.android";

const colors = {
  accent: "#14B8A6",
  accentForeground: "#FFFFFF",
  border: "#E2E8F0",
  mutedForeground: "#64748B",
  textDim: "#666666",
  background: "#FFFFFF",
  ring: "#0F172A",
};

jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: { dark: false, colors },
    withAlpha: (c: string, a: number) => `rgba(${c},${a})`,
  }),
}));

// The kit's slider, recorded by the props it hands the native variant.
jest.mock("../nativeSlider", () => {
  const { View } = require("react-native");
  return { NativeSlider: (props: any) => <View testID="native-slider" {...props} /> };
});

// The Android variant's Material slider, recorded by its props.
jest.mock("@expo/ui/jetpack-compose", () => {
  const { View } = require("react-native");
  return {
    Host: ({ children }: any) => <View>{children}</View>,
    Slider: (props: any) => <View testID="material-slider" {...props} />,
  };
});

jest.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  semantics: (params: unknown) => ({ semantics: params }),
}));

const nativeProps = {
  value: 2,
  minimumValue: 0,
  maximumValue: 10,
  step: 1,
  disabled: false,
  onValueChange: () => {},
  minimumTrackTintColor: "#111111",
  maximumTrackTintColor: "#222222",
  thumbTintColor: "#333333",
  activeTickColor: "#444444",
  inactiveTickColor: "#555555",
};

describe("Slider (Android)", () => {
  it("hides the step dots at the default step, where 99 of them would run together", async () => {
    await render(<Slider value={60} />);
    const slider = screen.getByTestId("native-slider");
    expect(slider.props.activeTickColor).toBe("transparent");
    expect(slider.props.inactiveTickColor).toBe("transparent");
  });

  it("draws the dots of a coarse slider in theme colors", async () => {
    await render(<Slider value={50} step={25} />);
    const slider = screen.getByTestId("native-slider");
    expect(slider.props.activeTickColor).toBe(colors.accentForeground);
    expect(slider.props.inactiveTickColor).toBe(colors.accent);
  });

  it("hides the dots again once there are more than ten stops", async () => {
    await render(<Slider value={0} min={0} max={12} step={1} />);
    expect(screen.getByTestId("native-slider").props.activeTickColor).toBe("transparent");
  });
});

describe("NativeSlider (Android variant)", () => {
  it("sets every Material color slot, so none falls back to a wallpaper color", async () => {
    await render(<NativeSlider {...nativeProps} />);
    expect(screen.getByTestId("material-slider").props.colors).toEqual({
      thumbColor: "#333333",
      activeTrackColor: "#111111",
      inactiveTrackColor: "#222222",
      activeTickColor: "#444444",
      inactiveTickColor: "#555555",
      disabledThumbColor: "#333333",
      disabledActiveTrackColor: "#111111",
      disabledInactiveTrackColor: "#222222",
      disabledActiveTickColor: "#444444",
      disabledInactiveTickColor: "#555555",
    });
  });

  it("counts the stops between the two ends, and turns `disabled` into `enabled`", async () => {
    await render(<NativeSlider {...nativeProps} disabled />);
    const slider = screen.getByTestId("material-slider");
    expect(slider.props.steps).toBe(9);
    expect(slider.props.min).toBe(0);
    expect(slider.props.max).toBe(10);
    expect(slider.props.enabled).toBe(false);
  });

  it("names the Material slider with its accessibilityLabel", async () => {
    const { rerender } = await render(<NativeSlider {...nativeProps} />);
    expect(screen.getByTestId("material-slider").props.modifiers).toBeUndefined();
    await rerender(<NativeSlider {...nativeProps} accessibilityLabel="Volume" />);
    expect(screen.getByTestId("material-slider").props.modifiers).toEqual([
      { semantics: { contentDescription: "Volume" } },
    ]);
  });

  it("is continuous when the step is zero", async () => {
    await render(<NativeSlider {...nativeProps} step={0} />);
    expect(screen.getByTestId("material-slider").props.steps).toBe(0);
  });
});
