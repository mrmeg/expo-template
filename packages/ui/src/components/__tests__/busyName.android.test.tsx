/**
 * Android keeps "busy" as a control's name after it stops being busy, unless
 * the control has an `accessibilityLabel` (see `lib/busyState`). So a spinner
 * is only told to Android when there is a label; iOS is always told.
 */
import "@/test/mockTheme";

import React from "react";
import { Platform } from "react-native";
import { cleanup, render, screen } from "@testing-library/react-native";
import { Button } from "../Button";
import { Progress } from "../Progress";
import { Switch } from "../Switch";
import { Toggle } from "../Toggle";
import { StyledText } from "../StyledText";

const busyOf = (role: "button" | "switch" | "progressbar") => screen.getByRole(role).props.accessibilityState?.busy;

describe("busy controls on Android", () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    Platform.OS = "android";
  });

  afterEach(async () => {
    await cleanup();
    Platform.OS = originalOS;
  });

  it("a button named by its text is never busy, and still disabled while loading", async () => {
    await render(<Button text="Save changes" loading />);

    const button = screen.getByRole("button", { name: "Save changes" });
    expect(button.props.accessibilityState.busy).toBeUndefined();
    expect(button.props.accessibilityState.disabled).toBe(true);
  });

  it("a button, a switch and a toggle with a label are busy while loading and not after", async () => {
    const { rerender } = await render(<Button accessibilityLabel="Save changes" text="Save" loading />);
    expect(busyOf("button")).toBe(true);
    await rerender(<Button accessibilityLabel="Save changes" text="Save" />);
    expect(busyOf("button")).toBe(false);
    await rerender(<Button aria-label="Save changes" text="Save" loading />);
    expect(busyOf("button")).toBe(true);
    await rerender(<Toggle aria-label="Bold" pressed={false} onPressedChange={() => {}} loading />);
    expect(busyOf("switch")).toBe(true);
    await rerender(<Switch accessibilityLabel="Reminders" checked={false} onCheckedChange={() => {}} loading />);
    expect(busyOf("switch")).toBe(true);
  });

  it("a switch, a toggle and a progress bar without a label are never busy", async () => {
    const { rerender } = await render(
      <Toggle pressed={false} onPressedChange={() => {}} loading>
        <StyledText>Bold</StyledText>
      </Toggle>,
    );
    expect(busyOf("switch")).toBeUndefined();
    await rerender(<Switch checked={false} onCheckedChange={() => {}} loading />);
    expect(busyOf("switch")).toBeUndefined();
    await rerender(<Progress />);
    expect(busyOf("progressbar")).toBeUndefined();
  });

  it("iOS is told with or without a label", async () => {
    Platform.OS = "ios";
    await render(<Button text="Save changes" loading />);
    expect(busyOf("button")).toBe(true);
  });
});
