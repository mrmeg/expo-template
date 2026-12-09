/**
 * Native segmented control indirection — default variant (iOS, web, and the
 * type surface TypeScript resolves).
 *
 * Metro resolves `nativeSegmentedControl.android.tsx` on Android; iOS, web and
 * Jest resolve this file. iOS renders `@expo/ui`'s community control (a SwiftUI
 * segmented `Picker` backed by `UISegmentedControl`); web never mounts it,
 * because `SegmentedControl.tsx` draws its own control there. Both variants
 * must export the same names with the same types.
 *
 * `tintColor` and `selectedLabelColor` are deliberately omitted on iOS:
 * `@expo/ui`'s `selectedSegmentTintColor` modifier tints the selected pill
 * without exposing `titleTextAttributes`, so UIKit paints its fixed system
 * label color (`#000` in light, `#FFF` in dark) over any custom fill — causing
 * unreadable contrast on light dark-mode accents (e.g. `#FFF` on `#2dd4bf` is
 * 1.86:1) and dark light-mode accents. Leaving `tintColor` unset lets UIKit
 * draw its paired system pill and system label in both appearances.
 */
import { SegmentedControl as CommunitySegmentedControl } from "@expo/ui/community/segmented-control";
import type { StyleProp, ViewStyle } from "react-native";

export interface NativeSegmentedControlProps {
  values: string[];
  selectedIndex: number;
  enabled: boolean;
  onValueChange: (value: string) => void;
  /** Selected segment fill (Android; omitted on iOS so UIKit pairs pill and label). */
  tintColor: string;
  /** Selected segment label (and Material check) color; Android only. */
  selectedLabelColor: string;
  appearance: "light" | "dark";
  style?: StyleProp<ViewStyle>;
}

// `tintColor` and `selectedLabelColor` are omitted on iOS: `@expo/ui` can tint
// the pill without styling the label, so iOS stays on the paired system style.
export function NativeSegmentedControl({ values, selectedIndex, enabled, onValueChange, appearance, style }: NativeSegmentedControlProps) {
  return (
    <CommunitySegmentedControl
      values={values}
      selectedIndex={selectedIndex}
      enabled={enabled}
      onValueChange={onValueChange}
      appearance={appearance}
      style={style}
    />
  );
}
