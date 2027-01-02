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
