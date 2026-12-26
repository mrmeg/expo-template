import {
  useEffect,
  useCallback,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from "react";
import {
  StyleSheet,
  TextInput as RNTextInput,
  ViewStyle,
  TextStyle,
  TextInputProps,
  StyleProp,
  Platform,
  View,
  Pressable,
} from "react-native";
import {
  Host,
  useNativeState,
  type TextInputRef as ExpoTextInputRef,
} from "@expo/ui";
import { translateText } from "../lib/i18n";
import { NativeTextField, type NativeTextFieldProps } from "./nativeTextField";
import { ANDROID_NATIVE_FIELD_IS_NAMED } from "./nativeFieldLabelSupport";
import { useTheme } from "../hooks/useTheme";
import { shapeRadius, useShape } from "../hooks/useShape";
import { resolveFontStyle, resolvePostScriptFont } from "../constants/fonts";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";
import { useFontStyle } from "../hooks/useFontStyle";
import { useHydrated } from "../hooks/useHydrated";
import { StyledText } from "./StyledText";
import { Icon } from "./Icon";
import { hapticSelection } from "../lib/haptics";
import { useFontSettings } from "../lib/scopeContexts";
import { createThemedStyles } from "../lib/themedStyles";
import { verticalSlopFor } from "../lib/webHitTarget";
import { composeRefs } from "../lib/composeRefs";
import { FieldErrorRegion, useFieldErrorAnnouncement } from "../lib/fieldError";
import { stateSurfaceProps } from "../lib/stateSurface";
import type { Theme } from "../constants/colors";
import { palette } from "../constants/colors";
import {
  clearKeyboardFocusedInput,
  setKeyboardFocusedInput,
  type KeyboardFocusedInputToken,
} from "./keyboardFocusRegistry";
import { useTextInputSurfaceResponder } from "./keyboardDismiss";

/**
 * Size variants for TextInput
 */
export type TextInputSize = "sm" | "md" | "lg";

/**
 * Visual variants for TextInput
 */
export type TextInputVariant = "outline" | "filled" | "underlined";

const NUMERIC_REGEX = /^[0-9]*$/;

/**
 * Write the `@expo/ui` observable text buffer. `set()` is the React
 * Compiler-friendly writer (`@expo/ui` >= 56.0.17); earlier releases in the
 * peer range only have the `value` setter, which calls the same native
 * `setValue`. Kept outside the component so the compiler doesn't see a hook
 * result being mutated, which made it skip `NativeTextInput` entirely.
 */
function writeNativeText(
  state: { value: string; set?: (value: string) => void },
  text: string
): void {
  if (typeof state.set === "function") {
    state.set(text);
  } else {
    state.value = text;
  }
}

type NativeFontWeight = NonNullable<NonNullable<NativeTextFieldProps["textStyle"]>["fontWeight"]>;

const NATIVE_FONT_WEIGHTS: ReadonlySet<string> = new Set([
  "normal",
  "bold",
  "100",
  "200",
  "300",
  "400",
  "500",
  "600",
  "700",
  "800",
  "900",
]);

function normalizeNativeFontWeight(weight: TextStyle["fontWeight"]): NativeFontWeight | undefined {
  if (weight == null) return undefined;
  const key = String(weight);
  return NATIVE_FONT_WEIGHTS.has(key) ? (key as NativeFontWeight) : undefined;
}

function normalizeNativeTextAlign(
  align: TextStyle["textAlign"] | NativeTextFieldProps["textAlign"],
): NativeTextFieldProps["textAlign"] {
  if (align === "start") return "left";
  if (align === "end") return "right";
  return align;
}

function numericPadding(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

const NATIVE_SURFACE_APPEARANCE_KEYS = [
  "backgroundColor",
  "borderColor",
  "borderTopColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderRightColor",
  "borderStartColor",
  "borderEndColor",
  "borderWidth",
  "borderTopWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderRightWidth",
  "borderStartWidth",
  "borderEndWidth",
  "borderRadius",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomLeftRadius",
  "borderBottomRightRadius",
  "borderTopStartRadius",
  "borderTopEndRadius",
  "borderBottomStartRadius",
  "borderBottomEndRadius",
  "borderStyle",
  "opacity",
] as const;

const NATIVE_SURFACE_LAYOUT_KEYS = [
  "maxHeight",
  "width",
  "minWidth",
  "maxWidth",
  "margin",
  "marginHorizontal",
  "marginVertical",
  "marginTop",
  "marginBottom",
  "marginLeft",
  "marginRight",
  "marginStart",
  "marginEnd",
  "alignSelf",
  "flex",
  "flexGrow",
  "flexShrink",
  "flexBasis",
] as const;

const RADIUS_KEY = /^border\w*Radius$/;

/**
 * Every corner radius a style sets, `borderRadius` and single corners alike.
 * The web focus ring is drawn around the field by its wrapper, so the wrapper
 * takes the field's own.
 */
function cornerRadii(style: StyleProp<TextStyle>): ViewStyle {
  return Object.fromEntries(
    Object.entries(StyleSheet.flatten(style) ?? {}).filter(([key]) => RADIUS_KEY.test(key)),
  );
}

/** Platform touch target (44 pt iOS, 48 dp Android); the compact fields sit below it. */
const MIN_TOUCH_TARGET = spacing.touchTarget;

/**
 * What the native field's hint says for a `required` field, unless the app
 * passes its own `requiredHint` or translates `input.required`.
 */
const DEFAULT_REQUIRED_HINT = "required";

const SIZE_CONFIGS: Record<
  TextInputSize,
  {
    height: number;
    fontSize: number;
    paddingVertical: number;
    paddingHorizontal: number;
    /**
     * Symmetric vertical padding for the native (`@expo/ui`) field. Chosen so the
     * field's total height (text line + 2× padding) lands near `height`, but WITHOUT
     * forcing a fixed height — on Android, Compose's BasicTextField decoration box
     * defaults to `contentAlignment = topStart`, so a fixed-height box pins text to
     * the top with the slack falling to the bottom. Sizing via padding centers the
     * text instead. See `boxStyle` in NativeTextInput.
     */
    nativePaddingVertical: number;
  }
> = {
  sm: {
    height: 32,
    fontSize: 13,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    nativePaddingVertical: 7,
  },
  md: {
    height: 36,
    fontSize: 14,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    nativePaddingVertical: 8,
  },
  lg: {
    height: 40,
    fontSize: 15,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    nativePaddingVertical: 10,
  },
};

interface TextInputCustomProps extends TextInputProps {
  /**
   * RNTextInput ref on web; an RN-compatible imperative handle on native.
   *
   * Written as `ComponentRef<typeof RNTextInput>` rather than RN 0.88's
   * `TextInputInstance` alias so the emitted declarations stay valid on
   * RN 0.85/0.86, whose typings do not export that name.
   */
  ref?: Ref<ComponentRef<typeof RNTextInput>>;
  /**
   * Visual variant
   * @default "outline"
   */
  variant?: TextInputVariant;
  /**
   * Size variant
   * @default "md"
   */
  size?: TextInputSize;
  /**
   * Label text displayed above the input
   */
  label?: string;
  /**
   * Helper text displayed below the input
   */
  helperText?: string;
  /**
   * Error message displayed below the input (overrides helperText). Screen
   * readers hear it when it appears or changes.
   */
  errorText?: string;
  /**
   * Whether the input is in an error state
   */
  error?: boolean;
  /**
   * Whether the field is required (shows asterisk). Screen readers hear it as
   * `aria-required` on web and as `requiredHint` in the field's native hint.
   */
  required?: boolean;
  /**
   * What the field's native hint says when `required`, appended after the
   * helper text (", required"), or alone. Native only; web states it with
   * `aria-required`. Ignored when `accessibilityHint` is passed, which is used
   * as written.
   * @default translateText("input.required", "required")
   */
  requiredHint?: string;
  /**
   * Number of rows for multiline input
   */
  rows?: number;
  /**
   * Whether to show the password visibility toggle
   * Only applies when secureTextEntry is true
   */
  showSecureEntryToggle?: boolean;
  /**
   * Custom element to render inside the field before the text on web, iOS, and Android.
   */
  leftElement?: ReactNode;
  /**
   * Custom element to render inside the field after the text on web, iOS, and Android.
   * Suppressed when `showSecureEntryToggle` is active on a `secureTextEntry` field.
   */
  rightElement?: ReactNode;
  /**
   * Shows an X button to clear the input when it has a value.
   * Not shown alongside `showSecureEntryToggle`, on `multiline` inputs, or when disabled.
   * @default false
   */
  clearable?: boolean;
  /**
   * Accessible name for the clear button (`clearable`).
   * @default translateText("input.clear", "Clear input")
   */
  clearLabel?: string;
  /**
   * Accessible name for the password toggle (`showSecureEntryToggle`) while the
   * password is hidden.
   * @default translateText("input.showPassword", "Show password")
   */
  showPasswordLabel?: string;
  /**
   * Accessible name for the password toggle while the password is shown.
   * @default translateText("input.hidePassword", "Hide password")
   */
  hidePasswordLabel?: string;
  /**
   * Accessible name for the error icon a web field shows inside its edge.
   * Native fields have no such icon.
   * @default translateText("input.error", "Error")
   */
  errorLabel?: string;
  /**
   * Wrapper view style
   */
  wrapperStyle?: StyleProp<ViewStyle>;
  /**
   * Field style override.
   *
   * On web this passes straight to `RNTextInput`. On native (iOS and Android),
   * the subset that maps onto the rounded RN surface and the native text field
   * is honoured:
   * - Typography and alignment: `color`, `fontSize`, `fontFamily` (used as
   *   given when passed in `style`; on iOS SwiftUI's `Font.custom` resolves by
   *   PostScript name such as `"Inter-Regular"`, not an `expo-font` alias —
   *   bundled Allo presets resolve their PostScript names automatically and
   *   custom-font apps supply them once via `setFonts` `postScript`, e.g.
   *   `setFonts({ families: { sansSerif: { regular: "Brand_400Regular", postScript: { regular: "Brand-Regular" } } } })`;
   *   `"System"` is omitted so the platform keeps `fontSize`), `fontWeight`
   *   (`"normal"`, `"bold"`, `"100"`-`"900"`, or numeric `100`-`900`),
   *   `lineHeight`, `letterSpacing`, and `textAlign` (the `textAlign` prop wins
   *   when both are given; `"justify"` is unsupported on iOS SwiftUI).
   * - Box sizing and layout: `minHeight`, `height` (both ignored when
   *   `multiline` also passes a positive `rows` or `numberOfLines`, which win),
   *   `maxHeight`, `width`, `minWidth`, `maxWidth`, `margin*`, `alignSelf`, and
   *   `flex`/`flexGrow`/`flexShrink`/`flexBasis`.
   * - Box padding (numeric values only): `padding`, `paddingHorizontal`,
   *   `paddingVertical`, `paddingTop`, `paddingBottom`,
   *   `paddingLeft`/`paddingStart`, and `paddingRight`/`paddingEnd`.
   * - Surface: `backgroundColor`, `border*Color`, `border*Width`,
   *   `border*Radius`, `borderStyle`, and `opacity` (error `borderColor` and
   *   disabled `opacity` still win over caller `style`, matching web).
   *
   * Ignored on native: `fontStyle`, `textTransform`, `textDecoration*`,
   * `fontVariant`, `textShadow*`, `textAlignVertical`, `writingDirection`,
   * `includeFontPadding`, `transform`, `boxShadow`/`shadow*`/`elevation`,
   * non-numeric padding values, and `textAlign: "justify"` on iOS.
   */
  style?: StyleProp<TextStyle>;
  /**
   * Style merged on top of `style` while the input is focused (honours the same
   * style subset as `style` on native).
   */
  focusedStyle?: StyleProp<TextStyle>;
  /**
   * Force light theme colors (useful for dark backgrounds)
   */
  forceLight?: boolean;
}

/**
 * Enhanced TextInput Component
 *
 * Features:
 * - Size variants (sm, md, lg)
 * - Visual variants (outline, filled, underlined)
 * - Error states with error text
 * - Helper text
 * - Required indicator (asterisk)
 * - Left/right custom elements
 * - Password visibility toggle with eye/eye-off icons
 * - Full accessibility support
 * - Disabled state styling
 *
 * Usage:
 * ```tsx
 * // Basic
 * <TextInput label="Email" placeholder="Enter email" />
 *
 * // With error
 * <TextInput
 *   label="Email"
 *   error
 *   errorText="Email is required"
 * />
 *
 * // With helper text
 * <TextInput
 *   label="Password"
 *   helperText="Must be at least 8 characters"
 *   secureTextEntry
 *   showSecureEntryToggle
 * />
 *
 * // With custom elements
 * <TextInput
 *   label="Search"
 *   leftElement={<Icon name="search" size={20} />}
 * />
 * ```
 */
export function TextInput(props: TextInputCustomProps) {
  // On iOS/Android, route to the native @expo/ui field for flicker-free,
  // platform-native text editing. Web keeps the full-featured RN implementation
  // (no flicker problem there, and it preserves every in-field affordance).
  if (Platform.OS !== "web") {
    return <NativeTextInput {...props} />;
  }
  return <WebTextInput {...props} />;
}

/**
 * Web / fallback implementation — the original React Native TextInput with the
 * complete chrome (variants, sizes, overlays, password toggle, clear button,
 * error icon). Unchanged from the pre-native version.
 */
function WebTextInput({
  variant = "outline",
  size = "md",
  label,
  helperText,
  errorText,
  error,
  required,
  // Native-only (the native hint); web states `required` with `aria-required`.
  // Destructured so it is not forwarded to the DOM input.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  requiredHint,
  rows,
  showSecureEntryToggle,
  leftElement,
  rightElement,
  clearable = false,
  clearLabel,
  showPasswordLabel,
  hidePasswordLabel,
  errorLabel,
  wrapperStyle,
  focusedStyle,
  forceLight,
  secureTextEntry,
  inputMode,
  style,
  onChangeText,
  onFocus,
  onBlur,
  value,
  multiline,
  editable = true,
  ref,
  ...rest
}: TextInputCustomProps) {
  const { theme, getContrastingColor, getFocusRingStyle } = useTheme();
  // Host-app `setShape({ input })`; the underlined variant stays square.
  // The hook runs for every variant: called only for some, a `variant` that
  // changed to or from "underlined" changed the hook order and threw.
  const inputShape = useShape("input");
  const inputRadius = variant === "underlined" ? undefined : shapeRadius(inputShape);
  const styles = themedStyles(theme)[variant][size];
  const inputFont = useFontStyle("regular");
  const [focused, setFocused] = useState(false);
  const [contentHeight, setContentHeight] = useState(0);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const reactId = useId();
  const hydrated = useHydrated();

  const isDisabled = editable === false;
  const hasError = error || !!errorText;

  // The helper/error text describes the field: `aria-describedby` on the input
  // points at the text's `nativeID` (react-native-web has no `accessibilityHint`
  // mapping, so the old hint was dropped). The id is built on the consumer's
  // `nativeID` when given, else `useId()`, and both ends are emitted only once
  // hydrated: `useId()` values differ between Expo Router's server render and
  // hydration (see `useHydrated`), so an id pair emitted from the first render
  // would log a hydration mismatch and link to a stale id.
  const hasDescription = !!(helperText || errorText);
  const descriptionId = hasDescription && hydrated
    ? `${rest.nativeID ?? reactId}-desc`
    : undefined;
  // A consumer's own `aria-describedby` (an IDREF list) is kept, with ours added.
  const describedBy = [rest["aria-describedby"], descriptionId].filter(Boolean).join(" ") || undefined;
  const description = (text: string) => (
    <StyledText
      selectable={false}
      size="sm"
      nativeID={descriptionId}
      style={[styles.helperText, hasError && styles.errorText]}
    >
      {text}
    </StyledText>
  );

  // The caller's own web states, which React Native's types leave out.
  const { "aria-required": ariaRequired, "aria-invalid": ariaInvalid, "aria-disabled": ariaDisabled } =
    rest as { "aria-required"?: boolean; "aria-invalid"?: boolean; "aria-disabled"?: boolean };

  // react-native-web turns `editable={false}` into `readonly` alone, and an
  // `aria-disabled` prop into the native `disabled` too, which would take the
  // field out of the Tab order and its text out of reach. So the state is set
  // on the element itself, after mount.
  const inputRef = useRef<ComponentRef<typeof RNTextInput> | null>(null);
  const composedRef = useMemo(() => composeRefs(inputRef, ref), [ref]);
  const statesDisabled = isDisabled && ariaDisabled === undefined;
  useLayoutEffect(() => {
    if (!statesDisabled) return;
    const node = inputRef.current as unknown as Partial<Pick<Element, "setAttribute" | "removeAttribute">> | null;
    node?.setAttribute?.("aria-disabled", "true");
    return () => node?.removeAttribute?.("aria-disabled");
  }, [statesDisabled]);

  // Determine background color
  const backgroundColor = forceLight
    ? palette.white
    : variant === "filled"
      ? theme.colors.card
      : "transparent";

  // Handle numeric input validation
  const handleNumericChange = (input: string) => {
    if (NUMERIC_REGEX.test(input)) {
      onChangeText?.(input);
    }
  };

  const handleTextChange = (input: string) => {
    onChangeText?.(input);
  };

  const sizeConfig = SIZE_CONFIGS[size];

  // Pre-calculate all values to avoid expensive recalculations on every keystroke
  const borderColor = hasError
    ? theme.colors.destructive
    : focused
      // A forced-light field stays white in dark mode, where `ring` is pale.
      ? forceLight ? "#1f2937" : theme.colors.ring
      : forceLight
        ? "#d1d5db"
        : theme.colors.input;

  const inputPaddingLeft = leftElement
    ? sizeConfig.paddingHorizontal + spacing.xl
    : sizeConfig.paddingHorizontal;

  const hasSecureToggle = !!(secureTextEntry && showSecureEntryToggle);
  const showClearButton = clearable && !hasSecureToggle && !multiline && !isDisabled && !!value;
  // Each name is looked up only for a control that is drawn: a field with
  // neither asks the app's translator for nothing on every keystroke.
  const clearButtonLabel = showClearButton
    ? (clearLabel ?? translateText("input.clear", "Clear input") ?? "Clear input")
    : undefined;
  const passwordToggleLabel = !hasSecureToggle
    ? undefined
    : passwordVisible
      ? (hidePasswordLabel ?? translateText("input.hidePassword", "Hide password") ?? "Hide password")
      : (showPasswordLabel ?? translateText("input.showPassword", "Show password") ?? "Show password");
  const hasRightSlot = !!rightElement || hasSecureToggle || showClearButton;
  const showErrorIcon = hasError && !hasRightSlot && !multiline;

  const inputPaddingRight = hasRightSlot || showErrorIcon
    ? sizeConfig.paddingHorizontal + spacing.xl
    : sizeConfig.paddingHorizontal;

  const textColor = forceLight
    ? "#1f2937"
    : getContrastingColor(
      backgroundColor === "transparent" ? theme.colors.background : backgroundColor,
      theme.colors.text,
      palette.white
    );

  const shouldScroll = multiline && rest.scrollEnabled !== false && contentHeight > 100;

  const showInputFocusRing = (e: any) => {
    setFocused(true);
    onFocus?.(e);
  };

  const hideInputFocusRing = (e: any) => {
    setFocused(false);
    onBlur?.(e);
  };

  const togglePasswordVisible = () => {
    setPasswordVisible(v => !v);
  };

  return (
    <View style={wrapperStyle}>
      {/* Label */}
      {!!label && (
        <View style={styles.labelContainer}>
          <StyledText selectable={false} size="base" fontWeight="medium" style={styles.label}>
            {label}
            {required && <StyledText selectable={false} fontWeight="bold" style={styles.required}> *</StyledText>}
          </StyledText>
        </View>
      )}

      {/* Input Container */}
      <View style={[styles.wrapper, inputRadius, focused && [cornerRadii([style, focusedStyle]), getFocusRingStyle()]]}>
        {/* Left Element */}
        {leftElement && <View style={styles.leftElement}>{leftElement}</View>}

        {/* Text Input */}
        <RNTextInput
          ref={composedRef}
          {...rest}
          editable={editable}
          // react-native-web reads `keyboardType` only when `inputMode` is unset
          // (React Native does the same), so the "text" default applies only
          // when neither is passed; otherwise `keyboardType="email-address"`
          // rendered a plain text field with the plain keyboard.
          inputMode={inputMode ?? (rest.keyboardType == null ? "text" : undefined)}
          multiline={multiline}
          numberOfLines={rows}
          secureTextEntry={secureTextEntry && !passwordVisible}
          onChangeText={
            inputMode === "numeric" ? handleNumericChange : handleTextChange
          }
          onFocus={showInputFocusRing}
          onBlur={hideInputFocusRing}
          onContentSizeChange={(e) =>
            setContentHeight(e.nativeEvent.contentSize.height)
          }
          scrollEnabled={shouldScroll}
          placeholderTextColor={theme.colors.textDim}
          style={[
            styles.input,
            inputRadius,
            // Resolved through the theme store so `setFonts` overrides apply;
            // identical to the old hardcoded regular family by default.
            inputFont,
            {
              backgroundColor,
              borderColor,
              color: textColor,
              fontSize: sizeConfig.fontSize,
              minHeight: multiline ? undefined : sizeConfig.height,
              paddingVertical: sizeConfig.paddingVertical,
              paddingLeft: inputPaddingLeft,
              paddingRight: inputPaddingRight,
            },
            style,
            focused && focusedStyle,
            isDisabled && styles.disabled,
            hasError && styles.error,
            Platform.OS === "web" && { fontSize: Math.max(sizeConfig.fontSize, 16) },
          ]}
          textAlignVertical={multiline ? "top" : "center"}
          value={value}
          // The name stays `aria-label` (via `accessibilityLabel`), not
          // `aria-labelledby` or a `<label for>`: the visible label carries the
          // required " *", so a labelledby name would read "Email star", and
          // `aria-label` names the field from the server render on. A consumer's
          // own `accessibilityLabel` wins, as on native.
          accessibilityLabel={rest.accessibilityLabel ?? label}
          aria-describedby={describedBy}
          accessibilityState={{ disabled: isDisabled }}
          aria-invalid={hasError || (ariaInvalid ?? false)}
          aria-required={required ?? ariaRequired}
        />

        {/* Right Element, Clear Button, or Password Toggle */}
        {showClearButton && !rightElement && (
          <Pressable
            style={styles.clearButton}
            onPress={() => {
              hapticSelection();
              onChangeText?.("");
            }}
            accessibilityLabel={clearButtonLabel}
            accessibilityRole="button"
          >
            <Icon name="x" size={spacing.iconSm} color="textDim" decorative />
          </Pressable>
        )}

        {showClearButton && rightElement && !hasSecureToggle && (
          <View style={styles.rightElements}>
            <Pressable
              onPress={() => {
                hapticSelection();
                onChangeText?.("");
              }}
              accessibilityLabel={clearButtonLabel}
              accessibilityRole="button"
            >
              <Icon name="x" size={spacing.iconSm} color="textDim" decorative />
            </Pressable>
            {rightElement}
          </View>
        )}

        {!showClearButton && rightElement && !hasSecureToggle && (
          <View style={styles.rightElement}>{rightElement}</View>
        )}

        {secureTextEntry && showSecureEntryToggle && (
          <Pressable
            style={styles.passwordToggle}
            onPress={togglePasswordVisible}
            accessibilityLabel={passwordToggleLabel}
            accessibilityRole="button"
          >
            <Icon
              name={passwordVisible ? "eye-off" : "eye"}
              size={spacing.iconSm + 4}
              color="textDim"
              decorative
            />
          </Pressable>
        )}

        {showErrorIcon && (
          <View
            style={[styles.errorIcon, { pointerEvents: "none" }]}
            accessibilityLabel={errorLabel ?? translateText("input.error", "Error") ?? "Error"}
          >
            <Icon
              name="circle-exclamation-point"
              size={spacing.iconSm}
              color="destructive"
              decorative
            />
          </View>
        )}
      </View>

      {/* Helper Text or Error Text: only the error is in the live region. */}
      <FieldErrorRegion>{!!errorText && description(errorText)}</FieldErrorRegion>
      {!errorText && !!helperText && description(helperText)}
    </View>
  );
}

/**
 * Native (iOS / Android) implementation backed by a native text field rendered
 * inside an `@expo/ui` `Host`. The text buffer lives natively (via
 * `useNativeState`), so typing never round-trips through React state —
 * eliminating the cursor flicker seen on controlled RN inputs.
 *
 * The field comes from `./nativeTextField`, a platform-split module. iOS gets
 * a thin wrapper (`nativeTextField.ios.tsx`) around `@expo/ui`'s universal
 * TextInput (SwiftUI `TextField`/`SecureField`, which already reports a password
 * field to the keyboard) that turns the accessibility props into SwiftUI
 * modifiers. Android gets a package-owned port of that universal field built on
 * `@expo/ui/jetpack-compose`'s `BasicTextField` (`nativeTextField.android.tsx`),
 * because the universal Android field maps `secureTextEntry` to a masking
 * transformation only and offers no way to set Compose's `KeyboardType.Password`
 * — the IME saw a plain text field, kept its suggestion strip and learned the
 * password. The port declares a password keyboard for secure fields and keeps it
 * across the eye toggle, so revealing the text never restarts the IME. Metro
 * picks the platform file; TypeScript types all three through the default file.
 *
 * The native field is named from `label` (`accessibilityLabel`: SwiftUI
 * `accessibilityLabel`, Compose `contentDescription`) and described by
 * `helperText` (`accessibilityHint`: SwiftUI `accessibilityHint`, appended to
 * the Compose `contentDescription`), with `requiredHint` (", required")
 * appended when `required`: the visible " *" is hidden with the label, and the
 * name stays plain so label selectors keep matching. A consumer's own
 * `accessibilityLabel` / `accessibilityHint` win, and a consumer's hint is used
 * as written: it carries no `requiredHint`. Because the field carries the
 * label, the visible label `View` is hidden from assistive tech so it is not
 * read twice; the visible helper text is hidden the same way whenever the
 * field's hint carries it (no consumer `accessibilityHint`, and an Android
 * `@expo/ui` that keeps the description).
 *
 * `errorText` is not in the hint. It stays its own accessibility element, so
 * it is reachable whether or not the user has VoiceOver hints on, and it is
 * announced when it appears or changes (`AccessibilityInfo.
 * announceForAccessibilityWithOptions`, queued behind the errors of other
 * fields; a hint change speaks nothing). It is therefore
 * read once by the announcement and once as the next element, never as a hint
 * on top of its own element. The helper text it replaces on screen stays in the
 * hint: taking the hint away would rebuild the SwiftUI field and close the
 * keyboard on the key that brought the error.
 *
 * This path supports label / helper / error text, `leftElement`, `rightElement`,
 * `clearable`, a password visibility toggle laid out as RN siblings beside the
 * native `Host` (never layered over it), and the mappable subset of `style` /
 * `focusedStyle` (see `TextInputCustomProps.style`). Only the automatic
 * `showErrorIcon` remains web-only.
 *
 * On Android `onBlur` is reported only after a forwarded `onFocus`: Compose
 * reports `isFocused=false` on first composition and the field forwards it,
 * so an unguarded consumer saw a blur before any interaction.
 */
function NativeTextInput({
  variant = "outline",
  size = "md",
  label,
  helperText,
  errorText,
  error,
  required,
  requiredHint,
  rows,
  forceLight,
  inputMode,
  onChangeText,
  onFocus,
  onBlur,
  value,
  defaultValue,
  editable = true,
  multiline,
  secureTextEntry,
  showSecureEntryToggle,
  ref,
  wrapperStyle,
  leftElement,
  rightElement,
  clearable = false,
  clearLabel,
  showPasswordLabel,
  hidePasswordLabel,
  // Web-only (the error icon inside the field's edge); destructured so it is
  // not forwarded to the native field.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- named so `...rest` leaves it out
  errorLabel,
  focusedStyle,
  style,
  textAlign,
  accessibilityLabel,
  accessibilityHint,
  ...rest
}: TextInputCustomProps) {
  const { theme, getContrastingColor } = useTheme();
  const inputShape = useShape("input");
  const styles = themedStyles(theme)[variant][size];
  const { fontOverrides, serifPreset, sansPreset } = useFontSettings();
  const defaultNativeFontFamily =
    Platform.OS === "ios"
      ? resolvePostScriptFont(fontOverrides, "sansSerif", "regular", { serifPreset, sansPreset })
      : resolveFontStyle(fontOverrides, "sansSerif", "regular", { serifPreset, sansPreset }).fontFamily;
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const [uncontrolledHasValue, setUncontrolledHasValue] = useState(
    () => (value ?? defaultValue ?? "").length > 0,
  );

  const hasError = error || !!errorText;
  const isDisabled = editable === false;
  const sizeConfig = SIZE_CONFIGS[size];

  // The native field is named from `label` and described by the helper text
  // shown below it, matching what is on screen. A consumer's own props win.
  // With a name on the field, the visible label is hidden from assistive tech
  // below so it is not announced a second time. On Android the name only
  // reaches TalkBack when the installed `@expo/ui` accepts `contentDescription`
  // (57.0.21+, 58.0.8+); below that the field is unnamed natively, so the
  // visible label stays readable.
  const fieldLabel = accessibilityLabel ?? label;
  const fieldCarriesAccessibility = Platform.OS !== "android" || ANDROID_NATIVE_FIELD_IS_NAMED;
  const labelHiddenFromAT = !!fieldLabel && fieldCarriesAccessibility;
  // `errorText` shows instead of `helperText`. The error is never in the hint:
  // hints can be switched off (VoiceOver "Speak Hints") and a changed hint is
  // not announced, so the error is its own element and is announced as it
  // appears. The helper text is the field's hint, and is hidden from assistive
  // tech only when the hint really carries it: a consumer's own hint replaces
  // it (the text is then its only voice), and so does an Android `@expo/ui`
  // that drops the description (as with the label above).
  const helperShown = !errorText && !!helperText;
  const helperHiddenFromAT =
    helperShown && fieldCarriesAccessibility && accessibilityHint == null;
  // `required` has no native channel once the label (and its " *") is hidden, so
  // the hint carries it: ", required" after the helper text, or "required"
  // alone. It goes in the hint, not the name, so `label` stays the field's plain
  // name for selectors and tests. A consumer's own hint is used as written.
  //
  // The helper text stays in the hint while `errorText` stands in its place: a
  // SwiftUI view that gains or loses a modifier is a new view, so dropping the
  // hint took the focus, and the keyboard, on the key that brought or cleared
  // the error.
  const resolvedRequiredHint =
    requiredHint ?? translateText("input.required", DEFAULT_REQUIRED_HINT) ?? DEFAULT_REQUIRED_HINT;
  const derivedHint = [helperText, required ? resolvedRequiredHint : undefined]
    .filter(Boolean)
    .join(", ");
  const fieldHint = accessibilityHint ?? (derivedHint || undefined);

  // A hint change speaks nothing, so an error that appears (or changes after a
  // failed submit) is announced.
  useFieldErrorAnnouncement(errorText);

  // Password visibility toggle. Flipping `secureTextEntry` toggles Compose's
  // visualTransformation in place on Android, but on iOS it selects a different
  // native view (SwiftUI SecureField vs TextField), so React remounts the field
  // and the keyboard drops with a full dismiss + re-present bounce.
  //
  // iOS handoff: while the field is focused, the toggle keeps the OLD view
  // mounted (and visible) and mounts the NEW view hidden with `autoFocus`.
  // UIKit hands first responder from old to new without hiding the keyboard;
  // once the new view reports focus, it takes the layout slot and the old one
  // unmounts. Both views bind the same `state`, so the text carries over.
  const hasSecureToggle = !!(secureTextEntry && showSecureEntryToggle);
  const hasValue = value !== undefined ? value.length > 0 : uncontrolledHasValue;
  const showClearButton = !!(clearable && !hasSecureToggle && !multiline && !isDisabled && hasValue);
  const showRightElement = !!(rightElement && !hasSecureToggle);
  const hasInlineRow = !!leftElement || showRightElement || showClearButton || hasSecureToggle;
  const effectiveSecureTextEntry = !!secureTextEntry && !passwordVisible;
  // Each name is looked up only for a control that is drawn: a field with
  // neither asks the app's translator for nothing on every keystroke.
  const clearButtonLabel = showClearButton
    ? (clearLabel ?? translateText("input.clear", "Clear input") ?? "Clear input")
    : undefined;
  const passwordToggleLabel = !hasSecureToggle
    ? undefined
    : passwordVisible
      ? (hidePasswordLabel ?? translateText("input.hidePassword", "Hide password") ?? "Hide password")
      : (showPasswordLabel ?? translateText("input.showPassword", "Show password") ?? "Show password");
  const [handoff, setHandoff] = useState<{ outgoingSecure: boolean } | null>(null);
  const handoffRef = useRef<{ outgoingSecure: boolean; timer: ReturnType<typeof setTimeout> } | null>(
    null
  );
  const isFocusedRef = useRef(false);
  // Latest flavour for the focus/blur/toggle handlers and the handoff timer,
  // synced after each commit (before any native event can be dispatched)
  // instead of written during render.
  const activeSecureRef = useRef(effectiveSecureTextEntry);
  useLayoutEffect(() => {
    activeSecureRef.current = effectiveSecureTextEntry;
  });
  // Taps that land while a handoff is in flight are counted and applied (by
  // parity) once it settles.
  const queuedTogglesRef = useRef(0);
  const toggleRef = useRef<() => void>(() => {});
  // iOS-only per-flavour mount generation. Bumped whenever a flavour becomes
  // the incoming view so React mounts a FRESH native view (whose `autoFocus`
  // will run) instead of reusing one still unmounting from the previous handoff.
  // State, not a ref: it keys the rendered Host, and the bump lands in the same
  // batch as the `passwordVisible` flip that makes that flavour incoming.
  const [generation, setGeneration] = useState({ secure: 0, plain: 0 });
  // Last text the JS side knows about; see handleChangeText.
  const lastTextRef = useRef<string>(value ?? defaultValue ?? "");
  // Armed when the hide toggle hands focus to the SecureField (iOS); see
  // handleChangeText.
  const restoreAfterSecureHandoffRef = useRef(false);

  // Native text buffer. Seeded once; `value` changes are reconciled below.
  const state = useNativeState<string>(value ?? defaultValue ?? "");

  // Reconcile controlled `value` -> native buffer WITHOUT echoing keystrokes.
  // Only write when the parent's value genuinely diverges (resets, clears,
  // programmatic sets); typing already updated `state` natively.
  useEffect(() => {
    if (value !== undefined && value !== state.value) {
      writeNativeText(state, value);
    }
    if (value !== undefined) lastTextRef.current = value;
  }, [value, state]);

  // The inner ref is the @expo/ui handle; the outward ref is typed as
  // RNTextInput because that's what the public TextInputCustomProps declares.
  // We expose the subset consumers use, plus a `setNativeProps` shim so the
  // uncontrolled AuthTextField can push corrected text into the native buffer.
  // Android keeps one field/ref as visualTransformation changes in place.
  // iOS has one ref per flavour; both are mounted only during a handoff.
  const androidRef = useRef<ExpoTextInputRef>(null);
  const secureRef = useRef<ExpoTextInputRef>(null);
  const plainRef = useRef<ExpoTextInputRef>(null);
  const activeInput = useCallback(() => {
    if (Platform.OS === "android") return androidRef.current;
    return (activeSecureRef.current ? secureRef : plainRef).current;
  }, []);
  const blurAll = useCallback(() => {
    androidRef.current?.blur();
    secureRef.current?.blur();
    plainRef.current?.blur();
  }, []);
  const focusRegistryToken = useMemo<KeyboardFocusedInputToken>(() => ({}), []);

  const finishHandoff = useCallback(() => {
    const pending = handoffRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    handoffRef.current = null;
    setHandoff(null);
    const queued = queuedTogglesRef.current;
    queuedTogglesRef.current = 0;
    if (queued % 2 === 1) {
      // Next tick: let this commit settle first.
      setTimeout(() => toggleRef.current(), 0);
    }
  }, []);

  const parentOnFocus = onFocus as (() => void) | undefined;
  const parentOnBlur = onBlur as (() => void) | undefined;

  // On iOS, ignore focus/blur from the outgoing flavour during a handoff or
  // unmount. Android events always belong to the same mounted field.
  const handleFocus = useCallback(
    (secure: boolean) => {
      if (Platform.OS === "ios" && secure !== activeSecureRef.current) return;
      isFocusedRef.current = true;
      // Register the field's own blur handle for tap-away dismissal
      // (`DismissKeyboard`, `BottomSheet.Content`). RN supports Expo-hosted field
      // interop; this direct ref also targets the actual field inside a native
      // sheet's window.
      setKeyboardFocusedInput(focusRegistryToken, blurAll);
      if (handoffRef.current) {
        // The incoming view took first responder; the parent never saw focus leave.
        restoreAfterSecureHandoffRef.current = secure && lastTextRef.current.length > 0;
        finishHandoff();
        return;
      }
      setFocused(true);
      parentOnFocus?.();
    },
    [blurAll, finishHandoff, focusRegistryToken, parentOnFocus]
  );

  const handleBlur = useCallback(
    (secure: boolean) => {
      if (Platform.OS === "ios" && secure !== activeSecureRef.current) return;
      // Compose reports `isFocused=false` when the field is first composed and
      // the Android field forwards it as a blur. A blur the field never
      // preceded with a focus is not the user leaving the field: keep it from
      // the consumer so blur validation does not flag untouched fields.
      const wasFocused = isFocusedRef.current;
      isFocusedRef.current = false;
      restoreAfterSecureHandoffRef.current = false;
      clearKeyboardFocusedInput(focusRegistryToken);
      if (Platform.OS === "android" && !wasFocused) return;
      setFocused((prev) => (prev ? false : prev));
      parentOnBlur?.();
    },
    [focusRegistryToken, parentOnBlur]
  );

  const togglePasswordVisible = useCallback(() => {
    if (handoffRef.current) {
      // Mid-handoff: flipping now would unmount the view about to take first
      // responder and drop the keyboard. Apply it once the handoff settles.
      queuedTogglesRef.current += 1;
      return;
    }
    restoreAfterSecureHandoffRef.current = false;
    const outgoingSecure = activeSecureRef.current;
    if (Platform.OS === "ios") {
      setGeneration((current) =>
        outgoingSecure
          ? { ...current, plain: current.plain + 1 }
          : { ...current, secure: current.secure + 1 }
      );
    }
    if (Platform.OS === "ios" && isFocusedRef.current) {
      const timer = setTimeout(() => {
        // The incoming view never took first responder. Rather than unmount
        // the focused outgoing view (which would drop the keyboard), undo the
        // toggle so the outgoing flavour stays active; the user can tap again.
        finishHandoff();
        if (!activeInput()?.isFocused()) {
          setPasswordVisible(!outgoingSecure);
          setTimeout(() => {
            // If the outgoing view lost focus in the meantime (e.g. a tap
            // away during the handoff), report the blur its handler ignored.
            if (!activeInput()?.isFocused()) {
              isFocusedRef.current = false;
              clearKeyboardFocusedInput(focusRegistryToken);
              setFocused((prev) => (prev ? false : prev));
              parentOnBlur?.();
            }
          }, 0);
        }
      }, 600);
      handoffRef.current = { outgoingSecure, timer };
      setHandoff({ outgoingSecure });
    }
    setPasswordVisible((v) => !v);
  }, [activeInput, finishHandoff, focusRegistryToken, parentOnBlur]);
  // `finishHandoff` replays queued taps through this ref (it is declared
  // before the toggle it calls). Synced after commit, like `activeSecureRef`.
  useLayoutEffect(() => {
    toggleRef.current = togglePasswordVisible;
  }, [togglePasswordVisible]);

  // iOS clears a secure field's existing text on the first keystroke after it
  // becomes first responder (text it did not see typed). Right after the hide
  // toggle hands focus to the SecureField that reads as "type one character,
  // lose the password", so the wiped text is put back with the keystroke
  // applied. Only the first change after that handoff is eligible. A wipe
  // shows up as a single character that cannot be a backspace of the previous
  // text, or as an empty string (the wipe followed by a backspace that hit
  // nothing) while the previous text had more than one character.
  const handleChangeText = useCallback(
    (text: string) => {
      const previous = lastTextRef.current;
      const armed = restoreAfterSecureHandoffRef.current && previous.length > 0;
      const wipedByKey = armed && text.length === 1 && !previous.startsWith(text);
      const wipedByBackspace = armed && text === "" && previous.length > 1;
      const wiped = wipedByKey || wipedByBackspace;
      restoreAfterSecureHandoffRef.current = false;
      const next = wipedByKey ? previous + text : wipedByBackspace ? previous.slice(0, -1) : text;
      lastTextRef.current = next;
      if (wiped) writeNativeText(state, next);
      if (value === undefined) setUncontrolledHasValue(next.length > 0);
      onChangeText?.(next);
    },
    [onChangeText, state, value]
  );

  const handleClear = useCallback(() => {
    hapticSelection();
    writeNativeText(state, "");
    lastTextRef.current = "";
    if (value === undefined) setUncontrolledHasValue(false);
    onChangeText?.("");
  }, [onChangeText, state, value]);

  useEffect(() => {
    return () => {
      if (handoffRef.current) clearTimeout(handoffRef.current.timer);
      clearKeyboardFocusedInput(focusRegistryToken);
    };
  }, [focusRegistryToken]);

  // The SwiftUI field only hit-tests its text line, so a tap on the box's
  // vertical padding (or on the hitSlop below) would otherwise be a no-op.
  const surfaceResponderProps = useTextInputSurfaceResponder(() => {
    if (editable === false) return;
    activeInput()?.focus();
  });
  // Stretch the touch target to the platform guideline without changing the box.
  const surfaceHitSlop = Math.max(0, Math.ceil((MIN_TOUCH_TARGET - sizeConfig.height) / 2));

  useImperativeHandle(ref, () => ({
    focus: () => activeInput()?.focus(),
    blur: () => blurAll(),
    clear: () => {
      writeNativeText(state, "");
      lastTextRef.current = "";
      setUncontrolledHasValue(false);
    },
    isFocused: () => activeInput()?.isFocused() ?? false,
    setNativeProps: (props: { text?: string }) => {
      if (typeof props?.text === "string") {
        writeNativeText(state, props.text);
        lastTextRef.current = props.text;
        setUncontrolledHasValue(props.text.length > 0);
      }
    },
  }) as unknown as ComponentRef<typeof RNTextInput>, [activeInput, blurAll, state]);

  const backgroundColor = forceLight
    ? palette.white
    : variant === "filled"
      ? theme.colors.card
      : "transparent";

  // The edge moves to `ring` while the field has focus, as on web, and only its
  // color changes (the width stays), so the field does not jump. A caller's own
  // `style` / `focusedStyle` `borderColor` still wins over it, below.
  const borderColor = hasError
    ? theme.colors.destructive
    : focused
      // A forced-light field stays white in dark mode, where `ring` is pale.
      ? forceLight ? "#1f2937" : theme.colors.ring
      : forceLight
        ? "#d1d5db"
        : theme.colors.input;

  const textColor = forceLight
    ? "#1f2937"
    : getContrastingColor(
      backgroundColor === "transparent" ? theme.colors.background : backgroundColor,
      theme.colors.text,
      palette.white
    );

  const flatStyle = (
    style || (focused && focusedStyle)
      ? StyleSheet.flatten(focused && focusedStyle ? [style, focusedStyle] : style)
      : undefined
  ) as TextStyle | undefined;

  const hasExplicitRows =
    !!multiline &&
    ((rows != null && rows > 0) || (rest.numberOfLines != null && rest.numberOfLines > 0));

  // The rounded surface (fill + border + radius) lives on the RN wrapper View,
  // NOT on the native field. On the New Architecture (Fabric), @expo/ui's host
  // paints `backgroundColor` as an un-clipped rect and strokes the rounded border
  // on top, so a fill handed to the host leaks square corners past the stroke.
  // Letting the RN View own the surface (with `overflow: "hidden"`) keeps the
  // fill clipped to `borderRadius`; the native host sits transparent inside it.
  const surfaceOverrides: Record<string, unknown> = {};
  if (flatStyle) {
    const styleRecord = flatStyle as Record<string, unknown>;
    for (const key of NATIVE_SURFACE_APPEARANCE_KEYS) {
      if (styleRecord[key] !== undefined) surfaceOverrides[key] = styleRecord[key];
    }
    for (const key of NATIVE_SURFACE_LAYOUT_KEYS) {
      if (styleRecord[key] !== undefined) surfaceOverrides[key] = styleRecord[key];
    }
    if (!hasExplicitRows) {
      if (flatStyle.minHeight !== undefined) surfaceOverrides.minHeight = flatStyle.minHeight;
      if (flatStyle.height !== undefined) surfaceOverrides.height = flatStyle.height;
    }
  }

  const hasExplicitVerticalSize =
    surfaceOverrides.minHeight !== undefined || surfaceOverrides.height !== undefined;

  // Keep single-line content vertically centered when the caller raises the
  // box via `minHeight` or `height` (without passing a fixed height to Compose,
  // which pins text to topStart). When `hasInlineRow` is set, `nativeRow`'s
  // `alignItems: "center"` already centers the host and slots.
  const surfaceStyle: ViewStyle = {
    backgroundColor,
    borderColor,
    borderRadius: variant === "underlined" ? 0 : inputShape?.borderRadius ?? spacing.radiusSm,
    borderWidth: variant === "outline" ? 1 : 0,
    ...(variant === "underlined" || variant === "filled" ? { borderBottomWidth: 2 } : null),
    opacity: isDisabled ? interaction.disabledOpacity : 1,
    overflow: "hidden",
    ...(surfaceOverrides as ViewStyle),
    // Match WebTextInput precedence: error border and disabled opacity win over caller `style`.
    ...(hasError ? { borderColor: theme.colors.destructive } : null),
    ...(isDisabled ? { opacity: interaction.disabledOpacity } : null),
    ...(!multiline && !hasInlineRow && hasExplicitVerticalSize ? { justifyContent: "center" } : null),
  };

  // Native field: transparent, padding only. The visible surface is drawn by
  // `surfaceStyle` on the wrapper above.
  //
  // Single-line height comes from symmetric vertical padding, NOT a fixed
  // `height`. Forcing a height made Android pin the text to the top of the box
  // (Compose's decoration box uses `contentAlignment = topStart`), leaving a
  // bottom-heavy gap; iOS centered fine. Letting padding define the height keeps
  // the text vertically centered on both platforms while matching the previous
  // visual size (≈ `sizeConfig.height`). Multiline is left to grow naturally.
  const callerPadding = numericPadding(flatStyle?.padding);
  const callerPaddingHorizontal = numericPadding(flatStyle?.paddingHorizontal);
  const callerPaddingVertical = numericPadding(flatStyle?.paddingVertical);
  const callerPaddingTop = numericPadding(flatStyle?.paddingTop);
  const callerPaddingBottom = numericPadding(flatStyle?.paddingBottom);
  const callerPaddingLeft = numericPadding(flatStyle?.paddingLeft ?? flatStyle?.paddingStart);
  const callerPaddingRight = numericPadding(flatStyle?.paddingRight ?? flatStyle?.paddingEnd);

  const boxStyle: NativeTextFieldProps["style"] = {
    backgroundColor: "transparent",
    ...(callerPadding !== undefined
      ? { padding: callerPadding }
      : {
          paddingHorizontal: sizeConfig.paddingHorizontal,
          paddingVertical: multiline
            ? sizeConfig.paddingVertical
            : sizeConfig.nativePaddingVertical,
        }),
    ...(callerPaddingHorizontal !== undefined ? { paddingHorizontal: callerPaddingHorizontal } : null),
    ...(callerPaddingVertical !== undefined ? { paddingVertical: callerPaddingVertical } : null),
    ...(callerPaddingTop !== undefined ? { paddingTop: callerPaddingTop } : null),
    ...(callerPaddingBottom !== undefined ? { paddingBottom: callerPaddingBottom } : null),
    ...(callerPaddingLeft !== undefined ? { paddingLeft: callerPaddingLeft } : null),
    ...(callerPaddingRight !== undefined ? { paddingRight: callerPaddingRight } : null),
  };

  // The clear and reveal buttons draw a 16-20pt glyph in a `minTarget` box.
  // Their target reaches `spacing.touchTarget`: vertical slop from the box
  // (it stays inside the surface's own slop above, so the clipping surface
  // does not cut it), and sideways only to the left, over the row gap and the
  // field's right padding, never over its text. The surface clips anything
  // past its right edge, so the box itself widens by what the slop cannot
  // cover.
  const fieldPaddingRight =
    callerPaddingRight ?? callerPaddingHorizontal ?? callerPadding ?? sizeConfig.paddingHorizontal;
  const inlineButtonLeftSlop = Math.max(
    0,
    Math.min(verticalSlopFor(spacing.minTarget), spacing.xs + fieldPaddingRight),
  );
  const inlineButtonTarget = {
    hitSlop: {
      top: verticalSlopFor(spacing.minTarget),
      bottom: verticalSlopFor(spacing.minTarget),
      left: inlineButtonLeftSlop,
      right: 0,
    },
    style: { minWidth: Math.max(spacing.minTarget, MIN_TOUCH_TARGET - inlineButtonLeftSlop) },
  };

  // "System" is an RN-only sentinel (RCTFont resolves it to the system font).
  // @expo/ui passes the family verbatim to SwiftUI's Font.custom / Compose,
  // where no such font exists — the fallback ignores fontSize and renders at
  // the 17pt default, blowing up text and secure-entry dots. Omit the family
  // so the native side uses the system font at our requested size. On iOS,
  // `resolvePostScriptFont` supplies bundled Allo PostScript names and any
  // `setFonts` `postScript` override; Android keeps the `resolveFontStyle` key;
  // an explicit `style.fontFamily` is always used as given.
  const resolvedFontFamily = flatStyle?.fontFamily ?? defaultNativeFontFamily;
  const nativeFontFamily = resolvedFontFamily === "System" ? undefined : resolvedFontFamily;
  const nativeFontWeight = normalizeNativeFontWeight(flatStyle?.fontWeight);
  const resolvedTextAlign = normalizeNativeTextAlign(textAlign ?? flatStyle?.textAlign);

  const textStyle: NativeTextFieldProps["textStyle"] = {
    color: typeof flatStyle?.color === "string" ? flatStyle.color : textColor,
    fontSize: typeof flatStyle?.fontSize === "number" ? flatStyle.fontSize : sizeConfig.fontSize,
    ...(nativeFontFamily ? { fontFamily: nativeFontFamily } : null),
    ...(nativeFontWeight ? { fontWeight: nativeFontWeight } : null),
    ...(typeof flatStyle?.lineHeight === "number" ? { lineHeight: flatStyle.lineHeight } : null),
    ...(typeof flatStyle?.letterSpacing === "number" ? { letterSpacing: flatStyle.letterSpacing } : null),
  };

  return (
    <View style={wrapperStyle}>
      {!!label && (
        <View
          style={styles.labelContainer}
          // The field itself carries the label (`fieldLabel`); read it once. On
          // Android below @expo/ui 57.0.21 / 58.0.8 the native field cannot
          // carry it (`contentDescription` is dropped), so this stays readable.
          accessibilityElementsHidden={labelHiddenFromAT}
          importantForAccessibility={labelHiddenFromAT ? "no-hide-descendants" : "auto"}
        >
          <StyledText selectable={false} size="base" fontWeight="medium" style={styles.label}>
            {label}
            {required && <StyledText selectable={false} fontWeight="bold" style={styles.required}> *</StyledText>}
          </StyledText>
        </View>
      )}

      {/*
        Rounded surface owns fill + border + radius and clips with overflow:hidden
        (see `surfaceStyle`). Field and any inline slots (`leftElement`, clear
        button, `rightElement`, password toggle) are laid out inside it as a flex
        Row — RN siblings of the native Host, never layered over it — so text
        never runs under an element and RN-over-Host mis-measurement is avoided.
      */}
      <View
        {...stateSurfaceProps()}
        style={[
          surfaceStyle,
          hasInlineRow && (multiline ? styles.nativeRowMultiline : styles.nativeRow),
        ]}
        hitSlop={{ top: surfaceHitSlop, bottom: surfaceHitSlop }}
        // Never claims the responder (the native field keeps every touch phase);
        // tags the touch as "on a text input" so an enclosing tap-away boundary
        // leaves focus handoff, double-tap selection and the eye/clear buttons
        // alone, and focuses the field for taps the native text line did not catch.
        {...surfaceResponderProps}
      >
        {leftElement && (
          <View
            style={[
              styles.nativeLeftElement,
              multiline && { paddingTop: sizeConfig.paddingVertical },
            ]}
          >
            {leftElement}
          </View>
        )}

        {/*
          The native field renders a raw SwiftUI / Compose view and MUST be wrapped
          in <Host>, or iOS throws "a SwiftUI view is being mounted inside a
          standard UIView". matchContents vertical lets the host fill width via
          normal RN layout while sizing its height to the native field.
          Android keeps one Host and field with a key/ref independent of secure
          mode, preserving native focus and selection; the package-owned Android
          field turns the flipped `secureTextEntry` into a constant password
          keyboard plus a toggled masking transformation. Only iOS swaps flavours.
        */}
        {(Platform.OS === "android" ? [effectiveSecureTextEntry] : [true, false]).map((secure) => {
          const active = secure === effectiveSecureTextEntry;
          const outgoing = handoff != null && secure === handoff.outgoingSecure;
          if (!active && !outgoing) return null;
          // Mid-handoff the outgoing view keeps the visible slot (and focus)
          // while the incoming one mounts hidden and takes first responder.
          const inLayout = handoff ? outgoing : active;
          return (
            <Host
              key={
                Platform.OS === "android"
                  ? "android"
                  : secure
                    ? `secure-${generation.secure}`
                    : `plain-${generation.plain}`
              }
              matchContents={{ vertical: true }}
              style={
                inLayout
                  ? hasInlineRow
                    ? styles.nativeHostFlex
                    : styles.nativeHost
                  : styles.nativeHostHandoff
              }
              pointerEvents={inLayout ? "auto" : "none"}
              accessibilityElementsHidden={!inLayout}
              importantForAccessibility={inLayout ? "auto" : "no-hide-descendants"}
            >
              <NativeTextField
                {...(rest as NativeTextFieldProps)}
                accessibilityLabel={fieldLabel}
                accessibilityHint={fieldHint}
                autoFocus={(rest as NativeTextFieldProps).autoFocus || (handoff != null && active)}
                ref={Platform.OS === "android" ? androidRef : secure ? secureRef : plainRef}
                value={state}
                defaultValue={defaultValue}
                onChangeText={handleChangeText}
                onFocus={() => handleFocus(secure)}
                onBlur={() => handleBlur(secure)}
                editable={editable}
                multiline={multiline}
                rows={rows}
                textAlign={resolvedTextAlign}
                inputMode={inputMode}
                secureTextEntry={secure}
                placeholderTextColor={theme.colors.textDim}
                style={boxStyle}
                textStyle={textStyle}
              />
            </Host>
          );
        })}

        {showClearButton && (
          <Pressable
            style={[
              styles.nativeClearButton,
              showRightElement && styles.nativeClearButtonCompact,
              inlineButtonTarget.style,
            ]}
            hitSlop={inlineButtonTarget.hitSlop}
            onPress={handleClear}
            accessibilityLabel={clearButtonLabel}
            accessibilityRole="button"
          >
            <Icon name="x" size={spacing.iconSm} color="textDim" decorative />
          </Pressable>
        )}

        {showRightElement && (
          <View
            style={[
              styles.nativeRightElement,
              multiline && { paddingTop: sizeConfig.paddingVertical },
            ]}
          >
            {rightElement}
          </View>
        )}

        {hasSecureToggle && (
          <Pressable
            style={[styles.nativePasswordToggle, inlineButtonTarget.style]}
            hitSlop={inlineButtonTarget.hitSlop}
            onPress={togglePasswordVisible}
            accessibilityLabel={passwordToggleLabel}
            accessibilityRole="button"
          >
            <Icon
              name={passwordVisible ? "eye-off" : "eye"}
              size={spacing.iconSm + 4}
              color="textDim"
              decorative
            />
          </Pressable>
        )}
      </View>

      {!!(errorText || helperText) &&
        (helperHiddenFromAT ? (
          <View
            // Already read as the field's hint (`fieldHint`); see `helperHiddenFromAT`.
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <StyledText selectable={false} size="sm" style={[styles.helperText, hasError && styles.errorText]}>
              {helperText}
            </StyledText>
          </View>
        ) : (
          // The error is its own element, never hidden (see `useFieldErrorAnnouncement`).
          <StyledText selectable={false} size="sm" style={[styles.helperText, hasError && styles.errorText]}>
            {errorText || helperText}
          </StyledText>
        ))}
    </View>
  );
}

const createStyles = (theme: Theme, variant: TextInputVariant, size: TextInputSize) =>
  StyleSheet.create({
    nativeHost: {
      width: "100%",
    },
    nativeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
    },
    nativeRowMultiline: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: spacing.xs,
    },
    nativeHostFlex: {
      flex: 1,
      minWidth: 0,
    },
    nativeLeftElement: {
      paddingLeft: spacing.sm,
      alignItems: "center",
      justifyContent: "center",
    },
    nativeRightElement: {
      paddingRight: spacing.sm,
      alignItems: "center",
      justifyContent: "center",
    },
    nativeClearButton: {
      paddingHorizontal: spacing.xs,
      minWidth: spacing.minTarget,
      minHeight: spacing.minTarget,
      alignItems: "center",
      justifyContent: "center",
    },
    nativeClearButtonCompact: {
      paddingHorizontal: spacing.xxs,
    },
    // Incoming view during an iOS secure/plain handoff: mounted and focusable,
    // but invisible and out of the row's layout until it holds first responder.
    nativeHostHandoff: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      opacity: 0,
    },
    nativePasswordToggle: {
      paddingHorizontal: spacing.xs,
      minWidth: spacing.minTarget,
      minHeight: spacing.minTarget,
      alignItems: "center",
      justifyContent: "center",
    },
    wrapper: {
      width: "100%",
      position: "relative",
      backgroundColor: "transparent",
      borderRadius: variant === "underlined" ? 0 : spacing.radiusSm,
      justifyContent: "center",
    },
    // The web field's edge. Each variant writes its border width once: `outline`
    // as `borderWidth`, the other two as `borderBottomWidth` alone, over the
    // 0-wide border react-native-web's own reset gives every field. They used
    // to stack `borderWidth: 0` and `borderBottomWidth: 2` on one element,
    // and on server-rendered web a shorthand and its longhand are two rules
    // that can reach the page in two sheets, where the shorthand won and the
    // bottom edge went with it (#257).
    input: {
      // fontFamily is resolved per-render through the theme store (see
      // `useFontStyle("regular")` in WebTextInput) so `setFonts` applies.
      borderRadius: variant === "underlined" ? 0 : spacing.radiusSm,
      ...(variant === "outline" ? { borderWidth: 1 } : { borderBottomWidth: 2 }),
      ...(Platform.OS === "web" && { outlineStyle: "none" as any }),
    },
    disabled: {
      opacity: interaction.disabledOpacity,
      ...(Platform.OS === "web" && { cursor: "not-allowed" as any }),
    },
    error: {
      borderColor: theme.colors.destructive,
    },
    labelContainer: {
      flexDirection: "row",
      marginBottom: spacing.xs,
    },
    label: {
      // fontFamily/fontSize/fontWeight now come from StyledText's
      // size="base" fontWeight="medium" props (see JSX below), which resolve
      // the platform-correct family + weight instead of a hardcoded pair.
      color: theme.colors.text,
    },
    required: {
      // fontFamily/fontWeight now come from StyledText's fontWeight="bold" prop.
      color: theme.colors.destructive,
    },
    helperText: {
      // fontFamily/fontSize now come from StyledText's size="sm" prop (see JSX below).
      color: theme.colors.textDim,
      marginTop: spacing.xs,
    },
    errorText: {
      color: theme.colors.destructive,
    },
    leftElement: {
      position: "absolute",
      left: spacing.sm,
      top: "50%",
      transform: [{ translateY: -10 }],
      zIndex: 1,
    },
    rightElement: {
      position: "absolute",
      right: spacing.sm,
      top: "50%",
      transform: [{ translateY: -10 }],
      zIndex: 1,
    },
    // The eye/clear buttons draw a 16-20px glyph; the pressable itself is at
    // least `spacing.minTarget` square (WCAG 2.5.8 — `hitSlop` is inert on web).
    passwordToggle: {
      position: "absolute",
      right: spacing.sm - (spacing.minTarget - 20) / 2,
      top: "50%",
      minWidth: spacing.minTarget,
      minHeight: spacing.minTarget,
      alignItems: "center",
      justifyContent: "center",
      transform: [{ translateY: -spacing.minTarget / 2 }],
      zIndex: 1,
      ...(Platform.OS === "web" && { cursor: "pointer" as any }),
    },
    errorIcon: {
      position: "absolute",
      right: spacing.sm,
      top: "50%",
      transform: [{ translateY: -10 }],
      zIndex: 1,
    },
    clearButton: {
      position: "absolute",
      right: spacing.sm - (spacing.minTarget - 20) / 2,
      top: "50%",
      minWidth: spacing.minTarget,
      minHeight: spacing.minTarget,
      alignItems: "center",
      justifyContent: "center",
      transform: [{ translateY: -spacing.minTarget / 2 }],
      zIndex: 1,
      ...(Platform.OS === "web" && { cursor: "pointer" as any }),
    },
    rightElements: {
      position: "absolute",
      right: spacing.sm,
      top: 0,
      bottom: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
      zIndex: 1,
    },
  });

const VARIANT_KEYS: TextInputVariant[] = ["outline", "filled", "underlined"];
const SIZE_KEYS: TextInputSize[] = ["sm", "md", "lg"];

const themedStyles = /*#__PURE__*/ createThemedStyles((theme: Theme) =>
  Object.fromEntries(
    VARIANT_KEYS.map((variant) => [
      variant,
      Object.fromEntries(SIZE_KEYS.map((size) => [size, createStyles(theme, variant, size)])),
    ])
  ) as Record<TextInputVariant, Record<TextInputSize, ReturnType<typeof createStyles>>>
);
