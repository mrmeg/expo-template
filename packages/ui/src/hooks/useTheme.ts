import { use, useCallback, useEffect, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  Colors,
  colors,
  palette,
  rawMoreContrastColors,
  rawThemeColors,
  resolveRawColor,
  type ThemeColors,
} from "../constants/colors";
import { ImageStyle, TextStyle, ViewStyle, Platform, StyleSheet } from "react-native";
import { moreContrastColors } from "../constants/contrastThemes";
import {
  defaultTreatments,
  resolveContrastPreference,
  resolveThemePreference,
  useThemeStore,
  type ContrastPreference,
  type ResolvedContrast,
  type ThemeStore,
} from "../state/themeStore";
import { useThemeColorScope } from "../state/themeColorScope";
import { LookScopeContext } from "../lib/scopeContexts";
import { contrastRatio, luminance, MIN_GRAPHIC_CONTRAST, mix, parseRgb, type Rgb } from "../lib/colorContrast";
import { useInitialScheme } from "../state/initialScheme";
import { spacing as spacingConstants } from "../constants/spacing";

type ShadowType =
  | "base"
  | "soft"
  | "sharp"
  | "subtle"
  | "elevated"
  | "glow"
  | "glass"
  | "card"
  | "cardHover"
  | "cardSubtle";

// Module-level cache for contrast calculations to avoid memory leak
// and share across components
const contrastCache = new Map<string, string>();
const MAX_CACHE_SIZE = 500;

function getCachedOrCompute(key: string, compute: () => string): string {
  const cached = contrastCache.get(key);
  if (cached !== undefined) return cached;
  // Prevent unbounded growth
  if (contrastCache.size >= MAX_CACHE_SIZE) {
    const firstKey = contrastCache.keys().next().value;
    if (firstKey) contrastCache.delete(firstKey);
  }
  const result = compute();
  contrastCache.set(key, result);
  return result;
}

/**
 * How strong the soft focus halo draws `ring`: 50%, or the least step above it
 * (5% each) at which the halo reaches 3:1 on `background`. A `ring` under 3:1
 * when solid gets the solid color, the most it can give. Takes literal colors.
 */
function softHaloAlpha(ring: string, background: string): number {
  return Number(getCachedOrCompute(`halo-${ring}-${background}`, () => {
    const ringRgb = parseRgb(ring);
    const backgroundRgb = parseRgb(background);
    if (!ringRgb || !backgroundRgb) return "0.5";
    let percent = 50;
    while (
      percent < 100 &&
      contrastRatio(mix(backgroundRgb, ringRgb, percent / 100), backgroundRgb) < MIN_GRAPHIC_CONTRAST
    ) {
      percent += 5;
    }
    return String(percent / 100);
  }));
}

/**
 * Web: keeps `<html data-theme>`, `<html data-contrast>` and `color-scheme` —
 * what the CSS variables from `getThemeCssVariables()` key on — on the store's
 * resolved scheme and contrast.
 *
 * One store subscription for the whole app, started by the first `useTheme`
 * consumer to mount (the same moment the old per-consumer effect first
 * wrote), writing only when the resolved scheme changes. It used to be an
 * effect in every consumer, which re-ran in each of them on every scheme
 * switch.
 */
let documentThemeSyncStarted = false;
let documentScheme: "light" | "dark" | null = null;
let documentContrast: ResolvedContrast | null = null;

function writeDocumentScheme(
  state: Pick<ThemeStore, "userTheme" | "systemTheme" | "userContrast" | "systemContrast">
): void {
  const scheme = resolveThemePreference(state.userTheme, state.systemTheme);
  if (scheme !== documentScheme) {
    documentScheme = scheme;
    document.documentElement.dataset.theme = scheme;
    document.documentElement.style.colorScheme = scheme;
  }
  const contrast = resolveContrastPreference(state.userContrast, state.systemContrast);
  if (contrast !== documentContrast) {
    documentContrast = contrast;
    document.documentElement.dataset.contrast = contrast;
  }
}

