/**
 * InputOTP component tests
 *
 * Tests cell rendering, autoFocus behavior, and accessibility.
 */

import React from "react";
import { AccessibilityInfo, processColor, StyleSheet } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { InputOTP } from "../InputOTP";
import { configureExpoUiI18n } from "../../lib/i18n";

// Mock useTheme hook
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        text: "#0F172A",
        primary: "#18181B",
        border: "#E2E8F0",
        input: "#94A3B8",
        destructive: "#EF4444",
        muted: "#F1F5F9",
      },
    },
    getShadowStyle: () => ({}),
  }),
}));

// Mock haptics
jest.mock("../../lib/haptics", () => ({
  hapticLight: jest.fn(),
  hapticSelection: jest.fn(),
  hapticPress: jest.fn(),
  hapticMedium: jest.fn(),
  hapticHeavy: jest.fn(),
}));

describe("InputOTP cell style hooks", () => {
  const cellStyles = () =>
    screen.getAllByRole("button").map((cell) => StyleSheet.flatten(cell.children[0] && (cell.children[0] as any).props.style));

  it("draws each cell's edge in the input color and takes cellStyle on top", async () => {
    await render(<InputOTP value="" onChangeText={() => {}} length={3} cellStyle={{ borderColor: "#123456", borderRadius: 2 }} />);

    for (const style of cellStyles()) {
      expect(style.borderColor).toBe("#123456");
      expect(style.borderRadius).toBe(2);
    }
  });

  it("keeps the error color over a caller's cell borderColor", async () => {
    await render(<InputOTP value="" onChangeText={() => {}} length={3} error cellStyle={{ borderColor: "#123456" }} />);

    for (const style of cellStyles()) expect(style.borderColor).toBe("#EF4444");
  });

  it("applies focusedStyle to the cell taking the next digit while the code is focused", async () => {
    await render(
      <InputOTP value="1" onChangeText={() => {}} length={3} focusedStyle={{ borderColor: "#00AA00" }} />,
    );
    expect(cellStyles().map((style) => style.borderColor)).not.toContain("#00AA00");

    await fireEvent(screen.getByLabelText("Verification code input"), "focus");
    expect(cellStyles().map((style) => style.borderColor === "#00AA00")).toEqual([false, true, false]);
  });
});

describe("InputOTP", () => {
  it("renders correct number of cells for default length (6)", async () => {
    await render(<InputOTP value="" onChangeText={() => {}} />);

    // 6 cells should each have a "Digit X of 6" accessibility label
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBe(6);
  });

  it("renders correct number of cells for custom length", async () => {
    await render(<InputOTP value="" onChangeText={() => {}} length={4} />);

    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBe(4);
  });

  it("does not auto-focus by default", async () => {
    await render(<InputOTP value="" onChangeText={() => {}} />);

    // The hidden TextInput should not have autoFocus
    // With autoFocus=false (new default), the input won't grab focus on mount
    const label = screen.getByLabelText("Verification code input");
    expect(label.props.autoFocus).toBe(false);
  });

  it("auto-focuses when explicitly enabled", async () => {
    await render(<InputOTP value="" onChangeText={() => {}} autoFocus />);

    const label = screen.getByLabelText("Verification code input");
    expect(label.props.autoFocus).toBe(true);
  });

  it("renders cells with position accessibility labels", async () => {
    await render(<InputOTP value="" onChangeText={() => {}} length={4} />);

    expect(screen.getByLabelText("Digit 1 of 4")).toBeTruthy();
    expect(screen.getByLabelText("Digit 2 of 4")).toBeTruthy();
    expect(screen.getByLabelText("Digit 3 of 4")).toBeTruthy();
    expect(screen.getByLabelText("Digit 4 of 4")).toBeTruthy();
  });

  it("displays entered characters", async () => {
    await render(<InputOTP value="12" onChangeText={() => {}} length={4} />);

    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
  });

  it("renders error state", async () => {
    await render(<InputOTP value="" onChangeText={() => {}} error errorText="Invalid code" />);

    expect(screen.getByText("Invalid code")).toBeTruthy();
  });

  it("announces an error that appears, and not one already there", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => {});
    const field = (errorText?: string) => <InputOTP value="" onChangeText={() => {}} errorText={errorText} />;
    const { rerender } = await render(field("Invalid code"));
    expect(announce).not.toHaveBeenCalled();

    await rerender(field());
    await rerender(field("That code has expired"));
    expect(announce.mock.calls).toEqual([["That code has expired", { queue: true }]]);
    announce.mockRestore();
  });

  it("calls onComplete when all cells are filled", async () => {
    const onComplete = jest.fn();

    await render(
      <InputOTP value="" onChangeText={() => {}} onComplete={onComplete} length={6} />
    );

    // Simulate typing the full code via the hidden input
    const input = screen.getByLabelText("Verification code input");
    await fireEvent.changeText(input, "123456");

    expect(onComplete).toHaveBeenCalledWith("123456");
  });

  it("translates hidden input and digit labels through configureExpoUiI18n while letting accessibilityLabel win", async () => {
    configureExpoUiI18n((key, options) => {
      if (key === "otp.input") return "Código de verificación";
      if (key === "otp.digit") {
        const { n, total } = options as { n: number; total: number };
        return `Dígito ${n} de ${total}`;
      }
      return key;
    });
    try {
      const { rerender } = await render(<InputOTP value="" onChangeText={() => {}} length={2} />);
      expect(screen.getByLabelText("Código de verificación")).toBeTruthy();
      expect(screen.getByLabelText("Dígito 1 de 2")).toBeTruthy();
      expect(screen.getByLabelText("Dígito 2 de 2")).toBeTruthy();

      await rerender(
        <InputOTP value="" onChangeText={() => {}} length={2} accessibilityLabel="Custom code" />
      );
      expect(screen.getByLabelText("Custom code")).toBeTruthy();
    } finally {
      configureExpoUiI18n(null);
    }
  });

  it("names each cell from cellLabel, over the key", async () => {
    configureExpoUiI18n((key) => (key === "otp.digit" ? "Dígito" : key));
    try {
      await render(
        <InputOTP
          value=""
          onChangeText={() => {}}
          length={3}
          cellLabel={(position, total) => `Box ${position} of ${total}`}
        />
      );
      expect(screen.getByLabelText("Box 1 of 3")).toBeTruthy();
      expect(screen.getByLabelText("Box 3 of 3")).toBeTruthy();
      expect(screen.queryByLabelText("Dígito")).toBeNull();
    } finally {
      configureExpoUiI18n(null);
    }
  });

  it("keeps the English cell names with no prop and no translator", async () => {
    await render(<InputOTP value="" onChangeText={() => {}} length={2} />);
    expect(screen.getByLabelText("Digit 1 of 2")).toBeTruthy();
    expect(screen.getByLabelText("Digit 2 of 2")).toBeTruthy();
  });
});

