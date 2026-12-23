import { palette } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { useTheme } from "../hooks/useTheme";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { useTreatment } from "../hooks/useTreatment";
import { hapticSelection } from "../lib/haptics";
import { interaction } from "../constants/interaction";
import { stateSurfaceProps } from "../lib/stateSurface";
import { busyState, webBusy } from "../lib/busyState";
import { MotionView } from "../lib/MotionView";
import * as SwitchPrimitives from "@rn-primitives/switch";
import React, { useCallback, useEffect, useRef } from "react";
import { ActivityIndicator, Platform, StyleProp, StyleSheet, View, ViewStyle, Animated } from "react-native";
import { StyledText } from "./StyledText";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useScalePress } from "../hooks/useScalePress";
import { durations, easings } from "../constants/motion";
import { useItemControlLabel } from "./Item";
import { verticalSlopFor } from "../lib/webHitTarget";

/** Side slop: a switch usually ends a row, so a little reach past each end is safe. */
const SIDE_HIT_SLOP = 8;

/**
 * Switch variant styles
 */
export type SwitchVariant = "default" | "ios";

interface SwitchProps extends Omit<SwitchPrimitives.RootProps, "style"> {
  /**
   * Visual variant
   * @default "default"
   */
  variant?: SwitchVariant;
  /**
   * Optional label to display when switch is ON (checked). Drawn inside the
   * track at a third of its height and capped at the default text size (the
   * track cannot grow); the on/off state is announced to assistive tech.
   */
  labelOn?: string;
  /**
   * Optional label to display when switch is OFF (unchecked)
   */
  labelOff?: string;
  /**
   * Custom size for the switch container
   * Default: { width: 44, height: 24 }
   */
  size?: { width: number; height: number };
  /**
   * Custom size for the thumb (sliding circle)
   * Default: 20
   */
  thumbSize?: number;
  /**
   * Whether to show a loading spinner inside the thumb
   */
  loading?: boolean;
  /**
   * Custom style override (uses StyleSheet.flatten for web compatibility)
   */
  style?: StyleProp<ViewStyle>;
}

