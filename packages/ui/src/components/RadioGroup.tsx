import React, { createContext, use, useEffect, useState } from "react";
import { View, StyleSheet, StyleProp, ViewStyle, Pressable, Platform, Animated } from "react-native";
import { StyledText } from "./StyledText";
import { useTheme } from "../hooks/useTheme";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";
import { hapticSelection } from "../lib/haptics";
import { useAnimatedValue } from "../lib/useAnimatedValue";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useScalePress } from "../hooks/useScalePress";
import { shouldUseNativeDriver } from "../lib/animations";
import { useIconScale } from "../lib/largeText";
import * as RadioGroupPrimitive from "@rn-primitives/radio-group";
import { webCollectionItem } from "../lib/webCollectionItem";
import { targetSlopFor } from "../lib/webHitTarget";
import { webSpacePress } from "../lib/webSpacePress";


/**
 * Size variants for RadioGroup items
 */
export type RadioGroupSize = "sm" | "md" | "lg";

const SIZE_CONFIGS: Record<RadioGroupSize, { outer: number; inner: number; borderWidth: number }> = {
  sm: { outer: 16, inner: 8, borderWidth: 1 },
  md: { outer: 20, inner: 10, borderWidth: 1 },
  lg: { outer: 24, inner: 12, borderWidth: 1 },
};

// Context to share size, error, and current value from root to items
interface RadioGroupContextValue {
  size: RadioGroupSize;
  error: boolean;
  /** The group's own `disabled`, which disables every item. */
  disabled: boolean;
  value: string | undefined;
  onValueChange: (val: string) => void;
}

const RadioGroupContext = createContext<RadioGroupContextValue | null>(null);

function handleRadioPress() {
  hapticSelection();
}

function useRadioGroupContext() {
  const context = use(RadioGroupContext);
  if (context === null) {
    throw new Error(
      "RadioGroup compound components cannot be rendered outside the RadioGroup component"
    );
  }
  return context;
}

export interface RadioGroupProps extends Omit<RadioGroupPrimitive.RootProps, "style"> {
  /**
   * Size variant for all items
   * @default "md"
   */
  size?: RadioGroupSize;
  /**
   * Whether the group is in an error state. A color, and `aria-invalid` on
   * web; on iOS and Android say what is wrong in text of your own.
   */
  error?: boolean;
  /**
   * Custom style override
   */
  style?: StyleProp<ViewStyle>;
}

/**
 * RadioGroup Component
 * A group of radio buttons for single selection.
 * Uses @rn-primitives/radio-group with animated indicators.
 *
 * Usage:
 * ```tsx
 * const [value, setValue] = useState("option1");
 * <RadioGroup value={value} onValueChange={setValue}>
 *   <RadioGroup.Item value="option1" label="Option 1" />
 *   <RadioGroup.Item value="option2" label="Option 2" />
 *   <RadioGroup.Item value="option3" label="Option 3" />
 * </RadioGroup>
 * ```
 */
function RadioGroupRoot({
  size = "md",
  error = false,
  disabled = false,
  value,
  onValueChange,
  style: styleOverride,
  children,
  ...props
}: RadioGroupProps) {
  const flattenedStyle = styleOverride ? StyleSheet.flatten(styleOverride) : undefined;

  const contextValue = React.useMemo(
    () => ({ size, error, disabled, value, onValueChange }),
    [size, error, disabled, value, onValueChange]
  );

  return (
    <RadioGroupContext.Provider value={contextValue}>
      <RadioGroupPrimitive.Root
        // The error is otherwise a color. React Native has no such state.
        {...(Platform.OS === "web" && error ? { "aria-invalid": true } : null)}
        {...props}
        disabled={disabled}
        value={value}
        onValueChange={onValueChange}
        style={{
          flexDirection: "column",
          gap: spacing.listItemSpacing,
          ...(flattenedStyle || {}),
        }}
      >
        {children}
      </RadioGroupPrimitive.Root>
    </RadioGroupContext.Provider>
  );
}

export interface RadioGroupItemProps extends Omit<RadioGroupPrimitive.ItemProps, "style"> {
  /**
   * Optional label text displayed next to the radio button
   */
  label?: string;
  /**
   * Whether the field is required (shows asterisk in label)
   */
  required?: boolean;
  /**
   * Custom style override for the radio circle
   */
  style?: StyleProp<ViewStyle>;
  /**
   * Style for the label container row
   */
  labelStyle?: StyleProp<ViewStyle>;
}

/**
 * RadioGroupItem Component
 * Individual radio button with optional label.
 * Must be rendered inside a RadioGroup.
 */