function startDocumentThemeSync(): void {
  if (documentThemeSyncStarted || Platform.OS !== "web" || typeof document === "undefined") {
    return;
  }
  documentThemeSyncStarted = true;
  writeDocumentScheme(useThemeStore.getState());
  useThemeStore.subscribe(writeDocumentScheme);
}

/** The package's own color tokens; any other key in an override is an app's extension token. */
const BUILT_IN_COLOR_TOKENS = new Set(Object.keys(rawThemeColors.light));

/** The app's extension tokens (`ThemeColorExtensions`) from a `setColors` override, which a `LookScope` keeps. */
function extensionTokens(override: Partial<ThemeColors> | undefined): Partial<ThemeColors> | undefined {
  if (!override) return undefined;
  const entries = Object.entries(override).filter(([token]) => !BUILT_IN_COLOR_TOKENS.has(token));
  return entries.length > 0 ? (Object.fromEntries(entries) as Partial<ThemeColors>) : undefined;
}

/** One shadow layer: offsets and blur in px, `opacity` folded into the color's alpha. */
interface ShadowLayer {
  x: number;
  y: number;
  blur: number;
  opacity: number;
}

interface ShadowConfig {
  light: ShadowLayer[];
  dark: ShadowLayer[];
  /**
   * Alpha of the white 1px inset top highlight drawn in dark mode, on the
   * raised presets only. Omitted: no highlight.
   */
  highlight?: number;
}

/**
 * Shadow presets, per scheme.
 *
 * Light: the shadow does the work, at about twice the alpha the original
 * presets used (0.04 became 0.08). Dark: the original presets tripled a 0.04
 * alpha, which is invisible on the near-black base; these are black at real
 * alpha, with the edge highlight in front. `subtle`, `soft` and `elevated`
 * were tuned in the Surface Lab (`client/showcase/SurfaceLabScreen.tsx`); the
 * other raised presets sit between them. `sharp` keeps its original light
 * alpha and its original tripled dark alpha; `glow` is one vivid layer in both.
 */
const SHADOW_CONFIGS: Record<ShadowType, ShadowConfig> = {
  subtle: {
    light: [
      { x: 0, y: 1, blur: 3, opacity: 0.08 },
      { x: 0, y: 2, blur: 8, opacity: 0.06 },
    ],
    dark: [
      { x: 0, y: 1, blur: 2, opacity: 0.4 },
      { x: 0, y: 8, blur: 24, opacity: 0.35 },
    ],
    highlight: 0.05,
  },
  base: {
    light: [
      { x: 0, y: 2, blur: 6, opacity: 0.1 },
      { x: 0, y: 4, blur: 12, opacity: 0.06 },
    ],
    dark: [
      { x: 0, y: 2, blur: 3, opacity: 0.4 },
      { x: 0, y: 10, blur: 28, opacity: 0.38 },
    ],
  },
  soft: {
    light: [
      { x: 0, y: 4, blur: 10, opacity: 0.1 },
      { x: 0, y: 8, blur: 20, opacity: 0.06 },
    ],
    dark: [
      { x: 0, y: 2, blur: 4, opacity: 0.45 },
      { x: 0, y: 14, blur: 36, opacity: 0.45 },
    ],
    highlight: 0.06,
  },
  card: {
    light: [
      { x: 0, y: 4, blur: 12, opacity: 0.1 },
      { x: 0, y: 8, blur: 24, opacity: 0.06 },
    ],
    dark: [
      { x: 0, y: 2, blur: 4, opacity: 0.42 },
      { x: 0, y: 10, blur: 30, opacity: 0.4 },
    ],
    highlight: 0.05,
  },
  cardSubtle: {
    light: [
      { x: 0, y: 1, blur: 3, opacity: 0.1 },
      { x: 0, y: 3, blur: 9, opacity: 0.06 },
    ],
    dark: [
      { x: 0, y: 1, blur: 2, opacity: 0.4 },
      { x: 0, y: 4, blur: 12, opacity: 0.3 },
    ],
    highlight: 0.05,
  },
  cardHover: {
    light: [
      { x: 0, y: 8, blur: 24, opacity: 0.12 },
      { x: 0, y: 16, blur: 48, opacity: 0.08 },
    ],
    dark: [
      { x: 0, y: 3, blur: 6, opacity: 0.48 },
      { x: 0, y: 18, blur: 48, opacity: 0.5 },
    ],
    highlight: 0.06,
  },
  elevated: {
    light: [
      { x: 0, y: 16, blur: 48, opacity: 0.16 },
      { x: 0, y: 32, blur: 96, opacity: 0.1 },
    ],
    dark: [
      { x: 0, y: 4, blur: 8, opacity: 0.5 },
      { x: 0, y: 24, blur: 56, opacity: 0.55 },
    ],
    highlight: 0.06,
  },
  glass: {
    light: [
      { x: 0, y: 4, blur: 30, opacity: 0.1 },
      { x: 0, y: 8, blur: 60, opacity: 0.06 },
    ],
    dark: [
      { x: 0, y: 4, blur: 30, opacity: 0.4 },
      { x: 0, y: 8, blur: 60, opacity: 0.3 },
    ],
    highlight: 0.05,
  },
  // Single layer — intentional crispness, not a soft dual-layer shadow.
  sharp: {
    light: [{ x: 0, y: 1, blur: 1, opacity: 0.15 }],
    dark: [{ x: 0, y: 1, blur: 1, opacity: 0.45 }],
  },
  // Single layer, a vivid primary-tinted glow. Kept for API compatibility; not
  // for CTAs or primary buttons, and not in the recommended preset list.
  glow: {
    light: [{ x: 0, y: 4, blur: 20, opacity: 0.4 }],
    dark: [{ x: 0, y: 4, blur: 20, opacity: 0.4 }],
  },
};

