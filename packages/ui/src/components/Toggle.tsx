import React, { useState } from "react";
import { Icon } from "./Icon";
import { TextClassContext, TextColorContext, TextSelectabilityContext } from "./StyledText.context";
import { useTheme } from "../hooks/useTheme";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { spacing } from "../constants/spacing";
import { getWebHitInsets, verticalSlopFor, WebHitTarget } from "../lib/webHitTarget";
import { interaction } from "../constants/interaction";
import { hapticSelection } from "../lib/haptics";
import { busyState, webBusy } from "../lib/busyState";
import { primaryLabel } from "../lib/primaryInk";
import { useScalePress } from "../hooks/useScalePress";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useItemControlLabel } from "./Item";
import * as TogglePrimitive from "@rn-primitives/toggle";
import { Platform, StyleSheet, ViewStyle, ActivityIndicator, StyleProp, Animated } from "react-native";
import type { IconProps } from "./Icon";
import { palette } from "../constants/colors";

// Size configurations
const TOGGLE_SIZES = {
  sm: {
    height: 32,
    minWidth: 32,
    paddingHorizontal: spacing.sm,
    fontSize: 12,
    iconSize: spacing.iconSm,
  },
  default: {
    height: 36,
    minWidth: 36,
    paddingHorizontal: spacing.md,
    fontSize: 13,
    iconSize: spacing.iconMd,
  },
  lg: {
    height: 40,
    minWidth: 40,
    paddingHorizontal: spacing.lg,
    fontSize: 14,
    iconSize: spacing.iconMd,
  },
};

/** How much `primary` a pressed default toggle is filled with. */
const PRESSED_TINT = 0.1;

export type ToggleVariant = "default" | "outline";
export type ToggleSize = "sm" | "default" | "lg";
export type ToggleShape = "default" | "square" | "circle";

interface ToggleProps extends Omit<TogglePrimitive.RootProps, "style"> {
  /**
   * Visual style variant
   * - default: transparent background with a control's edge (the `input` token)
   * - outline: primary border with transparent background
   * @default "default"
   */
  variant?: ToggleVariant;
  /**
   * Size of the toggle button
   * - sm: 32px height
   * - default: 36px height
   * - lg: 40px height
   * The box grows taller with the label at large text sizes. Native targets
   * reach `spacing.touchTarget` through vertical `hitSlop`; web through a
   * transparent hit extender.
   * @default "default"
   */
  size?: ToggleSize;
  /**
   * Shape of the toggle button
   * - default: rounded corners (radiusMd)
   * - square: sharp corners (0)
   * - circle: fully rounded (radiusFull)
   * @default "default"
   */
  shape?: ToggleShape;
  /**
   * Whether the toggle is in a loading state
   * Shows spinner and disables interaction
   */
  loading?: boolean;
  /**
   * Whether the toggle is icon-only (equal padding)
   * Optimizes padding for icon buttons
   */
  iconOnly?: boolean;
  /**
   * Custom style override (uses StyleSheet.flatten for web compatibility)
   */
  style?: StyleProp<ViewStyle>;
}

/**
 * Enhanced Toggle Component
 *
 * Features:
 * - 2 variants (default, outline)
 * - 3 sizes (sm, default, lg)
 * - 3 shapes (default, square, circle)
 * - Loading state with spinner
 * - Icon-only optimization
 * - Style prop support
 * - Full accessibility
 *
 * Usage:
 * ```tsx
 * // Basic
 * const [pressed, setPressed] = useState(false);
 * <Toggle pressed={pressed} onPressedChange={setPressed}>
 *   <SansSerifText>Show archived</SansSerifText>
 * </Toggle>
 *
 * // With icon
 * <Toggle pressed={pressed} onPressedChange={setPressed} iconOnly>
 *   <ToggleIcon name="bold" />
 * </Toggle>
 *
 * // Different shapes
 * <Toggle shape="square" pressed={pressed} onPressedChange={setPressed}>
 *   <SansSerifText>Square</SansSerifText>
 * </Toggle>
 *
 * <Toggle shape="circle" iconOnly pressed={pressed} onPressedChange={setPressed}>
 *   <ToggleIcon name="bold" />
 * </Toggle>
 *
 * // Loading state
 * <Toggle loading pressed={pressed} onPressedChange={setPressed}>
 *   <SansSerifText>Loading...</SansSerifText>
 * </Toggle>
 * ```
 */
// Dev-only, once per session: the same unnamed toggle re-renders constantly.
let warnedIconOnly = false;