function RadioGroupItem({
  label,
  required = false,
  style: styleOverride,
  labelStyle,
  value: itemValue,
  disabled: itemDisabled,
  ...props
}: RadioGroupItemProps) {
  const { theme, getContrastingColor, getFocusRingStyle } = useTheme();
  const reduceMotion = useReducedMotion();
  const { size, error, disabled: groupDisabled, value: groupValue, onValueChange } = useRadioGroupContext();
  // A disabled group disables every item: the primitive already refuses the
  // press on the circle, and the label press and the dimming follow it here.
  const disabled = groupDisabled || !!itemDisabled;
  const scale = useIconScale();
  const sizeConfig = {
    outer: SIZE_CONFIGS[size].outer * scale,
    inner: SIZE_CONFIGS[size].inner * scale,
    borderWidth: SIZE_CONFIGS[size].borderWidth,
  };
  const focusRingStyle = getFocusRingStyle();
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled,
    scaleTo: 0.92,
    haptic: false,
    reducedMotionOpacity: true,
  });

  const { focused, onFocus: showFocusRing, onBlur: hideFocusRing } = useFocusVisible();
  // On web the arrow keys stop on a disabled radio too, without choosing it.
  const showsRing = focused && (Platform.OS === "web" || !disabled);

  const isChecked = groupValue === itemValue;

  // Animated dot scale — follows Checkbox opacity pattern
  const dotScale = useAnimatedValue(isChecked ? 1 : 0);

  useEffect(() => {
    Animated.timing(dotScale, {
      toValue: isChecked ? 1 : 0,
      duration: reduceMotion ? 0 : 60,
      useNativeDriver: shouldUseNativeDriver,
    }).start();
  }, [isChecked, reduceMotion, dotScale]);

  // Border color follows Checkbox pattern
  const borderColor = error
    ? theme.colors.destructive
    : isChecked
      ? theme.colors.primary
      : getContrastingColor(
        theme.colors.background,
        theme.colors.text,
        theme.colors.textDim
      );

  const flattenedStyle = styleOverride ? StyleSheet.flatten(styleOverride) : undefined;

  // The primitive Item is the ONE control; the drawn circle is a child so the
  // control can be bigger than it looks. `hitSlop` is inert on web, where a
  // 16/20px circle sits under the 24px WCAG 2.5.8 minimum: the control grows
  // to `spacing.minTarget` and takes the extra back in negative margins.
  const hitSize = Platform.OS === "web" ? Math.max(sizeConfig.outer, spacing.minTarget) : sizeConfig.outer;
  const hitOverflow = (hitSize - sizeConfig.outer) / 2;
  // The label text names the control on every platform; no `useId` link (ids
  // do not survive Expo Router's streamed hydration — see hooks/useHydrated).
  const labelLink = label !== undefined ? { accessibilityLabel: label } : undefined;

  const radioElement = (
    <Animated.View style={scaleStyle}>
      <RadioGroupPrimitive.Item
        {...labelLink}
        {...props}
        {...webCollectionItem(props)}
        {...webSpacePress(props.onKeyDown)}
        value={itemValue}
        disabled={disabled}
        onPress={handleRadioPress}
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
          // The ring is drawn on the circle inside, so the browser's own outline
          // here would be a second one.
          ...(Platform.OS === "web" && showsRing && { outlineStyle: "none" as any }),
        }}
        // Native: slop from the drawn circle reaches `spacing.touchTarget` on
        // both axes, so an item with no label is a full target on its own.
        hitSlop={props.hitSlop ?? targetSlopFor(sizeConfig.outer)}
      >
        <View
          style={{
            ...styles.radio,
            borderColor,
            backgroundColor: theme.colors.background,
            borderRadius: sizeConfig.outer / 2,
            borderWidth: sizeConfig.borderWidth,
            width: sizeConfig.outer,
            height: sizeConfig.outer,
            opacity: disabled ? 0.5 : 1,
            ...(flattenedStyle || {}),
            // Last, so a caller's `boxShadow` cannot take the ring away.
            ...(showsRing ? focusRingStyle : null),
          }}
        >
          {/* Render the dot outside the Indicator so animation works on both
              mount and unmount. The primitive Item already handles aria-checked
              and accessibility state for screen readers. */}
          <Animated.View
            style={[
              { transform: [{ scale: dotScale }] },
              {
                width: sizeConfig.inner,
                height: sizeConfig.inner,
                borderRadius: sizeConfig.inner / 2,
                backgroundColor: theme.colors.primary,
              },
            ]}
          />
        </View>
      </RadioGroupPrimitive.Item>
    </Animated.View>
  );

  // If no label, return just the radio button
  if (!label) {
    return radioElement;
  }

  // With a label, a non-accessible wrapper extends the tap area to the text;
  // the primitive Item above stays the only radio a screen reader meets, and
  // it carries the label text as its name.
  return (
    <Pressable
      onPress={() => {
        if (!disabled) {
          hapticSelection();
          onValueChange(itemValue);
        }
      }}
      style={[styles.container, labelStyle]}
      disabled={disabled}
      accessible={false}
      focusable={false}
      // react-native-web gives every Pressable a `tabIndex` of 0 and lets it win
      // over `focusable`, which made each labeled row a second, nameless Tab stop.
      tabIndex={-1}
    >
      {radioElement}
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
  radio: {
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

// Compound export
const RadioGroupComponent = Object.assign(RadioGroupRoot, {
  Item: RadioGroupItem,
});

export { RadioGroupComponent as RadioGroup, RadioGroupItem };