describe("InputOTP fullWidth", () => {
  it("is one named field with no buttons around it", async () => {
    await render(<InputOTP fullWidth label="Sign-in code" length={8} value="12" testID="code" />);

    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByLabelText("Sign-in code")).toBe(screen.getByTestId("code"));
    expect(screen.getByText("Sign-in code", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("1", { includeHiddenElements: true })).toBeTruthy();
  });

  it("takes a code pasted with a space in it", async () => {
    const onChangeText = jest.fn();
    const onComplete = jest.fn();
    await render(<InputOTP fullWidth length={8} onChangeText={onChangeText} onComplete={onComplete} testID="code" />);

    expect(screen.getByTestId("code").props.maxLength).toBeUndefined();
    await fireEvent.changeText(screen.getByTestId("code"), "1234 5678");
    expect(onChangeText).toHaveBeenCalledWith("12345678");
    expect(onComplete).toHaveBeenCalledWith("12345678");
  });

  it("does not complete again for a digit typed past the last cell", async () => {
    const onComplete = jest.fn();
    await render(<InputOTP fullWidth length={4} value="1234" onComplete={onComplete} testID="code" />);

    await fireEvent.changeText(screen.getByTestId("code"), "12345");
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("shares the width between cells of a full touch target's height", async () => {
    await render(<InputOTP fullWidth length={8} value="1" testID="code" />);

    const cell = StyleSheet.flatten((screen.getByText("1", { includeHiddenElements: true }).parent as any).props.style);
    expect(cell).toMatchObject({ minWidth: 0, minHeight: 44 });
    // Over the cells and touchable: iOS ignores a field at opacity 0.
    const field = StyleSheet.flatten(screen.getByTestId("code").props.style);
    expect(field).toMatchObject({ position: "absolute", top: 0, bottom: 0 });
    // Clear, but not color 0, which Android takes for "no color" and draws black.
    const color = processColor(field.color) as number;
    expect(color >>> 24).toBe(0);
    expect(color).not.toBe(0);
    expect(field.opacity).toBeUndefined();
  });

  it("passes the return key through", async () => {
    const onSubmitEditing = jest.fn();
    await render(<InputOTP fullWidth onSubmitEditing={onSubmitEditing} returnKeyType="go" testID="code" />);

    expect(screen.getByTestId("code").props.returnKeyType).toBe("go");
    await fireEvent(screen.getByTestId("code"), "submitEditing");
    expect(onSubmitEditing).toHaveBeenCalled();
  });
});
