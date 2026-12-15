/**
 * InputOTP on Android: Back hides the keyboard and leaves the hidden input
 * focused, where `focus()` does nothing. A press on a cell has to let go first.
 */
import "@/test/mockTheme";

import React from "react";
import { Keyboard, Platform, TextInput } from "react-native";
import { cleanup, fireEvent, render, screen } from "@testing-library/react-native";
import { InputOTP } from "../InputOTP";

describe("InputOTP (Android)", () => {
  const originalOS = Platform.OS;
  const input = TextInput.prototype as unknown as Record<"focus" | "blur" | "isFocused", jest.Mock>;
  let calls: string[];

  beforeEach(() => {
    Platform.OS = "android";
    calls = [];
    input.focus.mockImplementation(() => void calls.push("focus"));
    input.blur.mockImplementation(() => void calls.push("blur"));
  });

  afterEach(async () => {
    await cleanup();
    jest.restoreAllMocks();
    input.focus.mockReset();
    input.blur.mockReset();
    input.isFocused.mockReset();
    Platform.OS = originalOS;
  });

  async function pressCell({ os = "android", focused, keyboard, disabled = false }: {
    os?: typeof Platform.OS;
    focused: boolean;
    keyboard: boolean;
    disabled?: boolean;
  }) {
    Platform.OS = os;
    input.isFocused.mockReturnValue(focused);
    jest.spyOn(Keyboard, "isVisible").mockReturnValue(keyboard);
    await render(<InputOTP value="" length={4} disabled={disabled} />);
    calls = [];
    await fireEvent.press(screen.getByLabelText("Digit 2 of 4"));
    return calls;
  }

  it("brings the keyboard back after Back hid it", async () => {
    expect(await pressCell({ focused: true, keyboard: false })).toEqual(["blur", "focus"]);
  });

  it("keeps the focus while the keyboard is up", async () => {
    expect(await pressCell({ focused: true, keyboard: true })).toEqual(["focus"]);
  });

  it("only focuses an input that is not focused yet", async () => {
    expect(await pressCell({ focused: false, keyboard: false })).toEqual(["focus"]);
  });

  it("never lets go on iOS, where a hardware keyboard hides the one on screen", async () => {
    expect(await pressCell({ os: "ios", focused: true, keyboard: false })).toEqual(["focus"]);
  });

  it("does nothing when disabled", async () => {
    expect(await pressCell({ focused: true, keyboard: false, disabled: true })).toEqual([]);
  });
});
