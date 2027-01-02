import { Platform, useWindowDimensions } from "react-native";

/**
 * Between iOS's largest standard text size, which reports 1.353, and the first
 * size past the standard ones: iOS's 1.786, Android's 1.5.
 */
const LARGE_TEXT_SCALE = 1.4;

/**
 * Whether the system text size is so large that what stands beside a text should
 * go under it. Never on the web, which reports no font scale. Internal (the
 * exports map blocks it).
 */
export function useLargeText(): boolean {
  const { fontScale } = useWindowDimensions();
  return Platform.OS !== "web" && fontScale > LARGE_TEXT_SCALE;
}

/**
 * How far the kit's own titles at 18 pt grow. At Android's and nearly all of
 * iOS's sizes that is about as large as the 14 pt text under them gets, where
 * 56 pt broke words in the middle on a phone. Internal.
 */
export const TITLE_MAX_SCALE = 2.4;

/**
 * How far text grows with the system text size (native; the web has no font
 * scale here). Body and small text follow it all the way. Larger text stops at
 * this many points, which is where the platforms' own titles stop: at the
 * largest accessibility size iOS draws Large Title at 60 pt and Body at 53, so
 * a title grows 1.8x where body text grows 3.1x. Without it a 34 pt heading
 * reaches 105 pt and breaks mid-word on a phone. Internal.
 */
export const MAX_SCALED_FONT_SIZE = 58;

/** Enough to see beside large text; every glyph still fits the button drawn around it. */
const MAX_ICON_SCALE = 1.5;

/**
 * What to multiply a control's glyph or box by: 1 up to the largest standard
 * text size, so nothing moves there, then with the text up to half as large
 * again. Internal.
 */
export function useIconScale(): number {
  const { fontScale } = useWindowDimensions();
  return useLargeText() ? Math.min(fontScale, MAX_ICON_SCALE) : 1;
}
