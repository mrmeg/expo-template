import type { ViewStyle } from "react-native";
import { palette } from "../constants/colors";
import { useTheme, withAlpha } from "./useTheme";
import { useTreatment } from "./useTreatment";

/** The surfaces the `surface: "lit"` treatment lights. */
export type LitSurfaceKind = "card" | "panel";

/**
 * Where each surface's light falls and how strong it is at its brightest, per
 * scheme. A card is lit across its top from the upper left and reaches 0
 * before its bottom edge; a panel (a drawer or rail, which runs the full
 * height) gets a band across its top only, behind its header, so a selected
 * row lower down keeps its contrast with the panel.
 */
const LIT_SOURCES: Record<LitSurfaceKind, { at: string; size: string; light: number; dark: number }> = {
  card: { at: "22% 0%", size: "150% 95%", light: 0.05, dark: 0.08 },
  panel: { at: "18% 0%", size: "170% 26%", light: 0.06, dark: 0.11 },
};

/** The same Gaussian-like falloff as `AmbientGlow`, so the light tapers to 0 with no edge. */
const LIT_FALLOFF = [
  { stop: "0%", factor: 1 },
  { stop: "42%", factor: 0.46 },
  { stop: "74%", factor: 0.12 },
  { stop: "100%", factor: 0 },
] as const;

/** Dark only: the 1px white line along a card's top edge, the light catching it. */
const LIT_HIGHLIGHT = 0.06;

/**
 * The style that lights a surface under the `surface: "lit"` treatment: a soft
 * wash of `color` from the surface's top, drawn as a `backgroundImage` over its
 * own `backgroundColor`, and in dark a 1px inset highlight along a card's top
 * edge. Pure, so a surface the kit doesn't draw (an app's own tile) can match
 * the kit's exactly; `useLitSurface` is the hook form.
 */
export function litSurfaceStyle(kind: LitSurfaceKind, color: string, dark: boolean): ViewStyle {
  const source = LIT_SOURCES[kind];
  const peak = dark ? source.dark : source.light;
  const stops = LIT_FALLOFF.map(({ stop, factor }) => `${withAlpha(color, Number((peak * factor).toFixed(3)))} ${stop}`);
  const style: Record<string, string> = {
    backgroundImage: `radial-gradient(${source.size} at ${source.at}, ${stops.join(", ")})`,
  };
  if (dark && kind === "card") {
    style.boxShadow = `inset 0px 1px 0px ${withAlpha(palette.white, LIT_HIGHLIGHT)}`;
  }
  return style as ViewStyle;
}

/**
 * The lit style for a surface when the look sets `surface: "lit"`, else null.
 * Spread it after the surface's own background and before a caller's `style`.
 * The light is the theme's `accent`.
 *
 * ```tsx
 * const lit = useLitSurface("card");
 * <View style={[{ backgroundColor: theme.colors.card }, lit, style]} />
 * ```
 */
export function useLitSurface(kind: LitSurfaceKind): ViewStyle | null {
  const surface = useTreatment("surface");
  const { theme } = useTheme();
  if (surface !== "lit") return null;
  return litSurfaceStyle(kind, theme.colors.accent, !!theme.dark);
}
