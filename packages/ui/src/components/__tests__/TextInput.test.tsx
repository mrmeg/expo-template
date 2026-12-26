/**
 * TextInput component tests
 */

import React from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { TextInput } from "../TextInput";
import { Icon } from "../Icon";
import { StyledText } from "../StyledText";
import { spacing } from "../../constants/spacing";
import { configureExpoUiI18n } from "../../lib/i18n";
import { useThemeStore } from "../../state/themeStore";

// Mock useTheme hook
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        background: "#FFFFFF",
        foreground: "#0F172A",
        card: "#F8FAFC",
        cardForeground: "#0F172A",
        popover: "#FFFFFF",
        popoverForeground: "#0F172A",
        text: "#0F172A",
        textDim: "#64748B",
        primary: "#14B8A6",
        primaryForeground: "#FFFFFF",
        secondary: "#6366F1",
        secondaryForeground: "#FFFFFF",
        muted: "#F1F5F9",
        mutedForeground: "#64748B",
        destructive: "#EF4444",
        destructiveForeground: "#FFFFFF",
        success: "#22C55E",
        warning: "#F59E0B",
        border: "#E2E8F0",
        input: "#E2E8F0",
        ring: "#A1A1AA",
        overlay: "rgba(0, 0, 0, 0.5)",
      },
    },
    scheme: "light",
    getShadowStyle: () => ({}),
    getFocusRingStyle: () => ({}),
    getContrastingColor: (bg: string, light: string, dark: string) => {
      return bg === "#FFFFFF" || bg === "transparent" ? dark : light;
    },
  }),
}));

