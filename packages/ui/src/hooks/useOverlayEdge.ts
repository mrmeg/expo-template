import { useCallback } from "react";
import type { ViewStyle } from "react-native";
import type { ResolvedContrast } from "../constants/colors";
import { useTheme } from "./useTheme";

/** The shadow presets a floating surface (popover, menu, dialog, toast, drawer) draws. */
export type OverlayShadow = "soft" | "elevated";

/**
 * Whether a floating surface keeps its hairline border: in dark, where a drop
 * shadow does not read on the near-black base, and under more contrast. In
 * standard light the shadow is the edge and the border goes. One edge per
 * surface: a hairline under a wide soft shadow draws the edge twice.
 */
export function overlayKeepsBorder(dark: boolean | undefined, contrast: ResolvedContrast | undefined): boolean {
  return !!dark || contrast === "more";
}

/**
 * The edge of a floating surface (popover, menu, select list, dialog, alert,
 * tooltip, toast, drawer): returns `edge(shadow, borderColor?)`, a style with
 * `borderColor` and the `shadow` preset from `getShadowStyle`.
 *
 * - Light: the shadow is the edge; the border is transparent.
 * - Dark: the border is the edge (`border`, or the `borderColor` you pass);
 *   the dark preset's black layers and inset top highlight stay as they are.
 * - More contrast, either scheme: the border and the shadow.
 *
 * Keep the surface's own `borderWidth`: the border stays in layout in every
 * case and only its color changes, so the surface never shifts by a pixel.
 * Spread it after the surface's colors and before a caller's `style`, so a
 * caller's `borderColor` still wins. It does not read the `elevation`
 * treatment (that only switches `subtle`), and a look's colors reach it
 * through `theme.colors.border`.
 *
 * ```tsx
 * const edge = useOverlayEdge();
 * <View style={[{ backgroundColor: theme.colors.popover, borderWidth: 1 }, edge("soft"), style]} />
 * ```
 */
export function useOverlayEdge(): (shadow: OverlayShadow, borderColor?: string) => ViewStyle {
  const { theme, contrast, getShadowStyle } = useTheme();
  const dark = theme.dark;
  const border = theme.colors.border;
  return useCallback(
    (shadow: OverlayShadow, borderColor: string = border): ViewStyle => ({
      borderColor: overlayKeepsBorder(dark, contrast) ? borderColor : "transparent",
      ...getShadowStyle(shadow),
    }),
    [dark, border, contrast, getShadowStyle],
  );
}