function Toggle({
  variant = "default",
  size = "default",
  shape = "default",
  loading = false,
  iconOnly = false,
  style: styleOverride,
  onPressedChange,
  ...props
}: ToggleProps) {
  const themed = useTheme();
  const { theme, getContrastingColor, getFocusRingStyle, withAlpha } = themed;
  const sizeConfig = TOGGLE_SIZES[size];
  const focusRingStyle = getFocusRingStyle();

  // Calculate text color based on state and variant
  const getTextColor = () => {
    if (props.pressed) {
      if (variant === "outline") {
        // When pressed with outline variant, background is primary
        return getContrastingColor(
          theme.colors.primary,
          palette.white,
          palette.black
        );
      }
      // When pressed with default variant, use primary color over its own tint
      return primaryLabel(themed, PRESSED_TINT);
    }
    // When not pressed, use base content or primary for outline
    return variant === "outline" ? primaryLabel(themed) : theme.colors.text;
  };

  const textColor = getTextColor();

  // Determine border radius based on shape
  const getBorderRadius = () => {
    if (shape === "square") return 0;
    if (shape === "circle") return spacing.radiusFull;
    return spacing.radiusMd;
  };

  // Flatten style override for web compatibility
  const flattenedStyle = styleOverride ? StyleSheet.flatten(styleOverride) : undefined;

  const isDisabled = props.disabled || loading;
  const children = props.children;

  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!isDisabled,
    scaleTo: interaction.controlPressedScale,
    haptic: false,
    reducedMotionOpacity: true,
  });
  const reduceMotion = useReducedMotion();

  // A toggle is a selection control: its state change is the haptic moment,
  // not the press, so it follows the `"selection"` setting like Switch does.
  const handlePressedChange = (next: boolean) => {
    hapticSelection();
    onPressedChange?.(next);
  };

  const { focused, onFocus: showFocusRing, onBlur: hideFocusRing } = useFocusVisible();
  const rowLabel = useItemControlLabel(props);

  if (
    process.env.NODE_ENV !== "production" &&
    iconOnly &&
    !warnedIconOnly &&
    props.accessibilityLabel === undefined &&
    props["aria-label"] === undefined &&
    props["aria-labelledby"] === undefined &&
    rowLabel.accessibilityLabel === undefined &&
    rowLabel["aria-labelledby"] === undefined
  ) {
    warnedIconOnly = true;
    console.warn(
      "Toggle: an icon-only toggle (`iconOnly`) has no accessible name. Pass `accessibilityLabel` " +
        "(what the toggle turns on, e.g. \"Bold\") so screen readers announce more than \"button\".",
    );
  }

  // Touch target, vertical only (as Button), so toggles side by side never
  // share one: native slop reaches `spacing.touchTarget`; web, where
  // react-native-web ignores `hitSlop`, a transparent child inside the drawn
  // box reaches 44pt.
  const slop = verticalSlopFor(sizeConfig.height);
  const hitTarget = (
    <WebHitTarget
      insets={Platform.OS === "web" ? getWebHitInsets(undefined, sizeConfig.height) : null}
      border={styles.root.borderWidth}
    />
  );

  return (
    <TextColorContext.Provider value={textColor}>
      <TextClassContext.Provider value="">
        <Animated.View style={scaleStyle}>
        <TogglePrimitive.Root
          {...rowLabel}
          {...webBusy(loading)}
          {...props}
          disabled={isDisabled}
          onPressedChange={handlePressedChange}
          onPressIn={pressHandlers.onPressIn}
          onPressOut={pressHandlers.onPressOut}
          onFocus={showFocusRing}
          onBlur={hideFocusRing}
          style={{
            ...styles.root,
            // `minHeight`, so a label scaled up by the system text size grows
            // the box instead of clipping.
            minHeight: sizeConfig.height,
            minWidth: sizeConfig.minWidth,
            paddingHorizontal: iconOnly ? sizeConfig.height / 2 - sizeConfig.iconSize / 2 : sizeConfig.paddingHorizontal,
            borderRadius: getBorderRadius(),
            // Base variant styles
            ...(variant === "default" && !props.pressed && {
              backgroundColor: "transparent",
              borderColor: theme.colors.input,
            }),
            ...(variant === "default" && props.pressed && {
              backgroundColor: withAlpha(theme.colors.primary, PRESSED_TINT),
              borderColor: theme.colors.primary,
            }),
            // Outline variant styles
            ...(variant === "outline" && !props.pressed && {
              backgroundColor: "transparent",
              borderColor: theme.colors.primary,
            }),
            ...(variant === "outline" && props.pressed && {
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.primary,
            }),
            // Disabled state
            opacity: isDisabled ? interaction.disabledOpacity : 1,
            // Web-specific styles
            ...(Platform.OS === "web" && {
              cursor: isDisabled ? "not-allowed" : ("pointer" as any),
              ...(!reduceMotion && { transition: "all 150ms" }),
              userSelect: "none" as any,
            }),
            // Apply custom style override
            ...(flattenedStyle || {}),
            // Last, so a caller's `boxShadow` cannot take the ring away.
            ...(focused && !isDisabled ? focusRingStyle : null),
          }}
          hitSlop={props.hitSlop ?? { top: slop, bottom: slop }}
          accessibilityRole="button"
          accessibilityState={{
            selected: props.pressed,
            disabled: !!isDisabled,
            busy: busyState(loading, props.accessibilityLabel ?? props["aria-label"] ?? rowLabel.accessibilityLabel),
          }}
        >
          {loading ? (
            <>
              <TextSelectabilityContext.Provider value={false}>
                <ActivityIndicator size="small" color={textColor} />
              </TextSelectabilityContext.Provider>
              {hitTarget}
            </>
          ) : typeof children === "function" ? (
            (state: any) => (
              <>
                <TextSelectabilityContext.Provider value={false}>
                  {children(state)}
                </TextSelectabilityContext.Provider>
                {hitTarget}
              </>
            )
          ) : (
            <>
              <TextSelectabilityContext.Provider value={false}>
                {children}
              </TextSelectabilityContext.Provider>
              {hitTarget}
            </>
          )}
        </TogglePrimitive.Root>
        </Animated.View>
      </TextClassContext.Provider>
    </TextColorContext.Provider>
  );
}

/**
 * ToggleIcon Component
 * Icon wrapper for use inside Toggle buttons
 * Takes `Icon`'s props; the color defaults to the Toggle's text color, and the
 * icon is decorative (the control's label names it).
 *
 * Usage:
 * ```tsx
 * <Toggle pressed={pressed} onPressedChange={setPressed}>
 *   <ToggleIcon name="bold" />
 * </Toggle>
 * ```
 */
function ToggleIcon(props: IconProps) {
  const contextColor = React.use(TextColorContext);
  return <Icon decorative color={contextColor} {...props} />;
}

const styles = /*#__PURE__*/ StyleSheet.create({
  root: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderWidth: 1,
  },
});

export { Toggle, ToggleIcon };
export type { ToggleProps };