/** Goes with the focus ring's `boxShadow`; see `getFocusRingStyle`. */
const OUTLINE_REPLACED = { outlineStyle: "solid", outlineWidth: 2, outlineColor: "transparent" } as const;

/**
 * `subtle` under the `elevation: "hairline"` treatment (the default): one
 * faint 1px layer in light, nothing in dark. The 1px `border` carries the edge
 * (the default Card draws it), so there is no ambient layer and no inset top
 * highlight. `elevation: "layered"` uses `SHADOW_CONFIGS.subtle`.
 */
const SUBTLE_HAIRLINE: ShadowConfig = {
  light: [{ x: 0, y: 1, blur: 2, opacity: 0.05 }],
  dark: [],
};

interface ExtendedColorScheme {
  theme: Colors["light" | "dark"];
  scheme: "light" | "dark";
  /** The resolved contrast level: the preference, or the OS's when it is `"system"`. */
  contrast: ResolvedContrast;
  // Shadow helper function
  getShadowStyle: (type: ShadowType) => ViewStyle;
  getFocusRingStyle: (offset?: number) => ViewStyle;
  // Color utility methods
  getContrastingColor: (backgroundColor: string, color1?: string, color2?: string) => string;
  getTextColorForBackground: (backgroundColor: string) => "light" | "dark";
  withAlpha: (color: string, alpha: number) => string;
  getContrastRatio: (color1: string, color2: string) => number;
}

/**
 * useTheme
 *
 * Provides access to app colors, theme styles, and utilities for color contrast.
 * Includes helpers to determine readable text color for any background.
 *
 * Returns:
 * - theme: active theme colors (light or dark)
 * - scheme: "light" | "dark"
 * - contrast: "standard" | "more" (resolved; `currentContrast` is the
 *   preference, `setContrast` changes it)
 * - getShadowStyle(type): returns cross-platform shadow style object (`subtle`
 *   follows the `elevation` treatment). A floating surface takes its edge
 *   (shadow or border) from `useOverlayEdge` instead.
 * - getFocusRingStyle(offset): returns web focus ring style object (follows the
 *   `focusRing` treatment; `offset` applies to "offset" only)
 * - getContrastingColor(bg, color1?, color2?): pick best contrast of two options
 * - getTextColorForBackground(bg): returns "light" or "dark"
 * - withAlpha(color, alpha): adds transparency
 * - getContrastRatio(color1, color2): returns numeric WCAG contrast ratio
 *
 * Examples:
 * - getTextColorForBackground("#000") → "light"
 * - getContrastingColor("#f4f4f4", "#222", "#fff") → "#222"
 * - withAlpha("#336699", 0.6) → "rgba(51,102,153,0.6)"
 * - getShadowStyle('base') → { boxShadow: "0px 2px 6px rgba(0, 0, 0, 0.1), 0px 4px 12px rgba(0, 0, 0, 0.06)" } (light)
 */
