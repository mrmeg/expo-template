import type { ReactNode, Ref } from "react";
import { StyleSheet, Platform, View, type Insets, type ViewProps, type ViewStyle } from "react-native";
import type { TextSelection } from "../../lib/dictation";
import { translateText } from "../../lib/i18n";
import { spacing } from "../../constants/spacing";
import { interaction } from "../../constants/interaction";
import { StyledText } from "../../components/StyledText";
import { Icon } from "../../components/Icon";
import { createThemedStyles } from "../../lib/themedStyles";
import type { Theme } from "../../constants/colors";
import { palette } from "../../constants/colors";
import type { TextInput, TextInputSize, TextInputVariant } from "../../components/TextInput";

type TextInputCustomProps = React.ComponentProps<typeof TextInput>;

/** What a wrapper inside the kit (dictation) adds to a field; not part of `TextInput`'s props. */
export interface FieldExtras {
  /** A button after everything else in the row. Native hands it the slop and width its slot needs. */
  action?: (target?: { hitSlop: Insets; style: ViewStyle }) => ReactNode;
  /** A line under the text, inside the field's edge. */
  note?: ReactNode;
  editorRef?: Ref<FieldEditor>;
}

/** Reads and changes a field's text as typing does, controlled or not. */
export interface FieldEditor {
  getText(): string;
  /** Undefined while nobody has put a caret in the field. */
  getSelection(): TextSelection | undefined;
  setText(text: string, caret: number): void;
}

/** The room a note takes at the bottom of a web field. */
export const FIELD_NOTE_HEIGHT = 20;

/** The app's translation of `key`, else the English `fallback`. */
export function copy(key: string, fallback: string): string {
  return translateText(key, fallback) ?? fallback;
}

type TextInputLabelProps = Pick<
  TextInputCustomProps,
  "clearLabel" | "showPasswordLabel" | "hidePasswordLabel"
>;

/**
 * Names for the clear button and the password toggle. Each is looked up only
 * for a control that is drawn: a field with neither asks the app's translator
 * for nothing on every keystroke.
 */
export function inlineControlLabels(
  props: TextInputLabelProps,
  showClearButton: boolean,
  hasSecureToggle: boolean,
  passwordVisible: boolean,
) {
  return {
    clearButtonLabel: showClearButton ? props.clearLabel ?? copy("input.clear", "Clear input") : undefined,
    passwordToggleLabel: !hasSecureToggle
      ? undefined
      : passwordVisible
        ? props.hidePasswordLabel ?? copy("input.hidePassword", "Hide password")
        : props.showPasswordLabel ?? copy("input.showPassword", "Show password"),
  };
}

/** Fill, edge and text colors shared by the web and native fields. */
export function fieldColors(
  theme: Theme,
  getContrastingColor: (backgroundColor: string, color1?: string, color2?: string) => string,
  { variant, forceLight, focused, hasError }: {
    variant: TextInputVariant;
    forceLight?: boolean;
    focused: boolean;
    hasError?: boolean;
  },
) {
  const backgroundColor = forceLight
    ? palette.white
    : variant === "filled"
      ? theme.colors.card
      : "transparent";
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
  return { backgroundColor, borderColor, textColor };
}

export const passwordToggleIcon = (visible: boolean) => (
  <Icon name={visible ? "eye-off" : "eye"} size={spacing.iconSm + 4} color="textDim" decorative />
);
export const clearIcon = () => <Icon name="x" size={spacing.iconSm} color="textDim" decorative />;

/** The visible label with its required " *". */
export function FieldLabel({
  label,
  required,
  styles,
  ...viewProps
}: ViewProps & { label: string; required?: boolean; styles: TextInputStyles }) {
  return (
    <View style={styles.labelContainer} {...viewProps}>
      <StyledText selectable={false} size="base" fontWeight="medium" style={styles.label}>
        {label}
        {required && <StyledText selectable={false} fontWeight="bold" style={styles.required}> *</StyledText>}
      </StyledText>
    </View>
  );
}

export const SIZE_CONFIGS: Record<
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

/** A web slot pinned inside the field's edge, vertically centered. */
const webSlot = { position: "absolute", top: "50%", transform: [{ translateY: -10 }], zIndex: 1 } as const;

const createStyles = (theme: Theme, variant: TextInputVariant) =>
  StyleSheet.create({
    nativeHost: {
      width: "100%",
    },
    nativeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
    },
    nativeRowTop: {
      alignItems: "flex-start",
    },
    // A note goes on a line of its own, under the field and its buttons.
    nativeRowWithNote: {
      flexWrap: "wrap",
    },
    nativeNote: {
      width: "100%",
      paddingBottom: spacing.xs,
    },
    fieldNote: {
      position: "absolute",
      bottom: spacing.xxs,
      height: FIELD_NOTE_HEIGHT,
      justifyContent: "center",
      pointerEvents: "none",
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
    // The native clear button and password toggle.
    nativeInlineButton: {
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
    // Font family, size and weight for the label and texts below come from
    // StyledText's `size` / `fontWeight` props.
    label: {
      color: theme.colors.text,
    },
    required: {
      color: theme.colors.destructive,
    },
    helperText: {
      color: theme.colors.textDim,
      marginTop: spacing.xs,
    },
    errorText: {
      color: theme.colors.destructive,
    },
    leftElement: {
      ...webSlot,
      left: spacing.sm,
    },
    // Also the error icon's slot.
    rightElement: {
      ...webSlot,
      right: spacing.sm,
    },
    // The web clear button and password toggle draw a 16-20px glyph; the
    // pressable itself is at least `spacing.minTarget` square (WCAG 2.5.8 —
    // `hitSlop` is inert on web).
    inlineButton: {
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

type TextInputStyles = ReturnType<typeof createStyles>;

const VARIANT_KEYS: TextInputVariant[] = ["outline", "filled", "underlined"];

// The styles vary by variant only; sizes are applied inline from `SIZE_CONFIGS`.
export const themedStyles = /*#__PURE__*/ createThemedStyles((theme: Theme) =>
  Object.fromEntries(VARIANT_KEYS.map((variant) => [variant, createStyles(theme, variant)])) as Record<
    TextInputVariant,
    TextInputStyles
  >
);
