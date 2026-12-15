/**
 * InputOTP on Android: Back hides the keyboard and leaves the hidden input
 * focused, where `focus()` does nothing, and `autoFocus` on mount can leave
 * the input focused without a keyboard drawn. Both cases have to let go first.
 */
import "@/test/mockTheme";

import React from "react";
import { Keyboard, Platform, TextInput } from "react-native";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react-native";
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

  describe("autoFocus on mount", () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(async () => {
      await cleanup();
      jest.useRealTimers();
    });

    async function mountAutoFocus({
      os = "android",
      autoFocus = true,
      focused = true,
      keyboard = false,
      disabled = false,
    }: {
      os?: typeof Platform.OS;
      autoFocus?: boolean;
      focused?: boolean;
      keyboard?: boolean;
      disabled?: boolean;
    } = {}) {
      Platform.OS = os;
      input.isFocused.mockReturnValue(focused);
      jest.spyOn(Keyboard, "isVisible").mockReturnValue(keyboard);
      return render(
        <InputOTP value="" length={4} autoFocus={autoFocus} disabled={disabled} />,
      );
    }

    it("lets go and focuses again once when the keyboard did not come up", async () => {
      const { rerender } = await mountAutoFocus({ focused: true, keyboard: false });

      expect(calls).toEqual([]);
      await act(async () => {
        jest.runAllTimers();
      });
      expect(calls).toEqual(["blur", "focus"]);

      await rerender(<InputOTP value="1" length={4} autoFocus error />);
      await act(async () => {
        jest.runAllTimers();
      });
      expect(calls).toEqual(["blur", "focus"]);
    });

    it("does nothing when the keyboard is already up", async () => {
      await mountAutoFocus({ focused: true, keyboard: true });

      await act(async () => {
        jest.runAllTimers();
      });
      expect(calls).toEqual([]);
    });

    it("does nothing when the input is not focused", async () => {
      await mountAutoFocus({ focused: false, keyboard: false });

      await act(async () => {
        jest.runAllTimers();
      });
      expect(calls).toEqual([]);
    });

    it("does nothing without autoFocus", async () => {
      await mountAutoFocus({ autoFocus: false, focused: true, keyboard: false });

      await act(async () => {
        jest.runAllTimers();
      });
      expect(calls).toEqual([]);
    });

    it("does nothing when disabled", async () => {
      await mountAutoFocus({ disabled: true, focused: true, keyboard: false });

      await act(async () => {
        jest.runAllTimers();
      });
      expect(calls).toEqual([]);
    });

    it("does nothing on iOS", async () => {
      await mountAutoFocus({ os: "ios", focused: true, keyboard: false });

      await act(async () => {
        jest.runAllTimers();
      });
      expect(calls).toEqual([]);
    });

    it("does nothing on web", async () => {
      await mountAutoFocus({ os: "web", focused: true, keyboard: false });

      await act(async () => {
        jest.runAllTimers();
      });
      expect(calls).toEqual([]);
    });

    it("clears the timer without warnings when unmounted before the delay", async () => {
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
      const { unmount } = await mountAutoFocus({ focused: true, keyboard: false });

      await unmount();
      await act(async () => {
        jest.runAllTimers();
      });

      expect(calls).toEqual([]);
      expect(input.isFocused).not.toHaveBeenCalled();
      expect(Keyboard.isVisible).not.toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    });
  });
});
