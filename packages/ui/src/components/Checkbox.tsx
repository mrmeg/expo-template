import React, { useCallback, useEffect } from "react";
import { View, StyleSheet, StyleProp, ViewStyle, Pressable, Platform, Animated } from "react-native";
import { Icon } from "./Icon";
import { StyledText } from "./StyledText";
import { useTheme } from "../hooks/useTheme";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { spacing } from "../constants/spacing";
import { hapticSelection } from "../lib/haptics";
import { interaction } from "../constants/interaction";
import { useAnimatedValue } from "../lib/useAnimatedValue";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useScalePress } from "../hooks/useScalePress";
import { shouldUseNativeDriver } from "../lib/animations";
import { stateSurfaceProps } from "../lib/stateSurface";
import * as CheckboxPrimitive from "@rn-primitives/checkbox";
import { targetSlopFor } from "../lib/webHitTarget";
import { useItemControlLabel } from "./Item";

/**
 * Size variants for Checkbox
 */
export type CheckboxSize = "sm" | "md" | "lg";

const SIZE_CONFIGS: Record<CheckboxSize, { size: number; iconSize: number; strokeWidth: number }> = {
  sm: { size: 16, iconSize: 12, strokeWidth: 2.5 },
  md: { size: 20, iconSize: 16, strokeWidth: 3 },
  lg: { size: 24, iconSize: 20, strokeWidth: 3.5 },
};

export interface CheckboxProps extends Omit<CheckboxPrimitive.RootProps, "style"> {
  /**
   * Size variant
   * @default "md"
   */
  size?: CheckboxSize;
  /**
   * Optional label text displayed next to the checkbox
   */
  label?: string;
  /**
   * Whether the checkbox is in an indeterminate state (dash icon)
   */
  indeterminate?: boolean;
  /**
   * Whether the checkbox is in an error state. A color, and `aria-invalid` on
   * web; on iOS and Android say what is wrong in text of your own.
   */
  error?: boolean;
  /**
   * Custom style override (uses StyleSheet.flatten for web compatibility)
   */
  style?: StyleProp<ViewStyle>;
  /**
   * Style for the label text
   */
  labelStyle?: StyleProp<ViewStyle>;
  /**
   * Whether the field is required (shows asterisk in label)
   */
  required?: boolean;
}

