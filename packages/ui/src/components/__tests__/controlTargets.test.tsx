/**
 * Native touch targets of the kit's small controls.
 *
 * Each drawn box stays its size; `hitSlop` computed from it reaches
 * `spacing.touchTarget` (44 here: Jest runs as iOS; 48 on Android). Controls
 * that sit flush beside a neighbour take slop only where it cannot overlap
 * that neighbour. Boxes around text use `minHeight`, so a label scaled up by
 * the system text size grows them instead of clipping.
 */

import React from "react";
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { Checkbox } from "../Checkbox";
import { RadioGroup, RadioGroupItem } from "../RadioGroup";
import { Switch } from "../Switch";
import { ThemeSelector } from "../ThemeSelector";
import { InputOTP } from "../InputOTP";
import { TextInput } from "../TextInput";
import { Toggle } from "../Toggle";
import { ToggleGroup, ToggleGroupItem } from "../ToggleGroup";
import { StyledText } from "../StyledText";
import { spacing } from "../../constants/spacing";

jest.mock("../../lib/haptics", () => ({
  hapticLight: jest.fn(),
  hapticSelection: jest.fn(),
  hapticPress: jest.fn(),
  hapticMedium: jest.fn(),
  hapticHeavy: jest.fn(),
}));

// React Native's own Jest setup reports 2, where the boxes grow with the text.
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));

type Insets = { top: number; bottom: number; left: number; right: number };

/** Drawn size plus slop on one axis. */
const reach = (drawn: number, a = 0, b = 0) => drawn + a + b;

describe("small control targets (native)", () => {
  it("is 44 pt in this run (iOS)", () => {
    expect(spacing.touchTarget).toBe(44);
  });

  it("a standalone checkbox reaches the target on both axes from its drawn box", async () => {
    await render(<Checkbox accessibilityLabel="Accept" checked={false} onCheckedChange={() => {}} />);
    const slop = screen.getByRole("checkbox").props.hitSlop as Insets;
    expect(reach(20, slop.top, slop.bottom)).toBe(44);
    expect(reach(20, slop.left, slop.right)).toBe(44);
  });

  it("a small checkbox reaches it too", async () => {
    await render(<Checkbox size="sm" accessibilityLabel="Accept" checked={false} onCheckedChange={() => {}} />);
    const slop = screen.getByRole("checkbox").props.hitSlop as Insets;
    expect(reach(16, slop.top, slop.bottom)).toBeGreaterThanOrEqual(44);
  });

  it("a radio item with no label reaches the target from its drawn circle", async () => {
    await render(
      <RadioGroup value="a" onValueChange={() => {}}>
        <RadioGroupItem value="a" accessibilityLabel="A" />
      </RadioGroup>,
    );
    const slop = screen.getByRole("radio").props.hitSlop as Insets;
    expect(reach(20, slop.top, slop.bottom)).toBe(44);
    expect(reach(20, slop.left, slop.right)).toBe(44);
  });

  it("a switch reaches the target vertically from its 24pt track", async () => {
    await render(<Switch accessibilityLabel="Wi-Fi" checked={false} onCheckedChange={() => {}} />);
    const slop = screen.getByRole("switch").props.hitSlop as Insets;
    expect(reach(24, slop.top, slop.bottom)).toBe(44);
    expect(slop.left).toBe(8);
    expect(slop.right).toBe(8);
  });

  it("caps the switch's inline labels at the default text size (the track cannot grow)", async () => {
    await render(<Switch accessibilityLabel="Wi-Fi" labelOn="On" labelOff="Off" checked onCheckedChange={() => {}} />);
    expect(screen.getByText("On").props.maxFontSizeMultiplier).toBe(1);
    expect(screen.getByText("Off").props.maxFontSizeMultiplier).toBe(1);
  });

  it("theme selector segments reach the target vertically; only the end segments reach sideways", async () => {
    await render(<ThemeSelector value="system" onValueChange={() => {}} />);
    const [first, middle, last] = screen.getAllByRole("radio").map((node) => node.props.hitSlop as Insets);
    // A segment draws 28 tall inside the 32pt track.
    expect(reach(28, first.top, first.bottom)).toBe(44);
    expect(first).toMatchObject({ left: 8, right: 0 });
    expect(middle).toMatchObject({ left: 0, right: 0 });
    expect(last).toMatchObject({ left: 0, right: 8 });
  });

  it("the theme selector track grows with its labels instead of clipping", async () => {
    await render(<ThemeSelector value="system" onValueChange={() => {}} showLabels />);
    const track = StyleSheet.flatten(screen.getByTestId("theme-selector").props.style);
    expect(track.minHeight).toBe(32);
    expect(track.height).toBeUndefined();
  });

  it("OTP cells reach the target vertically and meet across the gap without overlapping", async () => {
    await render(<InputOTP length={4} value="" onChangeText={() => {}} />);
    const slop = screen.getByLabelText("Digit 2 of 4").props.hitSlop as Insets;
    expect(reach(40, slop.top, slop.bottom)).toBe(44);
    expect(slop.left + slop.right).toBeLessThanOrEqual(spacing.sm);
  });

  it("toggle and toggle-group items take vertical-only slop, so neighbours never share a target", async () => {
    await render(
      <>
        <Toggle size="sm" pressed={false} onPressedChange={() => {}} accessibilityLabel="Bold">
          <StyledText>Bold</StyledText>
        </Toggle>
        <ToggleGroup type="single" value="a" onValueChange={() => {}} size="lg">
          <ToggleGroupItem value="a" accessibilityLabel="A"><StyledText>A</StyledText></ToggleGroupItem>
          <ToggleGroupItem value="b" accessibilityLabel="B"><StyledText>B</StyledText></ToggleGroupItem>
        </ToggleGroup>
      </>,
    );
    expect(screen.getByLabelText("Bold").props.hitSlop).toEqual({ top: 6, bottom: 6 });
    expect(screen.getByLabelText("A").props.hitSlop).toEqual({ top: 2, bottom: 2 });
    expect(StyleSheet.flatten(screen.getByLabelText("A").props.style).minHeight).toBe(40);
    expect(StyleSheet.flatten(screen.getByLabelText("A").props.style).height).toBeUndefined();
  });

  it("the clear button reaches the target over the field's padding, never over its text", async () => {
    await render(<TextInput placeholder="Search" clearable value="shoes" onChangeText={() => {}} />);
    const button = screen.getByLabelText("Clear input");
    const slop = button.props.hitSlop as Insets;
    const width = StyleSheet.flatten(button.props.style).minWidth as number;
    expect(reach(24, slop.top, slop.bottom)).toBe(44);
    expect(slop.right).toBe(0);
    // md field: 8pt right padding + 4pt row gap between the text and the button.
    expect(slop.left).toBeLessThanOrEqual(8 + 4);
    expect(width + slop.left).toBeGreaterThanOrEqual(44);
  });

  it("the password reveal button does the same", async () => {
    await render(<TextInput placeholder="Password" secureTextEntry showSecureEntryToggle value="x" onChangeText={() => {}} />);
    const button = screen.getByLabelText("Show password");
    const slop = button.props.hitSlop as Insets;
    const width = StyleSheet.flatten(button.props.style).minWidth as number;
    expect(reach(24, slop.top, slop.bottom)).toBe(44);
    expect(width + slop.left).toBeGreaterThanOrEqual(44);
  });
});
