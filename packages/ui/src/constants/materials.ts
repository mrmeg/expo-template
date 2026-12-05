/**
 * Glass materials: the translucent surfaces `Glass` draws for chrome that
 * floats over moving content (a header button, a chip on a photo, a buy bar,
 * a floating tab bar). Content itself stays flat on the ground.
 *
 * A material is two fills, not one, because blur is not available everywhere:
 *
 * - `fill` is the tint's alpha over a blurred backdrop (web `backdrop-filter`,
 *   iOS `UIVisualEffectView`, Android 12+ `BlurView` with a target).
 * - `solid` is the alpha when nothing behind is blurred: Android before 12, a
 *   `Glass` inside the content it would blur on Android, Reduce Transparency on
 *   iOS and web, or `blur={false}`. The edge, the top highlight and the shadow
 *   still draw, so the surface reads as glass without the blur. The alpha is
 *   high enough that text scrolling behind cannot ghost through the text on
 *   it.
 *
 * The tint is the theme's `background` at that alpha, so a material follows
 * the look and the scheme. `blur` is the radius in px on web and Android (iOS
 * maps it to the effect view's intensity), and `saturate` is web's
 * `saturate()`, which lifts the colors coming through the way iOS's materials
 * do.
 *
 * Values from the Daylight boards (Terlo redesign canvas): 22px blur,
 * saturate 170-180%, white 0.62 over light and a near-black 0.52 over dark.
 */
export type GlassMaterial = "thin" | "regular" | "thick";

export type GlassMaterialSpec = {
  /** Tint alpha over a blurred backdrop. */
  fill: number;
  /** Tint alpha when nothing behind is blurred. */
  solid: number;
  /** Blur radius in px (web, Android); iOS maps it to intensity. */
  blur: number;
  /** Web `saturate()` percentage. */
  saturate: number;
};

/** The edge every glass surface draws, per scheme. */
export type GlassEdgeSpec = {
  /** The 1px border. */
  border: string;
  /** The inset 1px light along the top edge. */
  highlight: string;
  /** The drop shadow under the surface (CSS `box-shadow` syntax, no inset). */
  shadow: string;
};

export const glassMaterials: Record<"light" | "dark", Record<GlassMaterial, GlassMaterialSpec>> = {
  light: {
    thin: { fill: 0.5, solid: 0.93, blur: 18, saturate: 180 },
    regular: { fill: 0.62, solid: 0.96, blur: 22, saturate: 180 },
    thick: { fill: 0.78, solid: 0.98, blur: 30, saturate: 160 },
  },
  dark: {
    thin: { fill: 0.42, solid: 0.9, blur: 18, saturate: 170 },
    regular: { fill: 0.52, solid: 0.94, blur: 22, saturate: 170 },
    thick: { fill: 0.7, solid: 0.97, blur: 30, saturate: 150 },
  },
};

export const glassEdges: Record<"light" | "dark", GlassEdgeSpec> = {
  light: {
    border: "rgba(255, 255, 255, 0.92)",
    highlight: "rgba(255, 255, 255, 0.95)",
    shadow: "0px 0px 0px 1px rgba(22, 19, 29, 0.06), 0px 8px 24px rgba(40, 28, 80, 0.12)",
  },
  dark: {
    border: "rgba(255, 255, 255, 0.14)",
    highlight: "rgba(255, 255, 255, 0.16)",
    shadow: "0px 8px 24px rgba(0, 0, 0, 0.35)",
  },
};
