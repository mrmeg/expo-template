import React from "react";
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "../hooks/useTheme";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { useThemeStore, type ThemePreference } from "../state/themeStore";
import { hapticSelection } from "../lib/haptics";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";
import { Icon, type IconName } from "./Icon";
import { StyledText } from "./StyledText";
import { useItemControlLabel } from "./Item";
import { raisedSelectionFill, raisedSelectionShadow } from "../lib/selectionFill";
import { verticalSlopFor } from "../lib/webHitTarget";
import { webSpacePress } from "../lib/webSpacePress";
import { isSizedByParent } from "../lib/parentAlignment";
import { translateText } from "../lib/i18n";

/**
 * ThemeSelector — a compact System / Light / Dark switch wired to the kit's
 * theme store.
 *
 * Icon-only by default (about 116pt wide), sized to sit in an `Item` row's
 * `ItemActions` so the whole appearance setting is one row instead of three.
 * Pass `showLabels` for a full-width control with text under a group title.
 *
 * Reads and writes `useThemeStore` unless `value` / `onValueChange` are
 * passed. The labels come from the app's translations (`theme.system`,
 * `theme.light`, `theme.dark`, see `configureExpoUiI18n`), in English without
 * them; `labels` overrides them for one instance. They are the visible text
 * (with `showLabels`) and each segment's accessibility label.
 *
 * Drawn in RN on every platform (no native segmented control), so the icons
 * render on iOS and Android too and the server render matches the client: the
 * store boots `system` on both sides until the persisted preference loads.
 *
 * @example
 * ```tsx
 * <Item>
 *   <ItemContent>
 *     <ItemTitle>Theme</ItemTitle>
 *   </ItemContent>
 *   <ItemActions>
 *     <ThemeSelector />
 *   </ItemActions>
 * </Item>
 * ```
 */

export type ThemeSelectorLabels = Record<ThemePreference, string>;

export interface ThemeSelectorProps {
  /** Controlled preference. Defaults to the theme store's `userTheme`. */
  value?: ThemePreference;
  /** Called with the chosen preference. Defaults to the theme store's `setTheme`. */
  onValueChange?: (value: ThemePreference) => void;
  /** Segment labels, for screen readers and `showLabels`. @default English */
  labels?: Partial<ThemeSelectorLabels>;
  /** Show the label beside each icon and stretch to the parent's width. @default false */
  showLabels?: boolean;
  /** Disable interaction. @default false */
  disabled?: boolean;
  /** Names the group for screen readers. Inside an `Item`, defaults to the row title. */
  accessibilityLabel?: string;
  /** Style override for the track. */
  style?: StyleProp<ViewStyle>;
  /** Test id for the track; segments get `${testID}-${value}`. @default "theme-selector" */
  testID?: string;
}

const DEFAULT_LABELS: ThemeSelectorLabels = { system: "System", light: "Light", dark: "Dark" };

const OPTIONS: { value: ThemePreference; icon: IconName }[] = [
  // A phone reads as "device" on native; web visitors are mostly on a desktop.
  { value: "system", icon: Platform.OS === "web" ? "monitor" : "smartphone" },
  { value: "light", icon: "sun" },
  { value: "dark", icon: "moon" },
];

const TRACK_HEIGHT = 32;
const TRACK_INSET = 2;
const ICON_SEGMENT_WIDTH = 36;
/** A segment's drawn height inside the track. */
const SEGMENT_HEIGHT = TRACK_HEIGHT - TRACK_INSET * 2;
/** Vertical slop from the 28pt segment to `spacing.touchTarget` (44 pt iOS, 48 dp Android). */
const SEGMENT_SLOP = verticalSlopFor(SEGMENT_HEIGHT);
/**
 * Compact segments are 36 wide and flush, so they take no slop between them
 * (neighbours must not share a target); the two end segments reach past the
 * track's outer edges to the full target width.
 */
const END_SLOP = Math.max(0, spacing.touchTarget - ICON_SEGMENT_WIDTH);

