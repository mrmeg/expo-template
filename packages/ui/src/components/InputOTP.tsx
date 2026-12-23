import React, { useRef, useState, useCallback } from "react";
import {
  View,
  TextInput as RNTextInput,
  Keyboard,
  Pressable,
  StyleSheet,
  Platform,
  StyleProp,
  ViewStyle,
} from "react-native";
import { useTheme } from "../hooks/useTheme";
import { useShape } from "../hooks/useShape";
import { spacing } from "../constants/spacing";
import { StyledText } from "./StyledText";
import { createThemedStyles } from "../lib/themedStyles";
import { FieldErrorRegion, useFieldErrorAnnouncement } from "../lib/fieldError";
import { stateSurfaceProps } from "../lib/stateSurface";
import { verticalSlopFor } from "../lib/webHitTarget";
import { translateText } from "../lib/i18n";
import type { Theme } from "../constants/colors";

export interface InputOTPProps {
  /**
   * Number of OTP cells
   * @default 6
   */
  length?: number;
  /**
   * Current value
   * @default ""
   */
  value?: string;
  /**
   * Called when the value changes
   */
  onChangeText?: (value: string) => void;
  /**
   * Called when all cells are filled
   */
  onComplete?: (value: string) => void;
  /**
   * Whether the input is in an error state
   * @default false
   */
  error?: boolean;
  /**
   * Error message displayed below the cells. Screen readers hear it when it
   * appears or changes.
   */
  errorText?: string;
  /**
   * Whether the input is disabled
   * @default false
   */
  disabled?: boolean;
  /**
   * Whether to auto-focus the input on mount
   * @default false
   */
  autoFocus?: boolean;
  /**
   * Whether to mask the input with bullet characters
   * @default false
   */
  secureTextEntry?: boolean;
  /**
   * Input mode for the keyboard
   * @default "numeric"
   */
  inputMode?: "numeric" | "text";
  /**
   * Custom style override for the container
   */
  style?: StyleProp<ViewStyle>;
  /**
   * Style for every cell: its `borderColor`, `borderWidth`, `borderRadius` or
   * `backgroundColor`. Cells draw their edge in the theme's `input` color, and
   * the error color still wins over a `borderColor` set here.
   */
  cellStyle?: StyleProp<ViewStyle>;
  /**
   * Style merged on top of `cellStyle` for the cell that takes the next
   * character while the code is focused (the name `TextInput` uses for its
   * focused state).
   */
  focusedStyle?: StyleProp<ViewStyle>;
  /**
   * Accessible name for the hidden input.
   * @default translateText("otp.input", "Verification code input")
   */
  accessibilityLabel?: string;
  /**
   * Accessible name for each cell. Gets the cell's position, counted from 1,
   * and the number of cells.
   * @default (position, total) => translateText("otp.digit", `Digit ${position} of ${total}`)
   */
  cellLabel?: (position: number, total: number) => string;
}

const CELL_WIDTH = 36;
const CELL_HEIGHT = 40;
/** Gap between cells (`cellRow`). */
const CELL_GAP = spacing.sm;
/**
 * Native touch target for a cell: vertical slop from the drawn 40 to
 * `spacing.touchTarget`, and sideways half the gap, so neighbouring cells
 * meet without overlapping (every cell focuses the same input anyway).
 */
const CELL_HIT_SLOP = {
  top: verticalSlopFor(CELL_HEIGHT),
  bottom: verticalSlopFor(CELL_HEIGHT),
  left: Math.min(CELL_GAP / 2, verticalSlopFor(CELL_WIDTH)),
  right: Math.min(CELL_GAP / 2, verticalSlopFor(CELL_WIDTH)),
};
const CELL_FONT_SIZE = 20;
const BULLET = "\u2022";

/**
 * OTP/verification code input with individual character cells.
 *
 * A single hidden TextInput captures keyboard input. Visible cells are
 * Pressable views that focus the hidden input on tap.
 *
 * Usage:
 * ```tsx
 * <InputOTP
 *   length={6}
 *   value={code}
 *   onChangeText={setCode}
 *   onComplete={(code) => verify(code)}
 * />
 * ```
 */
