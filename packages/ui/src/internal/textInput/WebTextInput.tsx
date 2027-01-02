import { useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  StyleSheet,
  TextInput as RNTextInput,
  ViewStyle,
  TextStyle,
  StyleProp,
  Platform,
  View,
  Pressable,
} from "react-native";
import { useTheme } from "../../hooks/useTheme";
import { shapeRadius, useShape } from "../../hooks/useShape";
import { spacing } from "../../constants/spacing";
import { useFontStyle } from "../../hooks/useFontStyle";
import { useHydrated } from "../../hooks/useHydrated";
import { StyledText } from "../../components/StyledText";
import { Icon } from "../../components/Icon";
import { hapticSelection } from "../../lib/haptics";
import { composeRefs } from "../../lib/composeRefs";
import { FieldErrorRegion } from "../../lib/fieldError";
import type { TextInput } from "../../components/TextInput";
import {
  SIZE_CONFIGS,
  themedStyles,
  copy,
  inlineControlLabels,
  fieldColors,
  passwordToggleIcon,
  clearIcon,
  FieldLabel,
  FIELD_NOTE_HEIGHT,
  type FieldExtras,
} from "./shared";

type TextInputCustomProps = React.ComponentProps<typeof TextInput> & FieldExtras;

const NUMERIC_REGEX = /^[0-9]*$/;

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

/**
 * Web / fallback implementation — the React Native TextInput with the complete
 * chrome (variants, sizes, overlays, password toggle, clear button, error icon).
 */
export function WebTextInput({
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
  action,
  note,
  editorRef,
  ref,
  ...rest
}: TextInputCustomProps) {
  const { theme, getContrastingColor, getFocusRingStyle } = useTheme();
  // Host-app `setShape({ input })`; the underlined variant stays square.
  // The hook runs for every variant: called only for some, a `variant` that
  // changed to or from "underlined" changed the hook order and threw.
  const inputShape = useShape("input");
  const inputRadius = variant === "underlined" ? undefined : shapeRadius(inputShape);
  const styles = themedStyles(theme)[variant];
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
  // A field nobody has been in has no caret: the browser would report one at its start.
  const visited = useRef(false);
  useImperativeHandle(editorRef, () => {
    const node = () => inputRef.current as unknown as HTMLInputElement | null;
    return {
      getText: () => value ?? node()?.value ?? "",
      getSelection: () => {
        const field = node();
        if (!visited.current || field?.selectionStart == null) return undefined;
        return { start: field.selectionStart, end: field.selectionEnd ?? field.selectionStart };
      },
      setText: (text, caret) => {
        const field = node();
        if (value === undefined && field) field.value = text;
        onChangeText?.(text);
        // After a controlled value has reached the element, which moves the caret to its end.
        requestAnimationFrame(() => {
          if (field && document.activeElement === field) field.setSelectionRange(caret, caret);
        });
      },
    };
  });
  const statesDisabled = isDisabled && ariaDisabled === undefined;
  useLayoutEffect(() => {
    if (!statesDisabled) return;
    const node = inputRef.current as unknown as Partial<Pick<Element, "setAttribute" | "removeAttribute">> | null;
    node?.setAttribute?.("aria-disabled", "true");
    return () => node?.removeAttribute?.("aria-disabled");
  }, [statesDisabled]);

  const { backgroundColor, borderColor, textColor } = fieldColors(theme, getContrastingColor, {
    variant, forceLight, focused, hasError,
  });

  // `inputMode="numeric"` drops any change that is not all digits.
  const handleChangeText = (input: string) => {
    if (inputMode !== "numeric" || NUMERIC_REGEX.test(input)) onChangeText?.(input);
  };
  const handleClear = () => {
    hapticSelection();
    onChangeText?.("");
  };

  const sizeConfig = SIZE_CONFIGS[size];

  const inputPaddingLeft = leftElement
    ? sizeConfig.paddingHorizontal + spacing.xl
    : sizeConfig.paddingHorizontal;

  const hasSecureToggle = !!(secureTextEntry && showSecureEntryToggle);
  const showClearButton = clearable && !hasSecureToggle && !multiline && !isDisabled && !!value;
  const { clearButtonLabel, passwordToggleLabel } = inlineControlLabels(
    { clearLabel, showPasswordLabel, hidePasswordLabel },
    showClearButton,
    hasSecureToggle,
    passwordVisible,
  );
  const hasRightSlot = !!rightElement || hasSecureToggle || showClearButton || !!action;
  const showErrorIcon = hasError && !hasRightSlot && !multiline;

  const inputPaddingRight = hasRightSlot || showErrorIcon
    ? sizeConfig.paddingHorizontal + spacing.xl * (action ? 1 + Number(showClearButton) + Number(!!rightElement) : 1)
    : sizeConfig.paddingHorizontal;
  const noteHeight = note ? FIELD_NOTE_HEIGHT : 0;

  const shouldScroll = multiline && rest.scrollEnabled !== false && contentHeight > 100;

  const clearButton = (buttonStyle?: StyleProp<ViewStyle>) => (
    <Pressable
      style={buttonStyle}
      onPress={handleClear}
      accessibilityLabel={clearButtonLabel}
      accessibilityRole="button"
    >
      {clearIcon()}
    </Pressable>
  );

  return (
    <View style={wrapperStyle}>
      {!!label && <FieldLabel label={label} required={required} styles={styles} />}

      <View style={[styles.wrapper, inputRadius, focused && [cornerRadii([style, focusedStyle]), getFocusRingStyle()]]}>
        {leftElement && <View style={styles.leftElement}>{leftElement}</View>}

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
          onChangeText={handleChangeText}
          onFocus={(e) => {
            setFocused(true);
            visited.current = true;
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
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
              minHeight: multiline ? undefined : sizeConfig.height + noteHeight,
              paddingVertical: sizeConfig.paddingVertical,
              paddingLeft: inputPaddingLeft,
              paddingRight: inputPaddingRight,
            },
            style,
            noteHeight > 0 && { paddingBottom: sizeConfig.paddingVertical + noteHeight },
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

        {!!note && (
          <View style={[styles.fieldNote, { left: inputPaddingLeft, right: sizeConfig.paddingHorizontal }]}>{note}</View>
        )}

        {/* Right element, clear button or password toggle (`showClearButton` excludes the toggle). */}
        {!!action && (
          <View style={[styles.rightElements, { bottom: noteHeight }]}>
            {showClearButton && clearButton()}
            {rightElement}
            {action()}
          </View>
        )}

        {!action && showClearButton &&
          (rightElement ? (
            <View style={styles.rightElements}>
              {clearButton()}
              {rightElement}
            </View>
          ) : (
            clearButton(styles.inlineButton)
          ))}

        {!action && !showClearButton && rightElement && !hasSecureToggle && (
          <View style={styles.rightElement}>{rightElement}</View>
        )}

        {hasSecureToggle && (
          <Pressable
            style={styles.inlineButton}
            onPress={() => setPasswordVisible((v) => !v)}
            accessibilityLabel={passwordToggleLabel}
            accessibilityRole="button"
          >
            {passwordToggleIcon(passwordVisible)}
          </Pressable>
        )}

        {showErrorIcon && (
          <View
            style={[styles.rightElement, { pointerEvents: "none" }]}
            accessibilityLabel={errorLabel ?? copy("input.error", "Error")}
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
