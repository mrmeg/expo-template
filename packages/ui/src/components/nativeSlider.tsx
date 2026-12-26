/**
 * Native slider indirection — default variant (iOS, web, and the type surface
 * TypeScript resolves).
 *
 * Metro resolves `nativeSlider.android.tsx` on Android; iOS, web and Jest
 * resolve this file, which renders `@expo/ui`'s community slider unchanged.
 * Both variants must export the same names with the same types.
 *
 * The tick colors are Android only (Material draws a dot per step), so this
 * variant drops them.
 */
import { Slider as CommunitySlider } from "@expo/ui/community/slider";
import type { StyleProp, ViewStyle } from "react-native";

export interface NativeSliderProps {
  value: number;
  minimumValue: number;
  maximumValue: number;
  step: number;
  disabled: boolean;
  accessibilityLabel?: string;
  /** iOS only. */
  accessibilityHint?: string;
  onValueChange: (value: number) => void;
  /** Filled track. */
  minimumTrackTintColor: string;
  /** Unfilled track (Android and web; iOS draws the system track). */
  maximumTrackTintColor: string;
  /** Thumb (Android and web; iOS draws the system thumb). */
  thumbTintColor: string;
  /** Step dots on the filled track; Android only. */
  activeTickColor: string;
  /** Step dots on the unfilled track; Android only. */
  inactiveTickColor: string;
  style?: StyleProp<ViewStyle>;
}

export function NativeSlider({
  activeTickColor: _activeTickColor,
  inactiveTickColor: _inactiveTickColor,
  ...props
}: NativeSliderProps) {
  return <CommunitySlider {...props} />;
}
