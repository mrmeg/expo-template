/**
 * Native slider indirection — Android variant.
 *
 * A package-owned port of `@expo/ui`'s community Android slider (`@expo/ui`
 * 58.0.23, `src/community/slider/Slider.android.tsx`, MIT licensed,
 * Copyright (c) 650 Industries, Inc.), built on the public
 * `@expo/ui/jetpack-compose` Material 3 `Slider`. It differs in the colors it
 * sets. The community slider maps the track and thumb tints only, so Material
 * keeps its own defaults for the rest:
 *
 *   - the step dots (one per step, so 99 of them at the default `step` of 1
 *     over 0 to 100) take Material You colors, which come from the wallpaper;
 *   - a disabled slider ignores the three tints and draws Material's disabled
 *     colors.
 *
 * Here every slot is set, enabled and disabled alike: `Slider.tsx` already
 * picks the colors for the state it is in, and dims the whole control when it
 * is disabled.
 */
import { Host, Slider as ComposeSlider } from "@expo/ui/jetpack-compose";
import { semantics } from "@expo/ui/jetpack-compose/modifiers";
import type { NativeSliderProps } from "./nativeSlider";

export type { NativeSliderProps } from "./nativeSlider";

export function NativeSlider({
  value,
  minimumValue,
  maximumValue,
  step,
  disabled,
  accessibilityLabel,
  onValueChange,
  minimumTrackTintColor,
  maximumTrackTintColor,
  thumbTintColor,
  activeTickColor,
  inactiveTickColor,
  style,
}: NativeSliderProps) {
  // Material counts the stops between the two ends.
  const steps = step > 0 ? Math.max(0, Math.round((maximumValue - minimumValue) / step) - 1) : 0;
  const colors = {
    thumbColor: thumbTintColor,
    activeTrackColor: minimumTrackTintColor,
    inactiveTrackColor: maximumTrackTintColor,
    activeTickColor,
    inactiveTickColor,
    disabledThumbColor: thumbTintColor,
    disabledActiveTrackColor: minimumTrackTintColor,
    disabledInactiveTrackColor: maximumTrackTintColor,
    disabledActiveTickColor: activeTickColor,
    disabledInactiveTickColor: inactiveTickColor,
  };

  return (
    <Host matchContents={{ vertical: true }} style={style}>
      <ComposeSlider
        value={value}
        min={minimumValue}
        max={maximumValue}
        steps={steps}
        enabled={!disabled}
        colors={colors}
        modifiers={accessibilityLabel === undefined ? undefined : [semantics({ contentDescription: accessibilityLabel })]}
        onValueChange={onValueChange}
      />
    </Host>
  );
}
