import React, { useCallback, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { NativeSegmentedControl } from "./nativeSegmentedControl";
import { useTheme } from "../hooks/useTheme";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { useTreatment } from "../hooks/useTreatment";
import { hapticSelection } from "../lib/haptics";
import { MotionView } from "../lib/MotionView";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";
import { durations, easings } from "../constants/motion";
import { StyledText } from "./StyledText";
import { raisedSelectionFill, raisedSelectionShadow } from "../lib/selectionFill";

/**
 * SegmentedControl — a horizontal single-select control backed by the
 * platform's native segmented control through `./nativeSegmentedControl`
 * (`@expo/ui`'s community control on iOS, its Material segmented buttons on
 * Android):
 *
 *   - iOS:     SwiftUI segmented `Picker` (system-styled).
 *   - Android: a Material segmented control, accent-tinted via `tintColor`,
 *     with a readable selected label (`nativeSegmentedControl.android.tsx`).
 *   - Web:     the kit's own themed control (see `DrawnSegmentedControl`).
 *
 * `size="lg"` draws the kit's own control (`DrawnSegmentedControl`) on every
 * platform at `spacing.touchTarget` (44 pt; 48 dp on Android), because the native control's
 * height is fixed by the system: about 32 pt on iOS, and the 40 dp Material 3
 * segmented button on Android.
 *
 * The API is value-based to match the rest of the design system (RadioGroup /
 * Tabs / Select): pass the segment `values` plus a controlled `value` (or
 * `defaultValue` for uncontrolled), and read selections back as the chosen
 * string. A `value` that is not in `values` selects no segment. A selection
 * haptic fires on each change, matching Switch / Checkbox (see
 * `hapticSelection`).
 *
 * Theming: the `segmentedSelection` treatment (`setTreatments`, `applyLook`)
 * picks how the drawn control (web, and `size="lg"` on every platform) marks
 * the selected segment. The default, `"surface"`, raises a pill with a soft
 * shadow on the `muted` track and keeps the label in `text`: `background` in
 * light, and `borderStrong` in dark, where `background` is darker than the
 * track (`raisedSelectionFill`). `"accent"` fills the pill with the theme
 * accent (or `tintColor`) instead. An
 * explicit `tintColor` always fills the pill, whichever treatment is active.
 * The native `md` controls are unaffected by the treatment: Android is
 * accent-tinted via `tintColor` with a contrasting `activeContentColor`, and
 * iOS draws the untinted system segmented control (leaving UIKit's paired
 * system pill and label intact; `@expo/ui` can tint the pill without styling
 * the label, which broke contrast on dark-mode and dark brand accents) — pass
 * `appearance` to force light/dark there, or use `size="lg"` for a themed pill.
 *
 * Drawn control: `@expo/ui`'s vendored web control paints every label white
 * once a `tintColor` is passed, so unselected labels vanished on the light
 * track and the disabled state was unreadable; it also exposes no label
 * styling. The kit draws the control itself on web, and for `size="lg"` on iOS
 * and Android, from theme tokens (`muted` track, accent pill, a contrasting
 * selected label, `mutedForeground` for the rest, the shared disabled opacity
 * and focus ring). `appearance` is ignored there; the theme decides.
 *
 * @example
 * ```tsx
 * <SegmentedControl
 *   values={["Day", "Week", "Month"]}
 *   value={range}
 *   onValueChange={setRange}
 * />
 * ```
 */

export interface SegmentedControlProps {
  /** Segment labels, in display order. */
  values: string[];
  /**
   * Controlled selected value. Omit to use uncontrolled mode with
   * `defaultValue`. A value that is not in `values` selects no segment.
   */
  value?: string;
  /**
   * Initial selected value for uncontrolled mode. Defaults to the first
   * segment. A value not in `values` selects none.
   */
  defaultValue?: string;
  /** Called with the selected segment's value. */
  onValueChange?: (value: string) => void;
  /** Disable interaction. @default false */
  disabled?: boolean;
  /**
   * Control size. `md` is the platform control (system height: about 32 pt on
   * iOS, 40 dp on Android). `lg` is the kit-drawn control at
   * `spacing.touchTarget` (44; 48 on Android) on every platform, for screens
   * that need full-size targets. On `lg`, `tintColor` applies on iOS too, and `appearance` is
   * ignored (the theme decides), as on web today.
   * @default "md"
   */
  size?: "md" | "lg";
  /**
   * Fill for the selected segment. Defaults to the theme accent on Android and
   * under the `"accent"` treatment, and to the raised pill under `"surface"`:
   * `background` in light, `borderStrong` in dark, one step lighter than the
   * `muted` track (an explicit value always wins). Applied on Android, web and
   * `size="lg"`; the native iOS control uses the system style.
   */
  tintColor?: string;
  /**
   * Force a color scheme irrespective of the system theme (native iOS/Android;
   * web and `size="lg"` follow the theme).
   */
  appearance?: "light" | "dark";
  /** Style override for the control. */
  style?: StyleProp<ViewStyle>;
}

function SegmentedControl({
  values,
  value: controlledValue,
  defaultValue,
  onValueChange,
  disabled = false,
  size = "md",
  tintColor,
  appearance,
  style,
}: SegmentedControlProps) {
  const { theme, getContrastingColor } = useTheme();
  const [internalValue, setInternalValue] = React.useState<string | undefined>(defaultValue);

  const isControlled = controlledValue !== undefined;
  const value = isControlled ? controlledValue : internalValue;

  // Uncontrolled with no `defaultValue` selects the first segment; a value that
  // is not in `values` gives -1, which selects no segment.
  const selectedIndex = value === undefined ? 0 : values.indexOf(value);

  const lastIndex = useRef(selectedIndex);
  const handleValueChange = useCallback(
    (next: string) => {
      const nextIndex = values.indexOf(next);
      if (nextIndex !== lastIndex.current) {
        lastIndex.current = nextIndex;
        hapticSelection();
      }
      if (!isControlled) setInternalValue(next);
      onValueChange?.(next);
    },
    [isControlled, onValueChange, values],
  );

  if (Platform.OS === "web" || size === "lg") {
    return (
      <DrawnSegmentedControl
        values={values}
        selectedIndex={selectedIndex}
        height={TRACK_HEIGHTS[size]}
        disabled={disabled}
        tintColor={tintColor}
        onSelect={handleValueChange}
        style={style}
      />
    );
  }

  return (
    <NativeSegmentedControl
      values={values}
      selectedIndex={selectedIndex}
      enabled={!disabled}
      onValueChange={handleValueChange}
      tintColor={tintColor ?? theme.colors.accent}
      selectedLabelColor={getContrastingColor(tintColor ?? theme.colors.accent, theme.colors.foreground, theme.colors.background)}
      appearance={appearance ?? (theme.dark ? "dark" : "light")}
      style={style}
    />
  );
}

// ---------------------------------------------------------------------------
// Drawn (web, and `size="lg"` on native)
// ---------------------------------------------------------------------------

/** `md` matches the Button `md` / vendored control height; `lg` is a touch target. */
const TRACK_HEIGHTS = { md: 32, lg: spacing.touchTarget };
/** Gap between the track edge and the selected pill. */
const PILL_INSET = 2;
/** Extra slack per sizer column so subpixel rounding on Android never clips the widest label. */
const SIZER_COLUMN_PADDING = spacing.sm + PILL_INSET;
/** Pill radius in the `"surface"` treatment, one step inside the 10 pt track. */
const SURFACE_PILL_RADIUS = 7;
const SEGMENT_LABEL_SIZE = { fontSize: 14, lineHeight: 18 };
/**
 * Segments share a fixed width, so their labels stop growing at the largest
 * standard text size (the native iOS control does not scale at all). Past it,
 * four labels on a phone were cut to a letter each.
 */
const SEGMENT_LABEL_MAX_SCALE = 1.35;
/** How far a label too wide for its segment shrinks before it is cut to an ellipsis. Native only. */
const SEGMENT_LABEL_MIN_SCALE = 0.75;

interface DrawnSegmentedControlProps {
  values: string[];
  /** Selected segment, or -1 for none. */
  selectedIndex: number;
  height: number;
  disabled: boolean;
  tintColor?: string;
  onSelect: (value: string) => void;
  style?: StyleProp<ViewStyle>;
}

function DrawnSegmentedControl({
  values,
  selectedIndex,
  height,
  disabled,
  tintColor,
  onSelect,
  style,
}: DrawnSegmentedControlProps) {
  const { theme, getContrastingColor } = useTheme();
  const reduceMotion = useReducedMotion();
  const selection = useTreatment("segmentedSelection");
  const [trackWidth, setTrackWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width);

  const count = Math.max(1, values.length);
  const segmentWidth = Math.max(0, trackWidth - PILL_INSET * 2) / count;
  // "surface" raises a pill carrying `text` (`background` in light,
  // `borderStrong` in dark); an explicit `tintColor` or the "accent" treatment
  // fills it instead.
  const raised = selection === "surface" && tintColor === undefined;
  const pillColor = raised ? raisedSelectionFill(theme) : tintColor ?? theme.colors.accent;
  const pillRadius = raised ? SURFACE_PILL_RADIUS : spacing.radiusSm;
  // White on the light teal is 2.4:1, and a custom tint may not pair with
  // `accentForeground` either, so pick the readable label.
  const selectedLabelColor = raised
    ? theme.colors.text
    : getContrastingColor(pillColor, theme.colors.foreground, theme.colors.background);

  return (
    <View
      testID="segmented-control"
      accessibilityState={{ disabled }}
      onLayout={onLayout}
      style={[
        {
          // `minHeight`: the height sizer below grows the track when the
          // system text size scales the labels; at the default size it is
          // exactly `height`.
          minHeight: height,
          borderRadius: spacing.radiusMd,
          backgroundColor: theme.colors.muted,
          opacity: disabled ? interaction.disabledOpacity : 1,
          overflow: "hidden",
          alignSelf: "stretch",
        },
        style,
      ]}
    >
      {/* The pill and segments are absolute, so without this the track has no width
          of its own and collapses to zero beside a sibling in a row. One hidden
          column per segment, each as wide as the widest label, gives it one; a
          full-width parent still decides. */}
      <View
        testID="segmented-control-sizer"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={{
          pointerEvents: "none",
          flexDirection: "row",
          height: 0,
          overflow: "hidden",
          opacity: 0,
          paddingHorizontal: PILL_INSET,
        }}
      >
        {values.map((_, column) => (
          <View key={column} style={{ paddingHorizontal: SIZER_COLUMN_PADDING }}>
            {values.map((label, index) => (
              <StyledText key={index} selectable={false} numberOfLines={1} maxFontSizeMultiplier={SEGMENT_LABEL_MAX_SCALE} fontWeight="medium" style={SEGMENT_LABEL_SIZE}>
                {label}
              </StyledText>
            ))}
          </View>
        ))}
      </View>
      {/* The track's height: one invisible label line padded to `height`, in
          flow, so a label scaled by the system text size grows the track (and
          the absolute pill and segments with it) instead of being cut off. */}
      <View
        testID="segmented-control-height-sizer"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={{
          pointerEvents: "none",
          opacity: 0,
          paddingVertical: Math.max(0, (height - SEGMENT_LABEL_SIZE.lineHeight) / 2),
        }}
      >
        <StyledText selectable={false} numberOfLines={1} maxFontSizeMultiplier={SEGMENT_LABEL_MAX_SCALE} fontWeight="medium" style={SEGMENT_LABEL_SIZE}>
          {values[0] ?? " "}
        </StyledText>
      </View>
      {segmentWidth > 0 && selectedIndex >= 0 && (
        <MotionView
          testID="segmented-control-pill"
          style={{
            pointerEvents: "none",
            position: "absolute",
            top: PILL_INSET,
            bottom: PILL_INSET,
            left: PILL_INSET,
            width: segmentWidth,
            borderRadius: pillRadius,
            backgroundColor: pillColor,
            ...(raised && { boxShadow: raisedSelectionShadow(theme) }),
            transform: [{ translateX: selectedIndex * segmentWidth }],
            transitionProperty: "transform",
            transitionDuration: reduceMotion ? "0ms" : `${durations.normal}ms`,
            transitionTimingFunction: easings.move,
          }}
        />
      )}
      {/* The row spans the full track height so each segment's tap target is the
          track height (`spacing.touchTarget` on `lg`, also on web, where `hitSlop` does nothing);
          only the pill and focus ring are inset. */}
      <View
        testID="segmented-control-segments"
        style={{ position: "absolute", top: 0, bottom: 0, left: PILL_INSET, right: PILL_INSET, flexDirection: "row" }}
      >
        {values.map((label, index) => (
          <DrawnSegment
            key={`${index}-${label}`}
            label={label}
            selected={index === selectedIndex}
            disabled={disabled}
            radius={pillRadius}
            color={index === selectedIndex ? selectedLabelColor : theme.colors.mutedForeground}
            onPress={() => onSelect(label)}
          />
        ))}
      </View>
    </View>
  );
}

interface DrawnSegmentProps {
  label: string;
  selected: boolean;
  disabled: boolean;
  radius: number;
  color: string;
  onPress: () => void;
}

function DrawnSegment({ label, selected, disabled, radius, color, onPress }: DrawnSegmentProps) {
  const { getFocusRingStyle } = useTheme();
  const focus = useFocusVisible();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      // react-native-web does not map `accessibilityState`; a segment states itself with aria-pressed.
      {...(Platform.OS === "web" ? { "aria-pressed": selected } : null)}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={({ pressed }) => [
        {
          flex: 1,
          paddingVertical: PILL_INSET,
          ...(Platform.OS === "web" && {
            cursor: (disabled ? "not-allowed" : "pointer") as any,
            userSelect: "none" as any,
            outlineStyle: "none" as any,
          }),
        },
        // The pressed cue (the drawn control has no press scale), on every
        // platform and under Reduce Motion alike.
        pressed && !disabled && { opacity: interaction.pressedOpacity },
      ]}
    >
      {/* Matches the pill's inset box, so the label and focus ring sit where they did. */}
      <View
        style={[
          {
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: spacing.sm,
            borderRadius: radius,
          },
          focus.focused && !disabled && getFocusRingStyle(),
        ]}
      >
        <StyledText
          selectable={false}
          numberOfLines={1}
          maxFontSizeMultiplier={SEGMENT_LABEL_MAX_SCALE}
          // A label wider than its segment (four segments on a phone at a
          // large text size) shrinks before it is cut to an ellipsis.
          adjustsFontSizeToFit
          minimumFontScale={SEGMENT_LABEL_MIN_SCALE}
          fontWeight="medium"
          style={[SEGMENT_LABEL_SIZE, { color }]}
        >
          {label}
        </StyledText>
      </View>
    </Pressable>
  );
}

export { SegmentedControl };
