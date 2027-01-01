import {
  useEffect,
  useCallback,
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
import { Host, useNativeState, type TextInputRef as ExpoTextInputRef } from "@expo/ui";
import { NativeTextField, type NativeTextFieldProps } from "./nativeTextField";
import { ANDROID_NATIVE_FIELD_IS_NAMED } from "./nativeFieldLabelSupport";
import { useTheme } from "../hooks/useTheme";
import { useShape } from "../hooks/useShape";
import { resolveFontStyle, resolvePostScriptFont } from "../constants/fonts";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";
import { StyledText } from "./StyledText";
import { hapticSelection } from "../lib/haptics";
import { useFontSettings } from "../lib/scopeContexts";
import { verticalSlopFor } from "../lib/webHitTarget";
import { useFieldErrorAnnouncement } from "../lib/fieldError";
import { stateSurfaceProps } from "../lib/stateSurface";
import {
  clearKeyboardFocusedInput,
  setKeyboardFocusedInput,
  type KeyboardFocusedInputToken,
} from "./keyboardFocusRegistry";
import { useTextInputSurfaceResponder } from "./keyboardDismiss";
import {
  SIZE_CONFIGS,
  themedStyles,
  copy,
  inlineControlLabels,
  fieldColors,
  passwordToggleIcon,
  clearIcon,
  FieldLabel,
  type FieldExtras,
} from "../internal/textInput/shared";
import { fromNativeOffset, toNativeOffset } from "../internal/textInput/characterOffsets";
import {
  writeNativeText,
  normalizeNativeFontWeight,
  normalizeNativeTextAlign,
  numericPadding,
  NATIVE_SURFACE_KEYS,
  pickDefined,
} from "../internal/textInput/nativeValues";
import { WebTextInput } from "../internal/textInput/WebTextInput";
import { DictationTextInput } from "../internal/dictation/DictationTextInput";
import type { DictationError, DictationTranscriber, TextSelection } from "../lib/dictation";

/**
 * Size variants for TextInput
 */
export type TextInputSize = "sm" | "md" | "lg";

/**
 * Visual variants for TextInput
 */
export type TextInputVariant = "outline" | "filled" | "underlined";

/** Platform touch target (44 pt iOS, 48 dp Android); the compact fields sit below it. */
const MIN_TOUCH_TARGET = spacing.touchTarget;

/**
 * What the native field's hint says for a `required` field, unless the app
 * passes its own `requiredHint` or translates `input.required`.
 */
const DEFAULT_REQUIRED_HINT = "required";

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
  /**
   * Adds a microphone button that types what is said, at the caret. It appears
   * only where it can work: with `expo-speech-recognition` in a native build, in
   * a browser with the Web Speech API, or with `transcribe`. Never on a secure,
   * disabled or numeric field. Speech stays on the device where the device can
   * recognise it; before it goes anywhere else, the person is asked.
   */
  dictation?: boolean;
  /**
   * Turns a recording into text where the device has no recogniser, such as a
   * call to your server. `service` is who receives it, as the question to the
   * person names them. Leave it out while your server cannot do it: the button
   * is then not offered there.
   */
  transcribe?: DictationTranscriber;
  /** What the person speaks, a BCP 47 tag. Defaults to the device's language. */
  locale?: string;
  /** Dictation stopped with an error, which the field already shows in words. */
  onDictationError?: (error: DictationError) => void;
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
  const Field = Platform.OS === "web" ? WebTextInput : NativeTextInput;
  // By whether the prop is there, not by its value: turning it on or off must
  // not replace the field, and its text and focus with it.
  if (props.dictation === undefined) return <Field {...props} />;
  return <DictationTextInput {...props} Field={Field} />;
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
  action,
  note,
  editorRef,
  ...rest
}: TextInputCustomProps & FieldExtras) {
  const { theme, getContrastingColor } = useTheme();
  const inputShape = useShape("input");
  const styles = themedStyles(theme)[variant];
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
  const resolvedRequiredHint = requiredHint ?? copy("input.required", DEFAULT_REQUIRED_HINT);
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
  const hasInlineRow = !!leftElement || showRightElement || showClearButton || hasSecureToggle || !!action;
  const effectiveSecureTextEntry = !!secureTextEntry && !passwordVisible;
  const { clearButtonLabel, passwordToggleLabel } = inlineControlLabels(
    { clearLabel, showPasswordLabel, hidePasswordLabel },
    showClearButton,
    hasSecureToggle,
    passwordVisible,
  );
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

  const selectionRef = useRef<TextSelection | undefined>(undefined);
  const parentOnSelectionChange = rest.onSelectionChange as unknown as ((selection: TextSelection) => void) | undefined;
  useImperativeHandle(editorRef, () => ({
    getText: () => lastTextRef.current,
    getSelection: () => selectionRef.current && {
      start: fromNativeOffset(lastTextRef.current, selectionRef.current.start),
      end: fromNativeOffset(lastTextRef.current, selectionRef.current.end),
    },
    setText: (text, caret) => {
      writeNativeText(state, text);
      lastTextRef.current = text;
      if (value === undefined) setUncontrolledHasValue(text.length > 0);
      onChangeText?.(text);
      const input = activeInput();
      const at = toNativeOffset(text, caret);
      if (input?.isFocused()) void Promise.resolve(input.setSelection?.(at, at)).catch(() => {});
    },
  }));
  // Given to the native field only when something reads it.
  const selectionProps = editorRef
    ? {
        onSelectionChange: (selection: TextSelection) => {
          selectionRef.current = selection;
          parentOnSelectionChange?.(selection);
        },
      }
    : null;

  // The edge moves to `ring` while the field has focus, as on web, and only its
  // color changes (the width stays), so the field does not jump. A caller's own
  // `style` / `focusedStyle` `borderColor` still wins over it, below.
  const { backgroundColor, borderColor, textColor } = fieldColors(theme, getContrastingColor, {
    variant, forceLight, focused, hasError,
  });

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
  const surfaceOverrides = flatStyle
    ? pickDefined(flatStyle, hasExplicitRows ? NATIVE_SURFACE_KEYS : [...NATIVE_SURFACE_KEYS, "minHeight", "height"])
    : {};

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
  // Each side the caller sets, over `padding` or the size's defaults.
  const callerSides = {
    paddingHorizontal: numericPadding(flatStyle?.paddingHorizontal),
    paddingVertical: numericPadding(flatStyle?.paddingVertical),
    paddingTop: numericPadding(flatStyle?.paddingTop),
    paddingBottom: numericPadding(flatStyle?.paddingBottom),
    paddingLeft: numericPadding(flatStyle?.paddingLeft ?? flatStyle?.paddingStart),
    paddingRight: numericPadding(flatStyle?.paddingRight ?? flatStyle?.paddingEnd),
  };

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
    ...pickDefined(callerSides, Object.keys(callerSides)),
  };

  // The clear and reveal buttons draw a 16-20pt glyph in a `minTarget` box.
  // Their target reaches `spacing.touchTarget`: vertical slop from the box
  // (it stays inside the surface's own slop above, so the clipping surface
  // does not cut it), and sideways only to the left, over the row gap and the
  // field's right padding, never over its text. The surface clips anything
  // past its right edge, so the box itself widens by what the slop cannot
  // cover.
  const fieldPaddingRight =
    callerSides.paddingRight ?? callerSides.paddingHorizontal ?? callerPadding ?? sizeConfig.paddingHorizontal;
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

  const helper = !!(errorText || helperText) && (
    <StyledText selectable={false} size="sm" style={[styles.helperText, hasError && styles.errorText]}>
      {errorText || helperText}
    </StyledText>
  );

  return (
    <View style={wrapperStyle}>
      {!!label && (
        <FieldLabel
          label={label}
          required={required}
          styles={styles}
          // The field itself carries the label (`fieldLabel`); read it once. On
          // Android below @expo/ui 57.0.21 / 58.0.8 the native field cannot
          // carry it (`contentDescription` is dropped), so this stays readable.
          accessibilityElementsHidden={labelHiddenFromAT}
          importantForAccessibility={labelHiddenFromAT ? "no-hide-descendants" : "auto"}
        />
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
        style={[surfaceStyle, hasInlineRow && [styles.nativeRow, multiline && styles.nativeRowTop, !!note && styles.nativeRowWithNote]]}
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
                {...selectionProps}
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
              styles.nativeInlineButton,
              showRightElement && styles.nativeClearButtonCompact,
              inlineButtonTarget.style,
            ]}
            hitSlop={inlineButtonTarget.hitSlop}
            onPress={handleClear}
            accessibilityLabel={clearButtonLabel}
            accessibilityRole="button"
          >
            {clearIcon()}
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
            style={[styles.nativeInlineButton, inlineButtonTarget.style]}
            hitSlop={inlineButtonTarget.hitSlop}
            onPress={togglePasswordVisible}
            accessibilityLabel={passwordToggleLabel}
            accessibilityRole="button"
          >
            {passwordToggleIcon(passwordVisible)}
          </Pressable>
        )}

        {action?.(inlineButtonTarget)}
        {!!note && (
          <View style={[styles.nativeNote, { paddingHorizontal: fieldPaddingRight }]}>{note}</View>
        )}
      </View>

      {helperHiddenFromAT ? (
        <View
          // Already read as the field's hint (`fieldHint`); see `helperHiddenFromAT`.
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {helper}
        </View>
      ) : (
        // The error is its own element, never hidden (see `useFieldErrorAnnouncement`).
        helper
      )}
    </View>
  );
}