export function useTheme(): ExtendedColorScheme & {
  toggleTheme: () => void;
  setTheme: (theme: "system" | "light" | "dark") => void;
  currentTheme: "system" | "light" | "dark";
  currentContrast: ContrastPreference;
  setContrast: (contrast: ContrastPreference) => void;
  } {
  // One store subscription per consumer, re-rendering only when one of these
  // fields changes (shallow compare), instead of one subscription each. The
  // two treatments are the same reads `useTreatment` makes.
  const {
    userTheme,
    systemTheme,
    userContrast,
    systemContrast,
    hasLoadedTheme,
    setTheme,
    setContrast,
    colorOverrides,
    elevation: appElevation,
    focusRing: appFocusRing,
  } = useThemeStore(
    useShallow((s) => ({
      userTheme: s.userTheme,
      systemTheme: s.systemTheme,
      userContrast: s.userContrast,
      systemContrast: s.systemContrast,
      hasLoadedTheme: s.hasLoadedTheme,
      setTheme: s.setTheme,
      setContrast: s.setContrast,
      colorOverrides: s.colorOverrides,
      elevation: s.treatmentOverrides.elevation ?? defaultTreatments.elevation,
      focusRing: s.treatmentOverrides.focusRing ?? defaultTreatments.focusRing,
    }))
  );
  const scoped = useThemeColorScope();
  // Inside a `LookScope`, the scoped look replaces the app's colors and
  // treatments (see state/lookScope.tsx).
  const look = use(LookScopeContext);
  const elevation = look ? look.treatments?.elevation ?? defaultTreatments.elevation : appElevation;
  const focusRing = look ? look.treatments?.focusRing ?? defaultTreatments.focusRing : appFocusRing;
  const initialScheme = useInitialScheme();

  // Determine which theme to use: the app's first-render hint until the
  // persisted preference has been read (server render, hydration), then the
  // user preference or system scheme. See state/initialScheme.tsx.
  const effectiveScheme =
    initialScheme !== undefined && !hasLoadedTheme
      ? initialScheme
      : resolveThemePreference(userTheme, systemTheme);
  const contrast = resolveContrastPreference(userContrast, systemContrast);
  // Native: the base theme with the contrast overrides merged in. Web: the same
  // objects as `colors` (CSS re-themes the `var(--c-*)` refs on `data-contrast`).
  const base = (contrast === "more" ? moreContrastColors : colors)[effectiveScheme];

  // Layer overrides on top of the package defaults for the active scheme, in
  // precedence order: package default → global store (app brand) → scoped
  // context (per-subtree, e.g. a survey theme). When neither override is
  // present we return the base theme *by reference* so memoization and identity
  // checks downstream stay stable (and the package behaves exactly as it did
  // before overrides existed).
  const storeOverride = colorOverrides[effectiveScheme]; // global app brand
  const scopedOverride = scoped?.[effectiveScheme];       // subtree override
  const lookOverride = look?.colors?.[effectiveScheme];   // a LookScope's look
  const theme = useMemo(() => {
    if (look) {
      // A `LookScope`: the package palette, then the scoped look's colors,
      // then a `ThemeColorScope` inside the scope. The app's `setColors` is
      // left out but for its extension tokens, which the package has no value
      // for. Literal colors on web too: an app may have written its own
      // look's colors into the `var(--c-*)` variables (`getThemeCssVariables`).
      const packageColors = (contrast === "more" ? rawMoreContrastColors : rawThemeColors)[effectiveScheme];
      return {
        ...base,
        colors: { ...packageColors, ...extensionTokens(storeOverride), ...lookOverride, ...scopedOverride } as ThemeColors,
      };
    }
    const hasStore = storeOverride && Object.keys(storeOverride).length > 0;
    const hasScoped = scopedOverride && Object.keys(scopedOverride).length > 0;
    if (!hasStore && !hasScoped) {
      return base; // identity preserved — no allocation, stable references
    }
    return {
      ...base,
      colors: { ...base.colors, ...storeOverride, ...scopedOverride },
    };
  }, [base, storeOverride, scopedOverride, look, lookOverride, contrast, effectiveScheme]);

  // Sync theme to DOM so CSS in +html.tsx follows the app's runtime theme.
  // Starts the app-wide sync on the first mount; a no-op in every later one.
  useEffect(startDocumentThemeSync, []);

  // Cycle light → dark → system → light
  const toggleTheme = useCallback(() => {
    setTheme(userTheme === "light" ? "dark" : userTheme === "dark" ? "system" : "light");
  }, [setTheme, userTheme]);

  /**
   * getShadowStyle
   * Returns a cross-platform shadow style using the `boxShadow` style prop.
   *
   * RN 0.85 + react-native-web 0.21 deprecate the legacy `shadow*` props in
   * favor of `boxShadow`, which is supported on both native and web. Because
   * `boxShadow` has no separate opacity field, each preset's opacity is folded
   * into the color's alpha via `withAlpha`. `elevation` is dropped — `boxShadow`
   * renders shadows on Android in 0.85+.
   *
   * Every preset (except `sharp` and `glow`, which are deliberately
   * single-layer) is a dual-layer shadow: a tight "contact" layer plus a
   * wider, softer "ambient" layer, pitsi-ui-style. Layers are comma-joined
   * into one `boxShadow` value.
   *
   * Light and dark have their own layers. Light is the shadow alone. Dark is
   * edge-lit: a 1px inset white highlight along the top edge, plus black
   * layers at real alpha, deeper and larger than light's. On the near-black
   * dark base a faint drop shadow is invisible, so the highlight carries the
   * "lit from above" cue and the shadow only grounds the surface. The
   * highlight is on the raised presets; `sharp` and `glow` have none.
   */
  const getShadowStyle = useCallback((type: ShadowType): ViewStyle => {
    const overlay = theme.colors.overlay;
    const config = type === "subtle" && elevation === "hairline" ? SUBTLE_HAIRLINE : SHADOW_CONFIGS[type];
    const layers: ShadowLayer[] = theme.dark ? config.dark : config.light;
    // Nothing to draw (hairline `subtle` in dark): no `boxShadow` at all.
    if (layers.length === 0) return {};

    // Don't tint `glow` with the overlay: it is a deliberate, vivid accent glow.
    const color = type === "glow" ? theme.colors.primary : overlay;
    const parts = layers.map(({ x, y, blur, opacity }) =>
      `${x}px ${y}px ${blur}px ${withAlpha(color, opacity)}`
    );

    if (theme.dark && config.highlight !== undefined) {
      parts.unshift(`inset 0px 1px 0px ${withAlpha(palette.white, config.highlight)}`);
    }

    return { boxShadow: parts.join(", ") } as ViewStyle;
  }, [theme, elevation]);

  // `focusRing: "soft"` (default) is a 3px `ring` halo, flush against the
  // element; it ignores `offset`. It is drawn at 50%, where the package's own
  // `ring` (neutral900 light, neutral300 dark) clears 3:1; a lighter brand
  // `ring` is drawn stronger (see `softHaloAlpha`). "offset" is a `offset`px
  // `background` gap (2 by default) plus a 2px `ring` band outside it.
  // The transparent outline takes the place of the browser's own, which would
  // draw a second ring, and forced-colors mode, which drops `boxShadow`, paints
  // it in a system color.
  const getFocusRingStyle = useCallback((offset = 2): ViewStyle => {
    if (Platform.OS !== "web") return {};

    if (focusRing === "soft") {
      return {
        boxShadow: `0 0 0 3px ${withAlpha(theme.colors.ring, softHaloAlpha(
          resolveRawColor(theme.colors.ring, effectiveScheme, contrast),
          resolveRawColor(theme.colors.background, effectiveScheme, contrast),
        ))}`,
        ...OUTLINE_REPLACED,
      } as ViewStyle;
    }

    return {
      boxShadow: `0 0 0 ${offset}px ${theme.colors.background}, 0 0 0 ${offset + 2}px ${theme.colors.ring}`,
      ...OUTLINE_REPLACED,
    } as ViewStyle;
  }, [focusRing, theme.colors.background, theme.colors.ring, effectiveScheme, contrast]);

  // On web theme colors are `var(--c-*)` strings, which cannot be parsed —
  // resolve them to the active scheme's literal value first.
  const getContrastRatio = useCallback((color1: string, color2: string): number => {
    const rgb1 = parseColor(resolveRawColor(color1, effectiveScheme, contrast));
    const rgb2 = parseColor(resolveRawColor(color2, effectiveScheme, contrast));
    if (!rgb1 || !rgb2) {
      console.error("Invalid colors for contrast ratio:", color1, color2);
      return 1; // Default to minimum contrast
    }
    return contrastRatio(rgb1, rgb2);
  }, [effectiveScheme, contrast]);

  // Cached version of getContrastingColor for performance
  // Uses module-level cache to prevent memory leak. `var(--c-*)` inputs are
  // resolved per scheme BEFORE the cache so keys stay scheme-specific, and
  // the winning candidate is returned as originally passed (a `var()` input
  // stays a `var()` output, so the picked color keeps re-theming via CSS).
  const getCachedContrastingColor = useCallback((
    backgroundColor: string,
    color1?: string,
    color2?: string
  ): string => {
    const bg = resolveRawColor(backgroundColor, effectiveScheme, contrast);
    const c1 = color1 === undefined ? undefined : resolveRawColor(color1, effectiveScheme, contrast);
    const c2 = color2 === undefined ? undefined : resolveRawColor(color2, effectiveScheme, contrast);
    const winner = getCachedOrCompute(`${bg}-${c1}-${c2}`, () => getBetterContrast(bg, c1, c2));
    if (color1 !== undefined && winner === c1) return color1;
    if (color2 !== undefined && winner === c2) return color2;
    return winner;
  }, [effectiveScheme, contrast]);

  const getResolvedTextColorForBackground = useCallback(
    (backgroundColor: string): "light" | "dark" =>
      getTextColorForBackground(resolveRawColor(backgroundColor, effectiveScheme, contrast)),
    [effectiveScheme, contrast]
  );

  return useMemo(() => ({
    theme,
    scheme: theme.dark ? "dark" : "light",
    contrast,
    getShadowStyle,
    getFocusRingStyle,
    toggleTheme,
    setTheme,
    currentTheme: userTheme,
    currentContrast: userContrast,
    setContrast,
    getContrastingColor: getCachedContrastingColor,
    getTextColorForBackground: getResolvedTextColorForBackground,
    withAlpha,
    getContrastRatio,
  }), [
    contrast,
    getCachedContrastingColor,
    getContrastRatio,
    getFocusRingStyle,
    getResolvedTextColorForBackground,
    getShadowStyle,
    setTheme,
    theme,
    setContrast,
    toggleTheme,
    userContrast,
    userTheme,
  ]);
}