describe("TextInput", () => {
  describe("Rendering", () => {
    it("renders with placeholder", async () => {
      await render(<TextInput placeholder="Enter text" />);

      expect(screen.getByPlaceholderText("Enter text")).toBeTruthy();
    });

    it("renders with label", async () => {
      await render(<TextInput label="Username" placeholder="Enter username" />);

      // The native field carries the label, so the visible text is hidden from
      // assistive tech (see "Accessibility").
      expect(screen.getByText("Username", { includeHiddenElements: true })).toBeTruthy();
    });

    it("renders with value", async () => {
      await render(<TextInput value="Test value" />);

      expect(screen.getByDisplayValue("Test value")).toBeTruthy();
    });
  });

  describe("Interactions", () => {
    it("calls onChangeText when text changes", async () => {
      const onChangeText = jest.fn();

      await render(
        <TextInput
          placeholder="Type here"
          onChangeText={onChangeText}
        />
      );

      await fireEvent.changeText(screen.getByPlaceholderText("Type here"), "Hello");

      expect(onChangeText).toHaveBeenCalledWith("Hello");
    });

    it("calls onFocus when focused", async () => {
      const onFocus = jest.fn();

      await render(<TextInput placeholder="Focus me" onFocus={onFocus} />);

      await fireEvent(screen.getByPlaceholderText("Focus me"), "focus");

      expect(onFocus).toHaveBeenCalled();
    });

    it("calls onBlur when blurred", async () => {
      const onBlur = jest.fn();

      await render(<TextInput placeholder="Blur me" onBlur={onBlur} />);

      await fireEvent(screen.getByPlaceholderText("Blur me"), "blur");

      expect(onBlur).toHaveBeenCalled();
    });
  });

  describe("Secure Text Entry", () => {
    it("hides text when secureTextEntry is true", async () => {
      await render(
        <TextInput
          placeholder="Password"
          secureTextEntry
          value="secret"
        />
      );

      const input = screen.getByPlaceholderText("Password");
      expect(input.props.secureTextEntry).toBe(true);
    });

    it("marks the eye icon decorative — the button already says Show/Hide password", async () => {
      await render(
        <TextInput
          placeholder="Password"
          secureTextEntry
          showSecureEntryToggle
          value=""
          onChangeText={() => {}}
        />
      );

      expect(screen.getByLabelText("Show password")).toBeTruthy();
      // Hidden from the accessibility tree: invisible to the default queries…
      expect(screen.queryByTestId("icon-eye")).toBeNull();
      // …and present with the hiding props when hidden elements are included.
      const eye = screen.getByTestId("icon-eye", { includeHiddenElements: true });
      expect(eye.props["aria-hidden"]).toBe(true);
      expect(eye.props.accessible).toBe(false);
    });

    it("toggles visibility via the secure entry toggle", async () => {
      await render(
        <TextInput
          placeholder="Password"
          secureTextEntry
          showSecureEntryToggle
          value="secret"
        />
      );

      expect(screen.getByPlaceholderText("Password").props.secureTextEntry).toBe(true);

      // Tap the eye button -> reveals the text. On iOS the secure and plain
      // flavours are different views, so re-query after each toggle.
      await fireEvent.press(screen.getByLabelText("Show password"));
      expect(screen.getByPlaceholderText("Password").props.secureTextEntry).toBe(false);

      // Tap again -> hides it. Text persists across the toggle.
      await fireEvent.press(screen.getByLabelText("Hide password"));
      const input = screen.getByPlaceholderText("Password");
      expect(input.props.secureTextEntry).toBe(true);
      expect(input.props.value).toBe("secret");
    });

    it("hands focus to the replacement view before unmounting the focused one (iOS)", async () => {
      await render(
        <TextInput
          placeholder="Password"
          secureTextEntry
          showSecureEntryToggle
          value="secret"
        />
      );

      const secureField = screen.getByPlaceholderText("Password");
      await fireEvent(secureField, "focus");

      // While focused, the toggle mounts the plain view alongside the secure one
      // instead of replacing it, so first responder can hand over.
      await fireEvent.press(screen.getByLabelText("Show password"));
      const fields = screen.getAllByPlaceholderText("Password");
      expect(fields).toHaveLength(2);
      const plainField = fields.find((field) => field.props.secureTextEntry === false);
      expect(plainField).toBeDefined();
      expect(plainField?.props.autoFocus).toBe(true);

      // Once the plain view reports focus, the secure one goes away.
      await fireEvent(plainField!, "focus");
      const remaining = screen.getAllByPlaceholderText("Password");
      expect(remaining).toHaveLength(1);
      expect(remaining[0].props.secureTextEntry).toBe(false);
    });

    it("restores text iOS wipes on the first keystroke after hiding the password", async () => {
      const onChangeText = jest.fn();
      await render(
        <TextInput
          placeholder="Password"
          secureTextEntry
          showSecureEntryToggle
          defaultValue="secret"
          onChangeText={onChangeText}
        />
      );

      // Show (handoff to the plain view), then hide (handoff back to a fresh
      // SecureField).
      await fireEvent(screen.getByPlaceholderText("Password"), "focus");
      await fireEvent.press(screen.getByLabelText("Show password"));
      await fireEvent(
        screen.getAllByPlaceholderText("Password").find((f) => f.props.secureTextEntry === false)!,
        "focus"
      );
      await fireEvent.press(screen.getByLabelText("Hide password"));
      const secureField = screen
        .getAllByPlaceholderText("Password")
        .find((f) => f.props.secureTextEntry === true)!;
      await fireEvent(secureField, "focus");

      // UIKit replaces the whole text with the keystroke; the field puts it back.
      await fireEvent.changeText(secureField, "x");
      expect(onChangeText).toHaveBeenLastCalledWith("secretx");

      // Only the first change after the handoff is eligible.
      await fireEvent.changeText(secureField, "y");
      expect(onChangeText).toHaveBeenLastCalledWith("y");
    });

    it("treats an empty first change after hiding as a backspace on the wiped text", async () => {
      const onChangeText = jest.fn();
      await render(
        <TextInput
          placeholder="Password"
          secureTextEntry
          showSecureEntryToggle
          defaultValue="abc"
          onChangeText={onChangeText}
        />
      );
      await fireEvent(screen.getByPlaceholderText("Password"), "focus");
      await fireEvent.press(screen.getByLabelText("Show password"));
      await fireEvent(
        screen.getAllByPlaceholderText("Password").find((f) => f.props.secureTextEntry === false)!,
        "focus"
      );
      await fireEvent.press(screen.getByLabelText("Hide password"));
      const secureField = screen
        .getAllByPlaceholderText("Password")
        .find((f) => f.props.secureTextEntry === true)!;
      await fireEvent(secureField, "focus");

      // iOS wiped "abc", then the delete key hit nothing.
      await fireEvent.changeText(secureField, "");
      expect(onChangeText).toHaveBeenLastCalledWith("ab");
    });

    it("applies a toggle tapped mid-handoff once the handoff settles", async () => {
      jest.useFakeTimers();
      try {
        await render(
          <TextInput placeholder="Password" secureTextEntry showSecureEntryToggle value="secret" />
        );
        await fireEvent(screen.getByPlaceholderText("Password"), "focus");
        await fireEvent.press(screen.getByLabelText("Show password"));
        // Second tap lands before the plain view has taken focus: deferred.
        await fireEvent.press(screen.getByLabelText("Hide password"));
        expect(screen.getAllByPlaceholderText("Password")).toHaveLength(2);

        const plainField = screen
          .getAllByPlaceholderText("Password")
          .find((f) => f.props.secureTextEntry === false)!;
        await fireEvent(plainField, "focus");
        await act(async () => {
          jest.runOnlyPendingTimers();
        });

        // The queued hide started its own handoff back to a SecureField.
        const fields = screen.getAllByPlaceholderText("Password");
        expect(fields).toHaveLength(2);
        expect(fields.find((f) => f.props.secureTextEntry === true)?.props.autoFocus).toBe(true);
      } finally {
        jest.useRealTimers();
      }
    });

    it("cancels out an even number of taps queued during one handoff", async () => {
      jest.useFakeTimers();
      try {
        await render(
          <TextInput placeholder="Password" secureTextEntry showSecureEntryToggle value="secret" />
        );
        await fireEvent(screen.getByPlaceholderText("Password"), "focus");
        await fireEvent.press(screen.getByLabelText("Show password"));
        await fireEvent.press(screen.getByLabelText("Hide password"));
        await fireEvent.press(screen.getByLabelText("Hide password"));

        const plainField = screen
          .getAllByPlaceholderText("Password")
          .find((f) => f.props.secureTextEntry === false)!;
        await fireEvent(plainField, "focus");
        await act(async () => {
          jest.runOnlyPendingTimers();
        });

        const fields = screen.getAllByPlaceholderText("Password");
        expect(fields).toHaveLength(1);
        expect(fields[0].props.secureTextEntry).toBe(false);
      } finally {
        jest.useRealTimers();
      }
    });

    it("undoes the toggle instead of dropping focus when the replacement never focuses", async () => {
      jest.useFakeTimers();
      try {
        const onBlur = jest.fn();
        await render(
          <TextInput
            placeholder="Password"
            secureTextEntry
            showSecureEntryToggle
            value="secret"
            onBlur={onBlur}
          />
        );
        const secureField = screen.getByPlaceholderText("Password");
        await fireEvent(secureField, "focus");
        await fireEvent.press(screen.getByLabelText("Show password"));
        expect(screen.getAllByPlaceholderText("Password")).toHaveLength(2);

        // No focus event from the plain view: the fallback fires.
        await act(async () => {
          jest.advanceTimersByTime(700);
        });

        const fields = screen.getAllByPlaceholderText("Password");
        expect(fields).toHaveLength(1);
        expect(fields[0].props.secureTextEntry).toBe(true);
        expect(screen.getByLabelText("Show password")).toBeTruthy();
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe("Disabled State", () => {
    it("is not editable when editable is false", async () => {
      await render(
        <TextInput placeholder="Disabled" editable={false} />
      );

      const input = screen.getByPlaceholderText("Disabled");
      expect(input.props.editable).toBe(false);
    });
  });

  // Jest resolves `nativeTextField.ios.tsx` (jest-expo's default platform), which
  // turns the field's accessibility props into SwiftUI modifiers; the setup mocks
  // record them as `{ name, value }` and forward `modifiers` to an RN TextInput.
  describe("Accessibility (iOS native field)", () => {
    const labelModifier = (value: string) => ({ name: "accessibilityLabel", value });
    const hintModifier = (value: string) => ({ name: "accessibilityHint", value });
    const announce = () =>
      jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => {});

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("names the field from label and describes it with helperText", async () => {
      await render(<TextInput label="Password" helperText="At least 8 characters" placeholder="Password" />);

      expect(screen.getByPlaceholderText("Password").props.modifiers).toEqual([
        labelModifier("Password"),
        hintModifier("At least 8 characters"),
      ]);
    });

    it("keeps errorText out of the hint, since it is its own element", async () => {
      await render(<TextInput label="Email" errorText="Email is required" placeholder="Email address" />);

      expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual([labelModifier("Email")]);
    });

    // SwiftUI builds a new view when one gains or loses a modifier: a hint that
    // came and went with the error closed the keyboard on the key that caused it.
    it("shows errorText over helperText, and keeps the helper text in the hint", async () => {
      const field = (errorText?: string) => (
        <TextInput label="Email" helperText="We never share it" errorText={errorText} placeholder="Email address" />
      );
      const { rerender } = await render(field());
      const modifiers = [labelModifier("Email"), hintModifier("We never share it")];
      expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual(modifiers);

      await rerender(field("Email is required"));
      expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual(modifiers);
      expect(screen.getByText("Email is required")).toBeTruthy();
      expect(screen.queryByText("We never share it", { includeHiddenElements: true })).toBeNull();
    });

    it("lets a consumer's accessibilityLabel and accessibilityHint win", async () => {
      await render(
        <TextInput
          label="Email"
          helperText="We never share it"
          accessibilityLabel="Work email"
          accessibilityHint="Enter the address you use at work"
          placeholder="Email address"
        />
      );

      expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual([
        labelModifier("Work email"),
        hintModifier("Enter the address you use at work"),
      ]);
    });

    it("adds no accessibility modifiers without label, helperText, errorText or required", async () => {
      await render(<TextInput placeholder="Search" />);

      expect(screen.getByPlaceholderText("Search").props.modifiers).toEqual([]);
    });

    it("names a secure field too", async () => {
      await render(<TextInput label="Password" secureTextEntry placeholder="Password" />);

      const field = screen.getByPlaceholderText("Password");
      expect(field.props.secureTextEntry).toBe(true);
      expect(field.props.modifiers).toEqual([labelModifier("Password")]);
    });

    it("hides the visible label from assistive tech so it is not read twice", async () => {
      await render(<TextInput label="Email" errorText="Email is required" placeholder="Email address" />);

      expect(screen.queryByText("Email")).toBeNull();
      const label = screen.getByText("Email", { includeHiddenElements: true });
      expect(label).toBeTruthy();
      expect(label.parent?.props.accessibilityElementsHidden).toBe(true);
      expect(label.parent?.props.importantForAccessibility).toBe("no-hide-descendants");
    });

    describe("helperText", () => {
      it("is hidden from assistive tech, since the field's hint carries it", async () => {
        await render(<TextInput label="Password" helperText="At least 8 characters" placeholder="Password" />);

        expect(screen.queryByText("At least 8 characters")).toBeNull();
        const helper = screen.getByText("At least 8 characters", { includeHiddenElements: true });
        expect(helper.parent?.props.accessibilityElementsHidden).toBe(true);
        expect(helper.parent?.props.importantForAccessibility).toBe("no-hide-descendants");
      });

      it("stays readable when a consumer's own accessibilityHint replaces it", async () => {
        await render(
          <TextInput
            label="Email"
            helperText="We never share it"
            accessibilityHint="Enter the address you use at work"
            placeholder="Email address"
          />
        );

        expect(screen.getByText("We never share it")).toBeTruthy();
      });

      it("treats a null accessibilityHint like an omitted one", async () => {
        await render(
          <TextInput
            label="Email"
            helperText="We never share it"
            accessibilityHint={null as unknown as string}
            placeholder="Email address"
          />
        );

        expect(screen.queryByText("We never share it")).toBeNull();
        expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual([
          labelModifier("Email"),
          hintModifier("We never share it"),
        ]);
      });
    });

    describe("errorText", () => {
      it("stays in the accessibility tree as its own element, never hidden", async () => {
        await render(<TextInput label="Email" errorText="Email is required" placeholder="Email address" />);

        const error = screen.getByText("Email is required");
        expect(error.props.accessibilityElementsHidden).toBeFalsy();
        expect(error.parent?.props.accessibilityElementsHidden).toBeFalsy();
        expect(error.parent?.props.importantForAccessibility).not.toBe("no-hide-descendants");
      });

      it("is announced when it appears", async () => {
        const spy = announce();
        const { rerender } = await render(<TextInput label="Email" placeholder="Email address" />);
        expect(spy).not.toHaveBeenCalled();

        await rerender(<TextInput label="Email" errorText="Email is required" placeholder="Email address" />);

        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith("Email is required", { queue: true });
      });

      // iOS cuts off a plain announcement when the next one comes, so a submit
      // that failed three fields was heard as one.
      it("waits its turn behind the other fields of a failed submit", async () => {
        const spy = announce();
        const form = (errors: { email?: string; password?: string }) => (
          <View>
            <TextInput label="Email" errorText={errors.email} placeholder="Email address" />
            <TextInput label="Password" errorText={errors.password} placeholder="Password" />
          </View>
        );
        const { rerender } = await render(form({}));

        await rerender(form({ email: "Email is required", password: "Password is required" }));

        expect(spy.mock.calls).toEqual([
          ["Email is required", { queue: true }],
          ["Password is required", { queue: true }],
        ]);
      });

      it("is announced again when the message changes, and not when it clears", async () => {
        const spy = announce();
        const { rerender } = await render(
          <TextInput label="Email" errorText="Email is required" placeholder="Email address" />
        );
        // Showing on mount is the baseline, read when the user reaches it.
        expect(spy).not.toHaveBeenCalled();

        await rerender(<TextInput label="Email" errorText="Enter a valid email" placeholder="Email address" />);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenLastCalledWith("Enter a valid email", { queue: true });

        await rerender(<TextInput label="Email" placeholder="Email address" />);
        expect(spy).toHaveBeenCalledTimes(1);
      });

      it("is not re-announced by unrelated re-renders", async () => {
        const spy = announce();
        const { rerender } = await render(<TextInput label="Email" placeholder="Email address" />);
        await rerender(<TextInput label="Email" errorText="Email is required" placeholder="Email address" />);
        await rerender(
          <TextInput label="Email" errorText="Email is required" placeholder="Email address" value="a" />
        );

        expect(spy).toHaveBeenCalledTimes(1);
      });

      it("does not announce helperText", async () => {
        const spy = announce();
        const { rerender } = await render(<TextInput label="Email" placeholder="Email address" />);
        await rerender(<TextInput label="Email" helperText="We never share it" placeholder="Email address" />);

        expect(spy).not.toHaveBeenCalled();
      });
    });

    describe("required", () => {
      it("appends ', required' to the helper text in the hint", async () => {
        await render(
          <TextInput label="Password" helperText="At least 8 characters" required placeholder="Password" />
        );

        expect(screen.getByPlaceholderText("Password").props.modifiers).toEqual([
          labelModifier("Password"),
          hintModifier("At least 8 characters, required"),
        ]);
      });

      it("announces required on its own when there is no helper text", async () => {
        await render(<TextInput label="Email" required placeholder="Email address" />);

        expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual([
          labelModifier("Email"),
          hintModifier("required"),
        ]);
      });

      it("keeps required in the hint while an error shows, with the error as its own element", async () => {
        await render(<TextInput label="Email" required errorText="Enter an email" placeholder="Email address" />);

        expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual([
          labelModifier("Email"),
          hintModifier("required"),
        ]);
        expect(screen.getByText("Enter an email")).toBeTruthy();
      });

      it("says requiredHint in place of the English default", async () => {
        await render(
          <TextInput
            label="Correo"
            helperText="Al menos 8 caracteres"
            required
            requiredHint="obligatorio"
            placeholder="Correo"
          />
        );

        expect(screen.getByPlaceholderText("Correo").props.modifiers).toEqual([
          labelModifier("Correo"),
          hintModifier("Al menos 8 caracteres, obligatorio"),
        ]);
      });

      it("does not forward requiredHint to the native field", async () => {
        await render(<TextInput label="Email" required requiredHint="obligatorio" placeholder="Email address" />);

        expect(screen.getByPlaceholderText("Email address").props).not.toHaveProperty("requiredHint");
      });

      it("ignores requiredHint when the field is not required", async () => {
        await render(<TextInput label="Email" requiredHint="obligatorio" placeholder="Email address" />);

        expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual([labelModifier("Email")]);
      });

      it("keeps the field's name plain, so label selectors still match", async () => {
        await render(<TextInput label="Email" required placeholder="Email address" />);

        expect(screen.getByPlaceholderText("Email address").props.modifiers[0]).toEqual(labelModifier("Email"));
      });

      it("still hides the visible ' *' with the label rather than reading it", async () => {
        await render(<TextInput label="Email" required placeholder="Email address" />);

        // The label and its " *" share one hidden container: nothing reads the star.
        const label = screen.getByText(/Email/, { includeHiddenElements: true });
        expect(label.parent?.props.accessibilityElementsHidden).toBe(true);
        expect(screen.queryByText(/\*/)).toBeNull();
        expect(screen.getByText(/\*/, { includeHiddenElements: true })).toBeTruthy();
      });

      it("leaves a consumer's own accessibilityHint untouched", async () => {
        await render(
          <TextInput label="Email" required accessibilityHint="Enter the address you use at work" placeholder="Email address" />
        );

        expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual([
          labelModifier("Email"),
          hintModifier("Enter the address you use at work"),
        ]);
      });

      it("adds nothing to the hint when the field is not required", async () => {
        await render(<TextInput label="Email" helperText="We never share it" placeholder="Email address" />);

        expect(screen.getByPlaceholderText("Email address").props.modifiers).toEqual([
          labelModifier("Email"),
          hintModifier("We never share it"),
        ]);
      });
    });
  });

  describe("Inline slots on native (leftElement, rightElement, clearable)", () => {
    it("renders leftElement inside the outlined surface before the field, flexing the host so text does not overlap", async () => {
      await render(
        <TextInput
          placeholder="Search items"
          leftElement={<Icon name="user" size={18} color="mutedForeground" />}
        />
      );

      const input = screen.getByPlaceholderText("Search items");
      const icon = screen.getByTestId("icon-user", { includeHiddenElements: true });
      const host = input.parent!;
      const surface = host.parent!;

      expect(StyleSheet.flatten(surface.props.style)).toMatchObject({
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1,
        overflow: "hidden",
      });
      expect(StyleSheet.flatten(host.props.style)).toMatchObject({ flex: 1 });
      // leftElement sits inside the same surface View, before the Host.
      const children = surface.children as any[];
      const hostIdx = children.indexOf(host);
      expect(hostIdx).toBeGreaterThan(0);
      expect(icon).toBeTruthy();
    });

    it("renders rightElement inside the surface after the field and suppresses it when the password toggle is shown", async () => {
      const { rerender } = await render(
        <TextInput placeholder="Amount" rightElement={<Text testID="unit-tag">USD</Text>} />
      );

      const input = screen.getByPlaceholderText("Amount");
      const host = input.parent!;
      const surface = host.parent!;
      const tag = screen.getByTestId("unit-tag");
      expect(tag).toBeTruthy();
      expect(StyleSheet.flatten(surface.props.style)).toMatchObject({ flexDirection: "row" });
      expect(StyleSheet.flatten(host.props.style)).toMatchObject({ flex: 1 });
      const children = surface.children as any[];
      expect(children.indexOf(host)).toBeLessThan(children.length - 1);

      await rerender(
        <TextInput
          placeholder="Password"
          secureTextEntry
          showSecureEntryToggle
          rightElement={<Text testID="unit-tag">USD</Text>}
        />
      );
      expect(screen.queryByTestId("unit-tag")).toBeNull();
      expect(screen.getByLabelText("Show password")).toBeTruthy();
    });

    it("renders clearable button when non-empty, clears the field on press, and hides when empty/disabled/multiline", async () => {
      const onChangeText = jest.fn();
      const { rerender } = await render(
        <TextInput placeholder="Search" clearable value="shoes" onChangeText={onChangeText} />
      );

      const clearBtn = screen.getByLabelText("Clear input");
      expect(clearBtn).toBeTruthy();
      await fireEvent.press(clearBtn);
      expect(onChangeText).toHaveBeenCalledWith("");

      await rerender(<TextInput placeholder="Search" clearable value="" onChangeText={onChangeText} />);
      expect(screen.queryByLabelText("Clear input")).toBeNull();

      await rerender(<TextInput placeholder="Search" clearable value="shoes" editable={false} onChangeText={onChangeText} />);
      expect(screen.queryByLabelText("Clear input")).toBeNull();

      await rerender(<TextInput placeholder="Search" clearable value="shoes" multiline onChangeText={onChangeText} />);
      expect(screen.queryByLabelText("Clear input")).toBeNull();
    });

    it("supports clearable on an uncontrolled native field as text is typed and cleared", async () => {
      const onChangeText = jest.fn();
      await render(<TextInput placeholder="Filter" clearable onChangeText={onChangeText} />);

      expect(screen.queryByLabelText("Clear input")).toBeNull();

      await fireEvent.changeText(screen.getByPlaceholderText("Filter"), "hats");
      expect(screen.getByLabelText("Clear input")).toBeTruthy();

      await fireEvent.press(screen.getByLabelText("Clear input"));
      expect(onChangeText).toHaveBeenLastCalledWith("");
      expect(screen.queryByLabelText("Clear input")).toBeNull();
    });

    it("shows both the clear button and rightElement together when clearable and non-empty", async () => {
      await render(
        <TextInput
          placeholder="Query"
          clearable
          value="abc"
          rightElement={<View testID="trailing-slot" />}
        />
      );

      expect(screen.getByLabelText("Clear input")).toBeTruthy();
      expect(screen.getByTestId("trailing-slot")).toBeTruthy();
    });
  });

  describe("style and focusedStyle on native", () => {
    it("honours minHeight on a multiline field so it does not collapse to one line", async () => {
      await render(
        <TextInput placeholder="Notes" multiline style={{ minHeight: 96 }} />
      );

      const input = screen.getByPlaceholderText("Notes");
      const surfaceStyle = StyleSheet.flatten(input.parent!.parent!.props.style);
      expect(surfaceStyle.minHeight).toBe(96);
    });

    it("honours height on a single-line field and keeps content vertically centered", async () => {
      await render(
        <TextInput placeholder="Code" style={{ height: 52 }} />
      );

      const input = screen.getByPlaceholderText("Code");
      const surfaceStyle = StyleSheet.flatten(input.parent!.parent!.props.style);
      expect(surfaceStyle.height).toBe(52);
      expect(surfaceStyle.justifyContent).toBe("center");
    });

    it("lets rows and numberOfLines win over style.minHeight and style.height on multiline fields", async () => {
      const { rerender } = await render(
        <TextInput placeholder="Notes" multiline rows={4} style={{ minHeight: 120, height: 120 }} />
      );

      let input = screen.getByPlaceholderText("Notes");
      let surfaceStyle = StyleSheet.flatten(input.parent!.parent!.props.style);
      expect(input.props.rows).toBe(4);
      expect(surfaceStyle.minHeight).toBeUndefined();
      expect(surfaceStyle.height).toBeUndefined();

      await rerender(
        <TextInput placeholder="Notes" multiline numberOfLines={3} style={{ minHeight: 120, height: 120 }} />
      );
      input = screen.getByPlaceholderText("Notes");
      surfaceStyle = StyleSheet.flatten(input.parent!.parent!.props.style);
      expect(input.props.numberOfLines).toBe(3);
      expect(surfaceStyle.minHeight).toBeUndefined();
      expect(surfaceStyle.height).toBeUndefined();
    });

    it("honours style.textAlign and lets the textAlign prop win when both are given", async () => {
      const { rerender } = await render(
        <TextInput placeholder="Invite code" style={{ textAlign: "center" }} />
      );
      expect(screen.getByPlaceholderText("Invite code").props.textAlign).toBe("center");

      await rerender(
        <TextInput placeholder="Invite code" textAlign="right" style={{ textAlign: "center" }} />
      );
      expect(screen.getByPlaceholderText("Invite code").props.textAlign).toBe("right");
    });

    it("forwards typography, padding and surface overrides from style while error border and disabled opacity still win", async () => {
      const { rerender } = await render(
        <TextInput
          placeholder="Custom"
          style={{
            fontSize: 18,
            fontFamily: "BrandSans-Regular",
            fontWeight: "600",
            color: "#112233",
            letterSpacing: 1.5,
            lineHeight: 24,
            paddingHorizontal: spacing.md,
            paddingTop: 12,
            backgroundColor: "#FAFAFA",
            borderColor: "#123456",
            borderWidth: 2,
            borderRadius: 12,
            width: 240,
            marginTop: 8,
            opacity: 0.9,
          }}
        />
      );

      let input = screen.getByPlaceholderText("Custom");
      const [boxStyle, textStyle] = input.props.style;
      expect(boxStyle).toMatchObject({
        paddingHorizontal: spacing.md,
        paddingTop: 12,
      });
      expect(textStyle).toMatchObject({
        fontSize: 18,
        fontFamily: "BrandSans-Regular",
        fontWeight: "600",
        color: "#112233",
        letterSpacing: 1.5,
        lineHeight: 24,
      });
      let surfaceStyle = StyleSheet.flatten(input.parent!.parent!.props.style);
      expect(surfaceStyle).toMatchObject({
        backgroundColor: "#FAFAFA",
        borderColor: "#123456",
        borderWidth: 2,
        borderRadius: 12,
        width: 240,
        marginTop: 8,
        opacity: 0.9,
      });

      await rerender(
        <TextInput
          placeholder="Custom"
          error
          editable={false}
          style={{ borderColor: "#123456", opacity: 0.9 }}
        />
      );
      input = screen.getByPlaceholderText("Custom");
      surfaceStyle = StyleSheet.flatten(input.parent!.parent!.props.style);
      expect(surfaceStyle.borderColor).toBe("#EF4444");
      expect(surfaceStyle.opacity).toBe(0.5);
    });

    it("moves the edge to ring while focused with no focusedStyle, then back, and keeps its width", async () => {
      await render(<TextInput placeholder="Plain" />);

      const surface = () => StyleSheet.flatten(screen.getByPlaceholderText("Plain").parent!.parent!.props.style);
      expect(surface().borderColor).toBe("#E2E8F0");
      const width = surface().borderWidth;

      await fireEvent(screen.getByPlaceholderText("Plain"), "focus");
      expect(surface().borderColor).toBe("#A1A1AA");
      expect(surface().borderWidth).toBe(width);

      await fireEvent(screen.getByPlaceholderText("Plain"), "blur");
      expect(surface().borderColor).toBe("#E2E8F0");
    });

    it("keeps the error edge while focused, and a caller's focusedStyle over the ring", async () => {
      await render(<TextInput placeholder="Bad" errorText="No" />);
      await fireEvent(screen.getByPlaceholderText("Bad"), "focus");
      expect(StyleSheet.flatten(screen.getByPlaceholderText("Bad").parent!.parent!.props.style).borderColor).toBe("#EF4444");
    });

    it("applies focusedStyle while focused and clears it on blur", async () => {
      await render(
        <TextInput
          placeholder="Focus styled"
          style={{ borderColor: "#111111" }}
          focusedStyle={{ borderColor: "#0F766E" }}
        />
      );

      const input = screen.getByPlaceholderText("Focus styled");
      expect(StyleSheet.flatten(input.parent!.parent!.props.style).borderColor).toBe("#111111");

      await fireEvent(input, "focus");
      expect(StyleSheet.flatten(screen.getByPlaceholderText("Focus styled").parent!.parent!.props.style).borderColor).toBe("#0F766E");

      await fireEvent(screen.getByPlaceholderText("Focus styled"), "blur");
      expect(StyleSheet.flatten(screen.getByPlaceholderText("Focus styled").parent!.parent!.props.style).borderColor).toBe("#111111");
    });
  });

  describe("iOS PostScript font names (setFonts / bundled presets)", () => {
    afterEach(async () => {
      await act(async () => {
        useThemeStore.getState().setFonts({});
        useThemeStore.getState().setSansPreset("allo");
      });
    });

    it("resolves bundled Allo presets to PostScript names on iOS TextInput while StyledText keeps expo-font keys", async () => {
      for (const [preset, expectedInput, expectedText] of [
        ["allo", "AlloSharp-Regular", "AlloSharp_400Regular"],
        ["allo-friendly", "AlloFriendly-Regular", "AlloFriendly_400Regular"],
        ["allo-round", "AlloRound-Regular", "AlloRound_400Regular"],
      ] as const) {
        await act(async () => {
          useThemeStore.getState().setSansPreset(preset);
        });
        const { unmount } = await render(
          <>
            <StyledText>Surrounding copy</StyledText>
            <TextInput placeholder="Field" />
          </>
        );
        const [, textStyle] = screen.getByPlaceholderText("Field").props.style;
        expect(textStyle.fontFamily).toBe(expectedInput);
        expect(StyleSheet.flatten(screen.getByText("Surrounding copy").props.style).fontFamily).toBe(expectedText);
        await unmount();
      }
    });

    it("uses an app postScript override on iOS TextInput while StyledText keeps the expo-font key", async () => {
      await act(async () => {
        useThemeStore.getState().setFonts({
          families: {
            sansSerif: {
              regular: "BrandSans_400Regular",
              postScript: { regular: "BrandSans-Regular" },
            },
          },
        });
      });

      await render(
        <>
          <StyledText>Brand copy</StyledText>
          <TextInput placeholder="Email" />
        </>
      );

      const [, textStyle] = screen.getByPlaceholderText("Email").props.style;
      expect(textStyle.fontFamily).toBe("BrandSans-Regular");
      expect(StyleSheet.flatten(screen.getByText("Brand copy").props.style).fontFamily).toBe("BrandSans_400Regular");
    });

    it("keeps the app's family name unchanged when setFonts has no postScript override and keeps non-bundled presets unchanged", async () => {
      await act(async () => {
        useThemeStore.getState().setFonts({
          families: { sansSerif: { regular: "BrandSans_400Regular" } },
        });
      });
      const { rerender } = await render(<TextInput placeholder="Custom" />);
      expect(screen.getByPlaceholderText("Custom").props.style[1].fontFamily).toBe("BrandSans_400Regular");

      await act(async () => {
        useThemeStore.getState().setFonts({});
        useThemeStore.getState().setSansPreset("inter");
      });
      await rerender(<TextInput placeholder="Custom" />);
      expect(screen.getByPlaceholderText("Custom").props.style[1].fontFamily).toBe("Inter_400Regular");
    });

    it("uses an explicit style.fontFamily as given and still omits System", async () => {
      await act(async () => {
        useThemeStore.getState().setFonts({
          families: {
            sansSerif: {
              regular: "BrandSans_400Regular",
              postScript: { regular: "BrandSans-Regular" },
            },
          },
        });
      });
      const { rerender } = await render(
        <TextInput placeholder="Explicit" style={{ fontFamily: "CustomMono-Regular" }} />
      );
      expect(screen.getByPlaceholderText("Explicit").props.style[1].fontFamily).toBe("CustomMono-Regular");

      await rerender(<TextInput placeholder="Explicit" style={{ fontFamily: "System" }} />);
      expect(screen.getByPlaceholderText("Explicit").props.style[1].fontFamily).toBeUndefined();
    });
  });

  describe("Variants on native (underlined / filled bottom border)", () => {
    it("draws a 2 pt bottom border on variant='underlined' with square corners and honours error color", async () => {
      const { rerender } = await render(<TextInput variant="underlined" placeholder="Underlined" />);
      let surface = StyleSheet.flatten(screen.getByPlaceholderText("Underlined").parent!.parent!.props.style);
      expect(surface).toMatchObject({
        borderRadius: 0,
        borderWidth: 0,
        borderBottomWidth: 2,
        borderColor: "#E2E8F0",
      });

      await rerender(<TextInput variant="underlined" placeholder="Underlined" error />);
      surface = StyleSheet.flatten(screen.getByPlaceholderText("Underlined").parent!.parent!.props.style);
      expect(surface).toMatchObject({
        borderWidth: 0,
        borderBottomWidth: 2,
        borderColor: "#EF4444",
      });
    });

    it("draws a 2 pt bottom border on variant='filled' and keeps 1 pt full border on variant='outline'", async () => {
      const { rerender } = await render(<TextInput variant="filled" placeholder="Field" />);
      let surface = StyleSheet.flatten(screen.getByPlaceholderText("Field").parent!.parent!.props.style);
      expect(surface).toMatchObject({
        backgroundColor: "#F8FAFC",
        borderWidth: 0,
        borderBottomWidth: 2,
        borderColor: "#E2E8F0",
      });

      await rerender(<TextInput variant="outline" placeholder="Field" />);
      surface = StyleSheet.flatten(screen.getByPlaceholderText("Field").parent!.parent!.props.style);
      expect(surface.borderWidth).toBe(1);
      expect(surface.borderBottomWidth).toBeUndefined();
    });
  });

  describe("i18n accessibility labels", () => {
    afterEach(() => {
      configureExpoUiI18n(null);
    });

    it("translates clear, password toggle, and required hint labels while letting requiredHint win", async () => {
      const es: Record<string, string> = {
        "input.clear": "Borrar campo",
        "input.showPassword": "Mostrar contraseña",
        "input.hidePassword": "Ocultar contraseña",
        "input.required": "obligatorio",
      };
      configureExpoUiI18n((key) => es[key] ?? key);

      const { rerender } = await render(
        <TextInput label="Name" value="Ada" clearable required placeholder="Name" />
      );
      expect(screen.getByLabelText("Borrar campo")).toBeTruthy();
      expect(screen.getByPlaceholderText("Name").props.modifiers).toContainEqual({
        name: "accessibilityHint",
        value: "obligatorio",
      });

      await rerender(
        <TextInput label="Name" value="Ada" required requiredHint="custom req" placeholder="Name" />
      );
      expect(screen.getByPlaceholderText("Name").props.modifiers).toContainEqual({
        name: "accessibilityHint",
        value: "custom req",
      });

      await rerender(
        <TextInput label="Password" value="secret" secureTextEntry showSecureEntryToggle placeholder="Pass" />
      );
      const toggle = screen.getByLabelText("Mostrar contraseña");
      await fireEvent.press(toggle);
      expect(screen.getByLabelText("Ocultar contraseña")).toBeTruthy();
    });

    it("names the clear button and the password toggle from the field's own props, over the keys", async () => {
      configureExpoUiI18n((key) => ({ "input.clear": "Borrar campo", "input.showPassword": "Mostrar" })[key] ?? key);

      const { rerender } = await render(
        <TextInput label="Search" value="tea" clearable clearLabel="Clear search" placeholder="Search" />
      );
      expect(screen.getByLabelText("Clear search")).toBeTruthy();
      expect(screen.queryByLabelText("Borrar campo")).toBeNull();

      await rerender(
        <TextInput
          label="PIN"
          value="1234"
          secureTextEntry
          showSecureEntryToggle
          showPasswordLabel="Show PIN"
          hidePasswordLabel="Hide PIN"
          placeholder="PIN"
        />
      );
      await fireEvent.press(screen.getByLabelText("Show PIN"));
      expect(screen.getByLabelText("Hide PIN")).toBeTruthy();
      expect(screen.queryByLabelText("Mostrar")).toBeNull();
    });

    it("asks the translator for a control's name only while that control is drawn", async () => {

      const asked: string[] = [];

      configureExpoUiI18n((key) => {

        asked.push(key);

        return key;

      });

      const names = ["input.clear", "input.showPassword", "input.hidePassword"];

      try {

        const { rerender } = await render(<TextInput value="tea" placeholder="Field" />);

        expect(asked.filter((key) => names.includes(key))).toEqual([]);


        await rerender(<TextInput value="tea" clearable placeholder="Field" />);

        expect([...new Set(asked.filter((key) => names.includes(key)))]).toEqual(["input.clear"]);


        asked.length = 0;

        await rerender(<TextInput value="tea" secureTextEntry showSecureEntryToggle placeholder="Field" />);

        expect([...new Set(asked.filter((key) => names.includes(key)))]).toEqual(["input.showPassword"]);

      } finally {

        configureExpoUiI18n(null);

      }

    });


    it("keeps the English names with no props and no translator", async () => {
      const { rerender } = await render(<TextInput label="Name" value="Ada" clearable placeholder="Name" />);
      expect(screen.getByLabelText("Clear input")).toBeTruthy();

      await rerender(
        <TextInput label="Password" value="secret" secureTextEntry showSecureEntryToggle placeholder="Pass" />
      );
      await fireEvent.press(screen.getByLabelText("Show password"));
      expect(screen.getByLabelText("Hide password")).toBeTruthy();
    });
  });
});