function Checkbox({
  size = "md",
  label,
  indeterminate = false,
  error = false,
  style: styleOverride,
  labelStyle,
  required = false,
  checked,
  onCheckedChange,
  disabled,
  ...props
}: CheckboxProps) {
  const { theme, getContrastingColor, getFocusRingStyle } = useTheme();
  const reduceMotion = useReducedMotion();
  const sizeConfig = SIZE_CONFIGS[size];
  const focusRingStyle = getFocusRingStyle();
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!disabled,
    scaleTo: 0.92,
    haptic: false,
    reducedMotionOpacity: true,
  });

  const { focused, onFocus: showFocusRing, onBlur: hideFocusRing } = useFocusVisible();

  // Simple fast opacity for the checkmark icon
  const checkOpacity = useAnimatedValue(checked || indeterminate ? 1 : 0);
  const isVisuallyChecked = !!checked || indeterminate;

  const animateCheckOpacity = useCallback(
    (nextVisible: boolean) => {
      Animated.timing(checkOpacity, {
        toValue: nextVisible ? 1 : 0,
        duration: reduceMotion ? 0 : 60,
        useNativeDriver: shouldUseNativeDriver,
      }).start();
    },
    [checkOpacity, reduceMotion],
  );

  useEffect(() => {
    animateCheckOpacity(isVisuallyChecked);
  }, [animateCheckOpacity, isVisuallyChecked]);

  const wrappedOnCheckedChange = (next: boolean) => {
    if (next) hapticSelection();
    animateCheckOpacity(next);
    onCheckedChange?.(next);
  };

  // Dynamic border color with sufficient contrast against background
  const borderColor = error
    ? theme.colors.destructive
    : isVisuallyChecked
      ? theme.colors.primary
      : getContrastingColor(
        theme.colors.background,
        theme.colors.text,
        theme.colors.textDim
      );

  // Flatten style override for web compatibility
  const flattenedStyle = styleOverride ? StyleSheet.flatten(styleOverride) : undefined;

  // The primitive Root is the ONE control (role, state, name); the visual box
  // is a child so the control can be larger than what it draws. On web, where
  // `hitSlop` does nothing, a 16/20px box is below the 24px WCAG 2.5.8 minimum,
  // so the control grows to `spacing.minTarget` and takes the extra back in
  // negative margins — the row's layout does not move.
  const hitSize = Platform.OS === "web" ? Math.max(sizeConfig.size, spacing.minTarget) : sizeConfig.size;
  const hitOverflow = (hitSize - sizeConfig.size) / 2;
  // The label text names the control on every platform (react-native-web
  // maps `accessibilityLabel` to `aria-label`); no `useId` link, because ids
  // do not survive Expo Router's streamed hydration (see hooks/useHydrated).
  const rowLabel = useItemControlLabel({ ...props, accessibilityLabel: label });
  const labelLink = label !== undefined ? { accessibilityLabel: label } : rowLabel;

  const checkboxElement = (
    <Animated.View style={scaleStyle}>
      <CheckboxPrimitive.Root
        {...labelLink}
        // The error is otherwise a color. React Native has no such state.
        {...(Platform.OS === "web" && error ? { "aria-invalid": true } : null)}
        {...props}
        checked={checked}
        onCheckedChange={wrappedOnCheckedChange}
        disabled={disabled}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
        onFocus={showFocusRing}
        onBlur={hideFocusRing}
        style={{
          ...styles.control,
          minWidth: hitSize,
          minHeight: hitSize,
          ...(hitOverflow > 0 && { margin: -hitOverflow }),
          ...(Platform.OS === "web" && { cursor: disabled ? "not-allowed" : ("pointer" as any) }),
          // The ring is drawn on the box inside, so the browser's own outline
          // here would be a second one.
          ...(Platform.OS === "web" && focused && !disabled && { outlineStyle: "none" as any }),
        }}
        // Native: slop from the drawn box reaches `spacing.touchTarget` on both
        // axes (44 pt iOS, 48 dp Android), so a checkbox with no label is a
        // full target on its own. Web ignores `hitSlop` (see `hitSize`).
        hitSlop={props.hitSlop ?? targetSlopFor(sizeConfig.size)}
        accessibilityRole="checkbox"
        // The primitive sets `aria-checked={checked}`, which outranks
        // `accessibilityState` on native and is the DOM attribute on web, so a
        // partial state has to be stated here to read as "mixed".
        aria-checked={indeterminate ? "mixed" : !!checked}
        accessibilityState={{
          checked: indeterminate ? "mixed" : checked,
          disabled: !!disabled,
        }}
      >
        <View
          // Android: fixed native tree across disabled opacity flips (see `stateSurfaceProps`).
          {...stateSurfaceProps()}
          style={{
            ...styles.box,
            borderColor,
            backgroundColor: isVisuallyChecked ? theme.colors.primary : theme.colors.background,
            width: sizeConfig.size,
            height: sizeConfig.size,
            opacity: disabled ? 0.5 : 1,
            ...(flattenedStyle || {}),
            // Last, so a caller's `boxShadow` cannot take the ring away.
            ...(focused && !disabled ? focusRingStyle : null),
          }}
        >
          {/* The primitive mounts its indicator only while `checked`; an
              indeterminate box is unchecked but still draws its dash. */}
          <CheckboxPrimitive.Indicator
            forceMount={indeterminate || undefined}
            style={{
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Animated.View style={{ opacity: checkOpacity }}>
              {indeterminate ? (
                <Icon
                  name="minus"
                  size={sizeConfig.iconSize}
                  color={theme.colors.primaryForeground}
                />
              ) : (
                <Icon
                  name="check"
                  size={sizeConfig.iconSize}
                  color={theme.colors.primaryForeground}
                />
              )}
            </Animated.View>
          </CheckboxPrimitive.Indicator>
        </View>
      </CheckboxPrimitive.Root>
    </Animated.View>
  );

  // If no label, return just the checkbox
  if (!label) {
    return checkboxElement;
  }

  // With a label, a non-accessible wrapper extends the tap area to the text.
  // It carries no role or state: the primitive Root above is the only control
  // a screen reader meets, and it carries the label text as its name.
  return (
    <Pressable
      onPress={() => !disabled && wrappedOnCheckedChange(!checked)}
      style={[styles.container, labelStyle]}
      disabled={disabled}
      accessible={false}
      focusable={false}
      // react-native-web gives every Pressable a `tabIndex` of 0 and lets it win
      // over `focusable`, which made the row a second, nameless Tab stop.
      tabIndex={-1}
    >
      {checkboxElement}
      <View style={styles.labelContainer}>
        <StyledText
          selectable={false}
          style={[
            styles.label,
            { color: theme.colors.text },
            disabled && styles.disabledLabel,
            error && { color: theme.colors.destructive },
          ]}
        >
          {label}
          {required && (
            <StyledText selectable={false} style={[styles.required, { color: theme.colors.destructive }]}> *</StyledText>
          )}
        </StyledText>
      </View>
    </Pressable>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  control: {
    justifyContent: "center",
    alignItems: "center",
  },
  box: {
    // radiusXs (not radiusSm) — at the checkbox's 16-24px sizes, radiusSm
    // post-rebase (8px) reads as over-rounded; radiusXs keeps the same
    // proportion the box had before the radius rebase.
    borderRadius: spacing.radiusXs,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: Platform.select({ web: spacing.formRowMinHeight, default: spacing.touchTarget }),
  },
  // Not `flex: 1`: its zero basis gives the label no width on native when the
  // row is sized by its content (centered, or in a row of other controls).
  labelContainer: {
    flexGrow: 1,
    flexShrink: 1,
  },
  label: {
    fontSize: 14,
  },
  disabledLabel: {
    opacity: interaction.disabledOpacity,
  },
  required: {
    fontWeight: "bold",
  },
});

export { Checkbox };