/**
 * Hex (`#RGB` / `#RRGGBB`) or `rgb()` / `rgba()` (alpha dropped) as RGB;
 * `null` for anything else. Unlike `parseRgb`, the `rgb()` match is unanchored.
 */
function parseColor(color: string): Rgb | null {
  const rgba = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/.exec(color);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])];
  let hex = color.replace(/^#/, "");
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  const match = /^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return match ? [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)] : null;
}

/** Whichever of `color1` (white by default) and `color2` (black) contrasts more with the background; black if any is invalid. */
function getBetterContrast(backgroundColor: string, color1 = "#FFFFFF", color2 = "#000000"): string {
  const bg = parseColor(backgroundColor);
  const rgb1 = parseColor(color1);
  const rgb2 = parseColor(color2);
  if (!bg || !rgb1 || !rgb2) return "#000000";
  return contrastRatio(bg, rgb1) > contrastRatio(bg, rgb2) ? color1 : color2;
}

/** "dark" text on a background with luminance over 0.5, else "light" (also for an invalid color). */
function getTextColorForBackground(backgroundColor: string): "light" | "dark" {
  const rgb = parseColor(backgroundColor);
  if (!rgb) {
    console.error("Invalid color:", backgroundColor);
    return "light";
  }
  return luminance(rgb) > 0.5 ? "dark" : "light";
}