function InputOTP({
  length = 6,
  value = "",
  onChangeText,
  onComplete,
  error = false,
  errorText,
  disabled = false,
  autoFocus = false,
  secureTextEntry = false,
  inputMode = "numeric",
  style: styleOverride,
  cellStyle,
  focusedStyle,
  accessibilityLabel,
  cellLabel,
}: InputOTPProps) {
  const { theme } = useTheme();
  // `ComponentRef<typeof RNTextInput>` rather than RN 0.88's `TextInputInstance`,
  // which RN 0.85/0.86 typings do not export.
  const inputRef = useRef<React.ComponentRef<typeof RNTextInput>>(null);
  const [focused, setFocused] = useState(false);
  const styles = themedStyles(theme);
  const hasError = error || !!errorText;
  useFieldErrorAnnouncement(errorText);

  // Active cell index: next empty cell, or last cell when full
  const activeIndex = Math.min(value.length, length - 1);

  const focusInput = useCallback(() => {
    const input = inputRef.current;
    if (disabled || !input) return;
    // Android's Back hides the keyboard and leaves the input focused, and
    // focusing a focused input does nothing: let go first, or no press on a
    // cell brings the keyboard back.
    if (Platform.OS === "android" && input.isFocused() && !Keyboard.isVisible()) {
      input.blur();
    }
    input.focus();
  }, [disabled]);

  const handleChangeText = useCallback(
    (text: string) => {
      // Filter non-digits when numeric mode
      let filtered = text;
      if (inputMode === "numeric") {
        filtered = text.replace(/[^0-9]/g, "");
      }

      // Truncate to length
      const truncated = filtered.slice(0, length);

      onChangeText?.(truncated);

      if (truncated.length === length) {
        onComplete?.(truncated);
      }
    },
    [inputMode, length, onChangeText, onComplete],
  );

  const handleKeyPress = useCallback(
    (e: { nativeEvent: { key: string } }) => {
      if (e.nativeEvent.key === "Backspace" && value.length === 0) {
        // Already empty, nothing to do
        return;
      }
    },
    [value],
  );

  const markOtpFocused = useCallback(() => {
    setFocused(true);
  }, []);

  const markOtpBlurred = useCallback(() => {
    setFocused(false);
  }, []);

  return (
    <View style={StyleSheet.flatten([styles.container, styleOverride])}>
      {/* Hidden input */}
      <RNTextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChangeText}
        onKeyPress={handleKeyPress}
        onFocus={markOtpFocused}
        onBlur={markOtpBlurred}
        maxLength={length}
        autoFocus={autoFocus}
        editable={!disabled}
        inputMode={inputMode}
        // Android only recognises the `sms-otp` autofill hint; iOS and web use
        // `one-time-code` + `oneTimeCode` to offer codes from Messages / Mail.
        autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
        textContentType="oneTimeCode"
        caretHidden
        style={styles.hiddenInput}
        accessibilityLabel={
          accessibilityLabel ??
          translateText("otp.input", "Verification code input") ??
          "Verification code input"
        }
        aria-invalid={hasError}
        importantForAccessibility="yes"
      />

      {/* Visible cells */}
      <View style={styles.cellRow}>
        {Array.from({ length }, (_, index) => {
          const char = value[index] ?? "";
          const isActive = focused && index === activeIndex;
          const displayChar = char
            ? secureTextEntry
              ? BULLET
              : char
            : "";

          return (
            <OTPCell
              key={index}
              index={index}
              total={length}
              label={cellLabel?.(index + 1, length)}
              char={displayChar}
              isActive={isActive}
              hasError={hasError}
              disabled={disabled}
              theme={theme}
              cellStyle={cellStyle}
              focusedStyle={focusedStyle}
              onPress={focusInput}
            />
          );
        })}
      </View>

      {/* Error text */}
      <FieldErrorRegion>
        {!!errorText && (
          <StyledText style={styles.errorText}>
            {errorText}
          </StyledText>
        )}
      </FieldErrorRegion>
    </View>
  );
}

/**
 * Individual OTP cell with animated border.
 */
interface OTPCellProps {
  index: number;
  total: number;
  /** The caller's name for this cell (`cellLabel`), if it gave one. */
  label?: string;
  char: string;
  isActive: boolean;
  hasError: boolean;
  disabled: boolean;
  theme: Theme;
  cellStyle?: StyleProp<ViewStyle>;
  focusedStyle?: StyleProp<ViewStyle>;
  onPress: () => void;
}

function OTPCell({
  index,
  total,
  label,
  char,
  isActive,
  hasError,
  disabled,
  theme,
  cellStyle,
  focusedStyle,
  onPress,
}: OTPCellProps) {
  // borderWidth is a layout property — animating it forces a JS-thread layout
  // pass every frame. The 1↔2px and color changes read as instant for OTP
  // cells, so compute both during render.
  const borderWidth = isActive && !hasError ? 2 : 1;
  // Host-app `setShape({ input })`: cells share the TextInput radius.
  const inputShape = useShape("input");
  const borderColor = hasError
    ? theme.colors.destructive
    : isActive
      ? theme.colors.primary
      : theme.colors.input;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={
        label ??
        translateText("otp.digit", `Digit ${index + 1} of ${total}`, { n: index + 1, total }) ??
        `Digit ${index + 1} of ${total}`
      }
      accessibilityState={{ disabled }}
      hitSlop={CELL_HIT_SLOP}
    >
      <View
        {...stateSurfaceProps()}
        style={[
          {
            // `min*`: a character scaled up by the system text size grows the
            // cell instead of clipping; at the default size nothing moves.
            minWidth: CELL_WIDTH,
            minHeight: CELL_HEIGHT,
            borderRadius: inputShape?.borderRadius ?? spacing.radiusSm,
            borderWidth,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: "transparent",
            opacity: disabled ? 0.5 : 1,
            borderColor,
          },
          cellStyle,
          isActive && focusedStyle,
          // The error color wins over a caller's `borderColor`, as on `TextInput`.
          hasError && { borderColor },
        ]}
      >
        <StyledText
          selectable={false}
          fontWeight="semibold"
          style={{
            fontSize: CELL_FONT_SIZE,
            color: theme.colors.text,
            textAlign: "center",
            lineHeight: CELL_FONT_SIZE * 1.2,
          }}
        >
          {char}
        </StyledText>
      </View>
    </Pressable>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      alignItems: "center",
    },
    hiddenInput: {
      position: "absolute",
      width: 1,
      height: 1,
      opacity: 0,
      ...(Platform.OS === "web" && { caretColor: "transparent" as any }),
    },
    cellRow: {
      flexDirection: "row",
      gap: CELL_GAP,
    },
    errorText: {
      // Regular weight — StyledText's default resolves the family through the
      // theme store, so no hardcoded fontFamily here.
      fontSize: 12,
      color: theme.colors.destructive,
      marginTop: spacing.xs,
    },
  });

const themedStyles = /*#__PURE__*/ createThemedStyles(createStyles);

export { InputOTP };
