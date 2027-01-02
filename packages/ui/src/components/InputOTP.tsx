import React, { useRef, useState, useCallback } from "react";
import {
  View,
  TextInput as RNTextInput,
  Keyboard,
  Pressable,
  StyleSheet,
  Platform,
  StyleProp,
  TextInputProps,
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
  /**
   * Label drawn above the cells, as on `TextInput`. It also names the input,
   * unless `accessibilityLabel` does.
   */
  label?: string;
  /**
   * Cells share the container's width, `spacing.touchTarget` tall or more, so
   * eight fit a 320 pt phone and six line up with the fields and buttons of a
   * form. The text field itself lies over the cells: a long press opens the
   * system Paste menu, and a screen reader meets one field, not a field and a
   * row of buttons (`cellLabel` is not used).
   * @default false
   */
  fullWidth?: boolean;
  /**
   * Called when the keyboard's return key is pressed.
   */
  onSubmitEditing?: TextInputProps["onSubmitEditing"];
  /**
   * What the keyboard's return key says, where the keyboard has one.
   */
  returnKeyType?: TextInputProps["returnKeyType"];
  /**
   * Test ID of the text field.
   */
  testID?: string;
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
/** The clear field over full-width cells shows no caret, handle or selection. */
const CLEAR_MARKS = {
  cursorColor: "transparent",
  selectionColor: "transparent",
  selectionHandleColor: "transparent",
} as const;
const BULLET = "\u2022";

/**
 * OTP/verification code input with individual character cells.
 *
 * A single hidden TextInput captures keyboard input. Visible cells are
 * Pressable views that focus the hidden input on tap. With `fullWidth` the
 * input is not hidden but clear, and lies over the cells.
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
  label,
  fullWidth = false,
  onSubmitEditing,
  returnKeyType,
  testID,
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

  const handleChangeText = (text: string) => {
    // Digits only in numeric mode, truncated to `length`.
    const next = (inputMode === "numeric" ? text.replace(/[^0-9]/g, "") : text).slice(0, length);
    onChangeText?.(next);
    // A digit typed past the last cell leaves the code as it was. With no
    // `maxLength` in the way (`fullWidth`) it gets here: do not submit twice.
    if (next.length === length && !(fullWidth && next === value)) onComplete?.(next);
  };

  const field = (
    <RNTextInput
      ref={inputRef}
      testID={testID}
      value={value}
      onChangeText={handleChangeText}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onSubmitEditing={onSubmitEditing}
      returnKeyType={returnKeyType}
      // Over the cells a person can paste, and `maxLength` would cut
      // "1234 5678" before its space is dropped.
      maxLength={fullWidth ? undefined : length}
      autoFocus={autoFocus}
      editable={!disabled}
      inputMode={inputMode}
      // Android only recognises the `sms-otp` autofill hint; iOS and web use
      // `one-time-code` + `oneTimeCode` to offer codes from Messages / Mail.
      autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
      textContentType="oneTimeCode"
      // Android offers Paste in an empty field only while its caret is on, so
      // there the caret is clear instead of hidden.
      caretHidden={!fullWidth || Platform.OS !== "android"}
      {...(fullWidth ? CLEAR_MARKS : null)}
      style={fullWidth ? styles.clearInput : styles.hiddenInput}
      accessibilityLabel={
        accessibilityLabel ??
        label ??
        translateText("otp.input", "Verification code input") ??
        "Verification code input"
      }
      aria-invalid={hasError}
      importantForAccessibility="yes"
    />
  );

  const cells = Array.from({ length }, (_, index) => {
    const char = value[index] ?? "";
    const face = (
      <OTPCellFace
        char={char && secureTextEntry ? BULLET : char}
        isActive={focused && index === activeIndex}
        hasError={hasError}
        disabled={disabled}
        fullWidth={fullWidth}
        theme={theme}
        cellStyle={cellStyle}
        focusedStyle={focusedStyle}
      />
    );
    if (fullWidth) {
      return (
        <View key={index} style={styles.cellSlot}>
          {face}
        </View>
      );
    }
    return (
      <Pressable
        key={index}
        onPress={focusInput}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={
          cellLabel?.(index + 1, length) ??
          translateText("otp.digit", `Digit ${index + 1} of ${length}`, { n: index + 1, total: length }) ??
          `Digit ${index + 1} of ${length}`
        }
        accessibilityState={{ disabled }}
        hitSlop={CELL_HIT_SLOP}
      >
        {face}
      </Pressable>
    );
  });

  return (
    <View style={StyleSheet.flatten([styles.container, fullWidth && styles.containerFullWidth, styleOverride])}>
      {!!label && (
        // The input carries the same words, so a screen reader hears them once.
        <View style={styles.label} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <StyledText selectable={false} size="base" fontWeight="medium" style={styles.labelText}>
            {label}
          </StyledText>
        </View>
      )}
      {fullWidth ? (
        <View>
          <View
            style={[styles.cellRow, styles.cellRowUnderField]}
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {cells}
          </View>
          {field}
        </View>
      ) : (
        <>
          {field}
          <View style={styles.cellRow}>{cells}</View>
        </>
      )}

      <FieldErrorRegion>
        {!!errorText && <StyledText style={styles.errorText}>{errorText}</StyledText>}
      </FieldErrorRegion>
    </View>
  );
}

/** One OTP cell as drawn. Its border changes at once, without an animation. */
interface OTPCellFaceProps {
  char: string;
  isActive: boolean;
  hasError: boolean;
  disabled: boolean;
  fullWidth: boolean;
  theme: Theme;
  cellStyle?: StyleProp<ViewStyle>;
  focusedStyle?: StyleProp<ViewStyle>;
}

function OTPCellFace({
  char,
  isActive,
  hasError,
  disabled,
  fullWidth,
  theme,
  cellStyle,
  focusedStyle,
}: OTPCellFaceProps) {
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
    <View
      {...stateSurfaceProps()}
      style={[
        {
          // `min*`: a character scaled up by the system text size grows the
          // cell instead of clipping; at the default size nothing moves.
          minWidth: fullWidth ? 0 : CELL_WIDTH,
          minHeight: fullWidth ? spacing.touchTarget : CELL_HEIGHT,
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
        // A full-width cell cannot grow sideways, so its digit stops at the
        // size that still fits one of eight on a 320 pt phone.
        maxFontSizeMultiplier={fullWidth ? 1.4 : undefined}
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
    containerFullWidth: {
      width: "100%",
      alignItems: "stretch",
    },
    // Covers the cell row, however tall large text makes it. The cells draw the
    // digits, so its own are clear; not opacity 0, which iOS takes no touch on.
    clearInput: {
      ...StyleSheet.absoluteFill,
      padding: 0,
      // Not "transparent": Android reads color 0 as no color at all and prints
      // the code in black, 1 px high, in the first cell. Clear white is a color.
      color: "#ffffff00",
      backgroundColor: "transparent",
      // Safari on iPhone zooms the page in on a field under 16 px.
      fontSize: Platform.OS === "web" ? 16 : 1,
      // A browser paints an autofilled field solid, over the cells.
      ...(Platform.OS === "web" &&
        ({ opacity: 0.001, caretColor: "transparent", outlineStyle: "none" } as object)),
    },
    cellSlot: {
      flex: 1,
      minWidth: 0,
    },
    label: {
      alignSelf: "stretch",
      marginBottom: spacing.xs,
    },
    labelText: {
      color: theme.colors.text,
    },
    cellRow: {
      flexDirection: "row",
      gap: CELL_GAP,
    },
    // Under the field, which takes every press.
    cellRowUnderField: {
      pointerEvents: "none",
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