/**
 * Generates an alpha-modified version of a color
 * @param color - The color to modify (hex, rgba, or a `var(--c-*)` theme color)
 * @param alpha - Alpha value between 0 and 1 (replaces any existing alpha)
 * @returns rgba color string with the specified alpha
 *
 * On web, theme colors are `var(--c-*)` references. Those rewrite onto the
 * companion `--c-*-rgb` triplet variable (see `getThemeCssVariables`), so the
 * result is pure CSS that re-themes with the variable — usable from
 * module-scope style factories, which run once for both schemes.
 *
 * The result is wrapped in `var(--c-unset, …)` — a custom property that is
 * never defined, so browsers always use the fallback. react-native-web's
 * style compiler only passes a color value through verbatim when it starts
 * with `var(`; a bare `rgba(var(…))` fails its color parser and the
 * declaration is silently dropped.
 */
export function withAlpha(color: string, alpha: number): string {
  const varMatch = /^var\((--c-[a-z0-9-]+)\)$/.exec(color);
  if (varMatch) {
    return `var(--c-unset, rgba(var(${varMatch[1]}-rgb), ${alpha}))`;
  }

  const rgb = parseColor(color);
  if (!rgb) {
    console.error("Invalid color for alpha:", color);
    return `rgba(0, 0, 0, ${alpha})`;
  }
  return `rgba(${rgb.join(", ")}, ${alpha})`;
}