function ThemeSelector({
  value,
  onValueChange,
  labels,
  showLabels = false,
  disabled = false,
  accessibilityLabel,
  style,
  testID = "theme-selector",
}: ThemeSelectorProps) {
  const rowLabel = useItemControlLabel({ accessibilityLabel });
  const { theme } = useTheme();
  const userTheme = useThemeStore((state) => state.userTheme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const selected = value ?? userTheme;
  const text: ThemeSelectorLabels = {
    system: labels?.system ?? translateText("theme.system", DEFAULT_LABELS.system) ?? DEFAULT_LABELS.system,
    light: labels?.light ?? translateText("theme.light", DEFAULT_LABELS.light) ?? DEFAULT_LABELS.light,
    dark: labels?.dark ?? translateText("theme.dark", DEFAULT_LABELS.dark) ?? DEFAULT_LABELS.dark,
  };

  const select = (next: ThemePreference) => {
    if (next === selected) return;
    hapticSelection();
    (onValueChange ?? setTheme)(next);
  };

  // Web: one Tab stop, and the arrow keys choose, as in `RadioGroup`.
  const handleKeyDown = (event: any, index: number) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    // A disabled segment can still hold focus, when a save disabled it.
    if (disabled || step === 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const next = (index + step + OPTIONS.length) % OPTIONS.length;
    select(OPTIONS[next].value);
    event.currentTarget.parentElement?.children[next]?.focus();
  };

  // Placement in the parent. Like `Button`, the compact track is content-sized
  // and follows the parent's `alignItems` (`center` or `flex-end`) through a
  // layout-only wrapper View, while keeping `alignSelf: "flex-start"` inside so
  // it never stretches across a default column. With `showLabels`, an explicit
  // `style.alignSelf`, or a style measured against the parent (`isSizedByParent`),
  // the wrapper uses `display: "contents"` so the track is laid out directly in
  // the parent.
  const flattenedStyle = style ? StyleSheet.flatten(style) : undefined;
  const alignWrapperStyle: ViewStyle | undefined =
    showLabels || flattenedStyle?.alignSelf || isSizedByParent(flattenedStyle)
      ? { display: "contents" }
      : undefined;

  return (
    <View style={alignWrapperStyle}>
      <View
        testID={testID}
        accessibilityRole="radiogroup"
        accessibilityLabel={accessibilityLabel}
        {...rowLabel}
        accessibilityState={{ disabled }}
        style={[
          styles.track,
          { backgroundColor: theme.colors.muted, opacity: disabled ? interaction.disabledOpacity : 1 },
          showLabels ? styles.trackStretch : styles.trackCompact,
          style,
        ]}
      >
        {OPTIONS.map((option, index) => (
          <Segment
            key={option.value}
            edge={showLabels ? null : index === 0 ? "start" : index === OPTIONS.length - 1 ? "end" : null}
            testID={`${testID}-${option.value}`}
            icon={option.icon}
            label={text[option.value]}
            showLabel={showLabels}
            selected={option.value === selected}
            disabled={disabled}
            onPress={() => select(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          />
        ))}
      </View>
    </View>
  );
}

interface SegmentProps {
  /** A compact end segment, which reaches past the track edge on that side. */
  edge: "start" | "end" | null;
  testID: string;
  icon: IconName;
  label: string;
  showLabel: boolean;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
  /** Web only. */
  onKeyDown: (event: any) => void;
}

function Segment({ edge, testID, icon, label, showLabel, selected, disabled, onPress, onKeyDown }: SegmentProps) {
  const { theme, getFocusRingStyle } = useTheme();
  const focus = useFocusVisible();
  const color = selected ? theme.colors.text : theme.colors.mutedForeground;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      // react-native-web 0.21 ignores `accessibilityState`, so on web the
      // checked state reaches the DOM only as `aria-checked`. Native reads
      // `accessibilityState` above and is left as it was.
      {...(Platform.OS === "web"
        ? { "aria-checked": selected, tabIndex: selected && !disabled ? 0 : -1, ...webSpacePress(onKeyDown) }
        : null)}
      disabled={disabled}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      // A segment draws 28pt tall inside the 32pt track; slop reaches the
      // touch target vertically, and sideways only past the track's ends.
      hitSlop={{
        top: SEGMENT_SLOP,
        bottom: SEGMENT_SLOP,
        left: edge === "start" ? END_SLOP : 0,
        right: edge === "end" ? END_SLOP : 0,
      }}
      style={({ pressed }) => [
        styles.segment,
        showLabel ? styles.segmentStretch : styles.segmentCompact,
        // The selected segment is the kit's raised pill (`SegmentedControl`'s
        // "surface" treatment): a lifted fill with its shadow, not a hairline
        // box on a grey track.
        selected && { backgroundColor: raisedSelectionFill(theme), boxShadow: raisedSelectionShadow(theme) },
        pressed && !selected && { opacity: interaction.pressedOpacity },
        Platform.OS === "web" && {
          cursor: (disabled ? "not-allowed" : "pointer") as any,
          outlineStyle: "none" as any,
        },
        focus.focused && !disabled && getFocusRingStyle(),
      ]}
    >
      <Icon name={icon} size={16} color={color} decorative />
      {showLabel && (
        // The kit's `base` step (14), so the label scales with the system text
        // size like the rest of the kit's text. In a fixed-width segment it
        // shrinks before it is cut (native), as `SegmentedControl`'s does.
        <StyledText
          selectable={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          size="base"
          fontWeight="medium"
          style={{ color }}
        >
          {label}
        </StyledText>
      )}
    </Pressable>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  track: {
    flexDirection: "row",
    // `minHeight`: a label scaled up by the system text size grows the track
    // instead of clipping; at the default size it is exactly 32.
    minHeight: TRACK_HEIGHT,
    padding: TRACK_INSET,
    borderRadius: spacing.radiusMd,
  },
  trackCompact: {
    alignSelf: "flex-start",
  },
  trackStretch: {
    alignSelf: "stretch",
  },
  segment: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    borderRadius: spacing.radiusSm,
  },
  segmentCompact: {
    width: ICON_SEGMENT_WIDTH,
  },
  segmentStretch: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
});

export { ThemeSelector };
