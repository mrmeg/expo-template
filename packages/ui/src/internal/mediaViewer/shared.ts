import { Platform, StyleSheet, type ViewStyle } from "react-native";
import { palette } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { withAlpha } from "../../hooks/useTheme";
import { translateText } from "../../lib/i18n";
import type { MediaViewerItem } from "../../components/MediaViewer";

/** Zoom commands the active page offers the keyboard. */
export interface ZoomCommands {
  zoomIn(): void;
  zoomOut(): void;
  reset(): void;
}

export type ImageItem = Extract<MediaViewerItem, { type: "image" }>;
export type VideoItem = Extract<MediaViewerItem, { type: "video" }>;

/** The chrome's scrim: fixed, never a theme color, because it sits over any frame. */
const SCRIM = /*#__PURE__*/ withAlpha(palette.black, 0.45);
const MUTED_TEXT = /*#__PURE__*/ withAlpha(palette.white, 0.72);

/**
 * Registered at module scope so web server rendering serializes them (see
 * `docs/server-guide.md`). None depend on the theme: the viewer is black.
 */
export const styles = /*#__PURE__*/ StyleSheet.create({
  // `userSelect: "none"`: on web a mouse drag that starts a text selection ends the responder's gesture
  // (react-native-web terminates it on `selectionchange`), so a pan or a drag would stop after one move.
  root: { flex: 1, outlineStyle: "none", userSelect: "none" } as unknown as ViewStyle,
  fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  backdrop: { backgroundColor: palette.black },
  boxNone: { pointerEvents: "box-none" },
  passive: { pointerEvents: "none" },
  page: { overflow: "hidden", backgroundColor: "transparent" },
  topBar: {
    position: "absolute",
    top: 0,
    right: 0,
    left: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.smd,
    paddingBottom: spacing.xs,
    backgroundColor: SCRIM,
  },
  slot: { alignItems: "center", justifyContent: "center" },
  grow: { flex: 1, minWidth: 0 },
  onDark: { color: palette.white },
  counter: { color: palette.white, fontVariant: ["tabular-nums"], paddingHorizontal: spacing.xs },
  edge: { position: "absolute", top: 0, bottom: 0, justifyContent: "center" },
  poster: { backgroundColor: palette.black, alignItems: "center", justifyContent: "center" },
  playGlyph: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: SCRIM,
  },
  errorFrame: {
    backgroundColor: palette.black,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    padding: spacing.md,
  },
  errorText: { color: MUTED_TEXT, textAlign: "center" },
  // Transparent while loading, not the theme's muted surface: this is a black viewer in both themes.
  clearSurface: { backgroundColor: "transparent" },
});

/** Web only; `scroll-snap-align` is not in React Native's style types. */
export const webSnap = /*#__PURE__*/ StyleSheet.create({
  // On each page's slot: one snap point per page, even for the pages that are not mounted.
  slot: { scrollSnapAlign: "start", scrollSnapStop: "always" } as ViewStyle,
  zoomIn: { cursor: "zoom-in" } as unknown as ViewStyle,
  grab: { cursor: "grab" } as unknown as ViewStyle,
  grabbing: { cursor: "grabbing" } as unknown as ViewStyle,
  // Pinch and pan go to the page at rest of the browser's own handling, so the pager keeps its sideways swipe.
  touchRest: { touchAction: "pan-x" } as ViewStyle,
  touchZoomed: { touchAction: "none" } as ViewStyle,
});

export function copy(key: string, fallback: string, options?: object): string {
  return translateText(key, fallback, options) ?? fallback;
}

export const isWeb = () => Platform.OS === "web";

// ============================================================================
// Swipe to dismiss
// ============================================================================

export interface DismissDrag {
  /** The page follows the finger. */
  move(dy: number): void;
  /** Released: close past the threshold or at speed, else spring back. */
  release(dy: number, vy: number): void;
  /** The touch was taken away: spring back. */
  cancel(): void;
}

// ============================================================================
// Pages
// ============================================================================

export interface PageCommon {
  width: number;
  height: number;
  active: boolean;
  swipeToDismiss: boolean;
  dismiss: DismissDrag;
  reducedMotion: boolean;
  testID: string;
}

/** Accessibility for a page that is not the shown one: off screen, so out of the reading order. */
export function hiddenWhenInactive(active: boolean): Record<string, unknown> | null {
  if (active) return null;
  return {
    importantForAccessibility: "no-hide-descendants",
    accessibilityElementsHidden: true,
    ...(isWeb() && { "aria-hidden": true }),
  };
}