/**
 * Style factory context passed to the createStyles callback
 */
interface StyleContext {
  theme: Colors["light" | "dark"];
  spacing: typeof spacingConstants;
  withAlpha: (color: string, alpha: number) => string;
}

/**
 * Shape a `useStyles` factory must return: named entries, each a single style
 * object. React Native no longer exports this constraint publicly (it dropped
 * `StyleSheet.NamedStyles` in 0.88), so it lives here.
 */
type NamedStyles<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Return type for useStyles hook
 */
type UseStylesReturn<T extends NamedStyles<T>> = {
  styles: T;
  theme: Colors["light" | "dark"];
  spacing: typeof spacingConstants;
} & Omit<ReturnType<typeof useTheme>, "theme">;

/**
 * useStyles
 *
 * A hook that combines useTheme with StyleSheet.create for theme-aware styling.
 * Provides access to theme colors, spacing constants, and color helpers within the style factory.
 *
 * @param factory - A function that receives { theme, spacing, withAlpha } and returns style definitions
 * @returns { styles, theme, spacing, ...themeUtilities }
 *
 * @example
 * ```tsx
 * function MyComponent() {
 *   const { styles, theme } = useStyles(({ theme, spacing, withAlpha }) => ({
 *     container: {
 *       backgroundColor: withAlpha(theme.colors.primary, 0.08),
 *       padding: spacing.md,
 *       borderRadius: spacing.radiusMd,
 *     },
 *     text: {
 *       color: theme.colors.text,
 *       fontSize: 16,
 *     },
 *   }));
 *
 *   return (
 *     <View style={styles.container}>
 *       <Text style={styles.text}>Hello</Text>
 *     </View>
 *   );
 * }
 * ```
 */
export function useStyles<T extends NamedStyles<T>>(
  factory: (context: StyleContext) => T
): UseStylesReturn<T> {
  const themeContext = useTheme();

  const styles = useMemo(
    () =>
      StyleSheet.create(
        factory({
          theme: themeContext.theme,
          spacing: spacingConstants,
          withAlpha: themeContext.withAlpha,
        })
      ),
    [factory, themeContext.theme, themeContext.withAlpha]
  );

  return useMemo(() => ({ ...themeContext, styles, spacing: spacingConstants }), [styles, themeContext]);
}