function Switch({
  variant = "default",
  labelOn,
  labelOff,
  size = { width: 44, height: 24 },
  thumbSize = 20,
  loading = false,
  style: styleOverride,
  onCheckedChange,
  ...props
}: SwitchProps) {
  const { theme, getContrastingColor, getShadowStyle, getFocusRingStyle, withAlpha } = useTheme();
  const reduceMotion = useReducedMotion();
  const switchTrack = useTreatment("switchTrack");
  const hasMounted = useRef(false);
  const focusRingStyle = getFocusRingStyle();
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!props.disabled,
    scaleTo: interaction.controlPressedScale,
    haptic: false,
    reducedMotionOpacity: true,
  });

  const { focused, onFocus: showFocusRing, onBlur: hideFocusRing } = useFocusVisible();
  // Inside an Item row with no label of its own, the switch is named by the
  // row title (aria-labelledby on web, accessibilityLabel on native).
  const rowLabel = useItemControlLabel(props);

  // Fire haptic on user-initiated toggles (skip initial mount)
  const disabled = !!props.disabled;
  const wrappedOnCheckedChange = useCallback(
    (checked: boolean) => {
      // The web primitive toggles on Space without looking at `disabled`, and
      // a switch keeps focus when a save disables it.
      if (disabled) return;
      if (hasMounted.current) hapticSelection();
      onCheckedChange?.(checked);
    },
    [disabled, onCheckedChange],
  );

  useEffect(() => {
    hasMounted.current = true;
  }, []);

  // Thumb slides from left to right with equal inset on every side.
  const thumbInset = Math.max(2, (size.height - thumbSize) / 2);
  const thumbTravel = Math.max(0, size.width - thumbSize - thumbInset * 2);
  const labelGap = spacing.xs;
  const labelHorizontalInset = spacing.xs;

  const isIOS = variant === "ios";
  // `switchTrack`: "primary" fills the on-track with `primary` on every
  // platform (the `ios` variant included); "accent" is the accent, with the
  // `ios` variant keeping the system green.
  const primaryTrack = switchTrack === "primary";
  const checkedColor = primaryTrack ? theme.colors.primary : isIOS ? "#34C759" : theme.colors.accent;
  const uncheckedColor = theme.dark ? withAlpha(palette.white, 0.16) : theme.colors.input;
  const trackBg = props.checked ? checkedColor : uncheckedColor;
  const trackBorderColor = props.checked
    ? withAlpha(checkedColor, theme.dark ? 0.55 : 0.42)
    : theme.dark
      ? withAlpha(palette.white, 0.24)
      : palette.gray300;
  // Dark `primary` is a light grey, so the checked primary track takes the
  // dark `primaryForeground` thumb. Unchecked, that dark thumb vanished into
  // the dim track, so it takes `textDim`: clearly visible, still quieter than
  // on. Light stays white.
  const thumbBackgroundColor = primaryTrack
    ? theme.dark
      ? props.checked ? theme.colors.primaryForeground : theme.colors.textDim
      : palette.white
    : theme.dark ? palette.gray100 : palette.white;
  const thumbBorderColor = theme.dark
    ? withAlpha(palette.black, 0.36)
    : withAlpha(palette.black, 0.1);
  const thumbIndicatorColor = props.checked ? checkedColor : theme.colors.textDim;

  // Calculate label color for ON state
  const labelOnColor = getContrastingColor(
    checkedColor,
    palette.white,
    palette.black
  );

  const labelFontSize = size.height / 3;
  // The track is a fixed shape, so text scaling cannot grow it: the inline
  // labels stay at their drawn size rather than spill under the thumb.
  const labelMaxScale = 1;
  // Vertical slop reaches `spacing.touchTarget` from the drawn track height.
  const verticalSlop = verticalSlopFor(size.height);

  // Flatten style override for web compatibility
  const flattenedStyle = styleOverride ? StyleSheet.flatten(styleOverride) : undefined;

  return (
    <Animated.View style={scaleStyle}>
    <SwitchPrimitives.Root
      {...rowLabel}
      {...webBusy(loading)}
      {...props}
      onCheckedChange={wrappedOnCheckedChange}
      onKeyDown={(event) => {
        props.onKeyDown?.(event);
        // Only the web primitive reads this. Space toggles the switch there and
        // must not also scroll the page.
        if (event.key === " ") event.preventDefault();
      }}
      onPressIn={pressHandlers.onPressIn}
      onPressOut={pressHandlers.onPressOut}
      onFocus={showFocusRing}
      onBlur={hideFocusRing}
      style={{
        position: "relative",
        width: size.width,
        height: size.height,
        borderRadius: size.height / 2,
        justifyContent: "center",
        opacity: props.disabled ? 0.5 : 1,
        ...(Platform.OS === "web" && { cursor: props.disabled ? "not-allowed" : ("pointer" as any) }),
        ...(flattenedStyle || {}),
        // Last, so a caller's `boxShadow` cannot take the ring away.
        ...(focused && !props.disabled ? focusRingStyle : null),
      }}
      hitSlop={props.hitSlop ?? { top: verticalSlop, bottom: verticalSlop, left: SIDE_HIT_SLOP, right: SIDE_HIT_SLOP }}
      accessibilityRole="switch"
      accessibilityState={{
        checked: props.checked,
        disabled: !!props.disabled,
        busy: busyState(loading, props.accessibilityLabel ?? props["aria-label"] ?? rowLabel.accessibilityLabel),
      }}
    >
      {/* Track background */}
      <View
        style={{
          ...StyleSheet.absoluteFill,
          borderRadius: size.height / 2,
          backgroundColor: trackBg,
          borderWidth: 1,
          borderColor: trackBorderColor,
          pointerEvents: "none",
        }}
      />

      {/* Label ON */}
      {labelOn && !isIOS && (
        <View
          {...stateSurfaceProps()}
          style={{
            ...styles.label,
            left: labelHorizontalInset,
            right: thumbInset + thumbSize + labelGap,
            opacity: props.checked ? 1 : 0,
          }}
        >
          <StyledText
            selectable={false}
            fontWeight="bold"
            maxFontSizeMultiplier={labelMaxScale}
            style={{
              fontSize: labelFontSize,
              color: labelOnColor,
              userSelect: "none",
            }}
          >
            {labelOn}
          </StyledText>
        </View>
      )}

      {/* Thumb */}
      <SwitchPrimitives.Thumb>
        <MotionView
          style={{
            width: thumbSize,
            height: thumbSize,
            marginLeft: thumbInset,
            borderRadius: thumbSize / 2,
            backgroundColor: thumbBackgroundColor,
            borderWidth: 1,
            borderColor: thumbBorderColor,
            justifyContent: "center",
            alignItems: "center",
            ...getShadowStyle("subtle"),
            transform: [{ translateX: props.checked ? thumbTravel : 0 }],
            transitionProperty: "transform",
            transitionDuration: reduceMotion ? "0ms" : `${durations.fast}ms`,
            transitionTimingFunction: easings.move,
          }}
        >
          {loading && (
            <ActivityIndicator
              size="small"
              color={thumbIndicatorColor}
            />
          )}
        </MotionView>
      </SwitchPrimitives.Thumb>

      {/* Label OFF */}
      {labelOff && !isIOS && (
        <View
          {...stateSurfaceProps()}
          style={{
            ...styles.label,
            left: thumbInset + thumbSize + labelGap,
            right: labelHorizontalInset,
            opacity: props.checked ? 0 : 1,
          }}
        >
          <StyledText
            selectable={false}
            fontWeight="bold"
            maxFontSizeMultiplier={labelMaxScale}
            style={{
              fontSize: labelFontSize,
              color: theme.colors.text,
              userSelect: "none",
            }}
          >
            {labelOff}
          </StyledText>
        </View>
      )}
    </SwitchPrimitives.Root>
    </Animated.View>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  label: {
    position: "absolute",
    top: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    pointerEvents: "none",
  },
});

export { Switch };
