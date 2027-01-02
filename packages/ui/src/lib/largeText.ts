import { Platform, useWindowDimensions } from "react-native";

/**
 * 1.35 is iOS's largest standard text size; every accessibility size (and
 * Android's 1.5 and up) is past it.
 */
const LARGE_TEXT_SCALE = 1.35;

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
 * How far the kit's own titles at 18 pt grow. At the largest size that is 43 pt,
 * as large as the 14 pt text under them gets, where 56 pt broke words in the
 * middle on a phone. An app's `maxFontSizeMultiplier` wins. Internal.
 */
export const TITLE_MAX_SCALE = 2.4;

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
