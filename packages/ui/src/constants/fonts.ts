import { Platform } from "react-native";

// Type for allowed font weights in React Navigation v7
type NavigationFontWeight =
  | "normal"
  | "bold"
  | "100"
  | "200"
  | "300"
  | "400"
  | "500"
  | "600"
  | "700"
  | "800"
  | "900";

// Font style interface
interface FontStyle {
  fontFamily: string;
  fontWeight: NavigationFontWeight;
}

// Navigation fonts interface
interface NavigationFonts {
  regular: FontStyle;
  medium: FontStyle;
  bold: FontStyle;
  heavy: FontStyle;
}

// Web font stack fallback
const WEB_FONT_STACK =
  "system-ui, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif, \"Apple Color Emoji\", \"Segoe UI Emoji\", \"Segoe UI Symbol\"";

// IMPORTANT: do NOT key these on `typeof document` / `typeof navigator`.
// A web bundle is also evaluated in Node when a host app's HTML shell is
// rendered at export time, where both are `undefined` while the browser sees
// them — that produces different module-load snapshots and a hydration
// mismatch on every <StyledText>. `Platform.OS` (from react-native-web)
// returns "web" in both environments, so the value is stable.
const isWebRuntime = Platform.OS === "web";
const isReactNativeRuntime = Platform.OS !== "web";

// Georgia ships as one face per platform; every weight slot points at the
// same family and weight differentiation only appears when a host app
// overrides serif with real per-weight faces via `setFonts`.
const webSerifFamily = "Georgia, 'Times New Roman', serif";
const serifFamilies = isWebRuntime
  ? {
    light: webSerifFamily,
    regular: webSerifFamily,
    medium: webSerifFamily,
    semibold: webSerifFamily,
    bold: webSerifFamily,
  }
  : {
    light: "Georgia",
    regular: "Georgia",
    medium: "Georgia",
    semibold: "Georgia",
    bold: "Georgia",
  };

// Same single-face story as serif: the package doesn't bundle a mono font, it
// leans on each platform's system monospace. Menlo on iOS ("monospace" isn't
// a resolvable family name there); Android resolves "monospace" natively.
const WEB_MONO_STACK =
  "ui-monospace, \"SF Mono\", Menlo, Consolas, \"Liberation Mono\", monospace";
const nativeMonoFamily = Platform.OS === "ios" ? "Menlo" : "monospace";
const monoFamilies = isWebRuntime
  ? {
    light: WEB_MONO_STACK,
    regular: WEB_MONO_STACK,
    medium: WEB_MONO_STACK,
    semibold: WEB_MONO_STACK,
    bold: WEB_MONO_STACK,
  }
  : {
    light: nativeMonoFamily,
    regular: nativeMonoFamily,
    medium: nativeMonoFamily,
    semibold: nativeMonoFamily,
    bold: nativeMonoFamily,
  };

// The default sans is Allo at its sharp roundness ("Allo Sharp"): one of three
// cuts of the Allo variable font the package bundles (see `sansPresetFamilies`
// and `scripts/build-allo-fonts.py`).
//
// Web ships one "Allo Sharp" CSS family for every weight — weight
// differentiation comes from a numeric `fontWeight` set alongside this family
// (see StyledText's getFontFamilyWeight). Native ships four discrete static
// font files (bundled with the package, loaded by useResources), each a real
// weight, so the family name alone carries the weight — do NOT also set
// `fontWeight` on native or it faux-bolds on top of an already-bold file.
// `light` maps to the regular file on native: a 5th (300) static weight isn't
// worth shipping for how rarely `light` is used.
const sansSerifFamilies = isWebRuntime
  ? {
    light: `"Allo Sharp", ${WEB_FONT_STACK}`,
    regular: `"Allo Sharp", ${WEB_FONT_STACK}`,
    medium: `"Allo Sharp", ${WEB_FONT_STACK}`,
    semibold: `"Allo Sharp", ${WEB_FONT_STACK}`,
    bold: `"Allo Sharp", ${WEB_FONT_STACK}`,
  }
  : isReactNativeRuntime
    ? {
      light: "AlloSharp_400Regular",
      regular: "AlloSharp_400Regular",
      medium: "AlloSharp_500Medium",
      semibold: "AlloSharp_600SemiBold",
      bold: "AlloSharp_700Bold",
    }
    : {
      light: "sans-serif",
      regular: "sans-serif",
      medium: "sans-serif",
      semibold: "sans-serif",
      bold: "sans-serif",
    };

/** Weight slots every sans-serif family map must provide. */
export type FontFamilyWeight = "light" | "regular" | "medium" | "semibold" | "bold";

/**
 * How a platform expresses weight for a given family map.
 *
 * - `"numeric"` — one multi-weight CSS family (the package's own web default:
 *   a single `"Allo Sharp"` family where a numeric `fontWeight` selects the
 *   `@font-face` variant).
 * - `"family"` — each weight is its own separately-registered single-face
 *   family, so the family name alone carries the weight. Emitting a numeric
 *   `fontWeight` on top of one makes the renderer synthesise a second layer of
 *   bold, so `StyledText` suppresses it.
 *
 * Native is always `"family"` (discrete static font files). Web is `"numeric"`
 * by default, but apps that load per-weight faces through `expo-font` — which
 * registers each file as its own family on web too — must declare `"family"`.
 */
export type FontWeightStrategy = "numeric" | "family";

/** The font variants text components can render. */
export type FontVariant = "sansSerif" | "serif" | "mono";

export type FontFamilyMap = Record<FontVariant, Record<FontFamilyWeight, string>>;

/**
 * A per-variant override group. Partial per weight: missing weights fall back
 * to the group's own `regular` (not the package default), so an app that
 * registers only Regular + Medium never leaks a package face into its brand.
 *
 * `italic` maps weights to real italic faces. An italic weight that is missing
 * falls back to the group's italic `regular`; a group with no `italic` map
 * renders italic as `fontStyle: "italic"` on the upright face (the OS or
 * browser synthesizes the slant).
 *
 * `postScript` maps weights to their OpenType PostScript names (nameID 6),
 * used only by iOS native `TextInput` (SwiftUI `Font.custom` resolves by
 * PostScript name rather than `expo-font` registration aliases; missing
 * weights fall back to `postScript.regular`, and omitting `postScript` keeps
 * the family name as given). Android, web, `StyledText` and every other
 * component ignore it. Example:
 * `setFonts({ families: { sansSerif: { regular: "Brand_400Regular", postScript: { regular: "Brand-Regular" } } } })`.
 * Find a font's PostScript name in macOS Font Book (`⌘I` → PostScript name) or
 * with `fc-scan --format '%{postscriptname}\n' MyFont.ttf`.
 */
export type FontFamilyOverride = Partial<Record<FontFamilyWeight, string>> & {
  italic?: Partial<Record<FontFamilyWeight, string>>;
  postScript?: Partial<Record<FontFamilyWeight, string>>;
};

/**
 * The package's serif. `"georgia"` (default) is the single system face on
 * every platform; `"newsreader"` is a real serif family — four weights and a
 * 400 italic — that `useResources({ serif: "newsreader" })` loads and turns on.
 * Nothing about Newsreader ships to an app that keeps the default.
 */
export type SerifPreset = "georgia" | "newsreader";

/**
 * Which face the `sansSerif` variant resolves to when no `setFonts` sansSerif
 * override exists.
 *
 * - `"allo"` — the package default: Allo at its sharp roundness. Bundled.
 * - `"allo-friendly"` / `"allo-round"` — the same Allo at roundness 50 and
 *   100. Opt-in: the native files come from `@mrmeg/expo-ui/fonts/allo-friendly`
 *   and `@mrmeg/expo-ui/fonts/allo-round`.
 * - `"geist"` — the default before 0.39.0. Opt-in: the app supplies the
 *   `@expo-google-fonts/geist` files on native.
 * - `"inter"` — the classic look's face. Opt-in: the app supplies the
 *   `@expo-google-fonts/inter` files on native.
 */
export type SansPreset = "allo" | "allo-friendly" | "allo-round" | "geist" | "inter";

/**
 * One sans preset's faces: a single multi-weight web stack, a native
 * `expo-font` family per weight, and (for presets bundled by the package) the
 * OpenType PostScript name per weight used by iOS native `TextInput`.
 */
export type SansPresetFamilies = {
  web: string;
  native: Record<FontFamilyWeight, string>;
  /** OpenType PostScript names (nameID 6) for bundled presets, used by iOS SwiftUI `Font.custom`. */
  postScript?: Record<FontFamilyWeight, string>;
};

function nativeWeights(prefix: string): Record<FontFamilyWeight, string> {
  return {
    light: `${prefix}_400Regular`,
    regular: `${prefix}_400Regular`,
    medium: `${prefix}_500Medium`,
    semibold: `${prefix}_600SemiBold`,
    bold: `${prefix}_700Bold`,
  };
}

function postScriptWeights(prefix: string): Record<FontFamilyWeight, string> {
  return {
    light: `${prefix}-Regular`,
    regular: `${prefix}-Regular`,
    medium: `${prefix}-Medium`,
    semibold: `${prefix}-SemiBold`,
    bold: `${prefix}-Bold`,
  };
}

/**
 * The faces every sans preset resolves to. Web is one stack the preset's
 * stylesheet (or the host's self-hosted `@font-face`) serves, weight numeric.
 * Native names are the keys the font map registers: the bundled Allo maps for
 * the three Allo presets, and `@expo-google-fonts/geist` / `inter`'s
 * per-weight exports for those two, which the app registers through
 * `useResources({ sans, sansFonts })` or `loadSansPreset(preset, fonts)`.
 * The three bundled Allo presets also carry their verified PostScript names
 * (set in `scripts/build-allo-fonts.py`) so iOS native `TextInput` renders in
 * Allo out of the box.
 */
export const sansPresetFamilies: Record<SansPreset, SansPresetFamilies> = {
  allo: {
    web: `"Allo Sharp", ${WEB_FONT_STACK}`,
    native: nativeWeights("AlloSharp"),
    postScript: postScriptWeights("AlloSharp"),
  },
  "allo-friendly": {
    web: `"Allo Friendly", ${WEB_FONT_STACK}`,
    native: nativeWeights("AlloFriendly"),
    postScript: postScriptWeights("AlloFriendly"),
  },
  "allo-round": {
    web: `"Allo Round", ${WEB_FONT_STACK}`,
    native: nativeWeights("AlloRound"),
    postScript: postScriptWeights("AlloRound"),
  },
  geist: { web: `"Geist", ${WEB_FONT_STACK}`, native: nativeWeights("Geist") },
  inter: { web: `"Inter", ${WEB_FONT_STACK}`, native: nativeWeights("Inter") },
};

/** The package default sans preset: Allo at its sharp roundness. */
export const defaultSansPreset: SansPreset = "allo";

/**
 * The Inter faces the `"inter"` sans preset resolves to. Same value as
 * `sansPresetFamilies.inter`, kept under its pre-0.39.0 name.
 */
export const interFamilies: SansPresetFamilies = sansPresetFamilies.inter;

/**
 * The Newsreader faces the `"newsreader"` preset resolves to. Native names
 * match `@expo-google-fonts/newsreader`'s per-weight exports, which the app
 * registers through `useResources({ serif: "newsreader", serifFonts })`; web
 * is one stack the injected Google Fonts stylesheet serves, weight numeric.
 */
export const newsreaderFamilies = {
  web: "\"Newsreader\", Georgia, 'Times New Roman', serif",
  native: {
    light: "Newsreader_400Regular",
    regular: "Newsreader_400Regular",
    medium: "Newsreader_500Medium",
    semibold: "Newsreader_600SemiBold",
    bold: "Newsreader_700Bold",
  } satisfies Record<FontFamilyWeight, string>,
  nativeItalic: "Newsreader_400Regular_Italic",
} as const;

/**
 * Font overrides a host app can inject to brand the package.
 *
 * Mirrors `setColors`: the package ships neutral defaults, but a consuming app
 * almost always bundles its own faces. Without an injection point, package
 * components render the package's fonts while app-authored siblings render the
 * app's — and the only remaining lever is patching `node_modules`, which is
 * keyed to an exact version and silently stops applying on the next bump.
 *
 * Partial by design: override `sansSerif` alone and `serif`/`mono` keep their
 * defaults. On iOS, native `TextInput` (`@expo/ui` SwiftUI `Font.custom`) only
 * resolves PostScript names, not `expo-font` aliases — supply `postScript`
 * inside a family override (see `FontFamilyOverride`) so iOS fields match the
 * rest of the app; bundled Allo presets supply their own PostScript names.
 */
export type FontOverrides = {
  families?: Partial<Record<FontVariant, FontFamilyOverride>>;
  /** Defaults to the package's own per-platform behaviour when omitted. */
  webWeightStrategy?: FontWeightStrategy;
};

/** The package's built-in families. Override per-app via `setFonts`. */
export const fontFamilies: FontFamilyMap = {
  serif: serifFamilies,
  sansSerif: sansSerifFamilies,
  mono: monoFamilies,
};

/**
 * The package's own web weight strategy: one multi-weight "Allo Sharp" family, so
 * weight comes from a numeric `fontWeight`. Native always behaves as
 * `"family"` regardless of this value.
 */
export const defaultWebWeightStrategy: FontWeightStrategy = "numeric";

/**
 * Web-only numeric weights, used under the `"numeric"` strategy to pick the
 * right `@font-face` variant out of a single multi-weight CSS family.
 * `light` has no loaded 300 weight (mirrors the native light->regular file
 * mapping above), so it renders at 400 like `regular`.
 */
const WEB_FONT_WEIGHTS: Record<FontFamilyWeight, "400" | "500" | "600" | "700"> = {
  light: "400",
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
};

export type ResolvedFontStyle = {
  fontFamily: string;
  /** Present only under the `"numeric"` weight strategy (web). */
  fontWeight?: "400" | "500" | "600" | "700";
  /** Present only when italic was asked for and no italic face exists. */
  fontStyle?: "italic";
};

export type FontStyleOptions = {
  /** Render italic: a real italic face when one exists, else a synthesized slant. */
  italic?: boolean;
  /** The active serif preset (`useThemeStore().serifPreset`); defaults to Georgia. */
  serifPreset?: SerifPreset;
  /** The active sans preset (`useThemeStore().sansPreset`); defaults to Allo (sharp). */
  sansPreset?: SansPreset;
};

const FONT_WEIGHT_KEYS: readonly FontFamilyWeight[] = [
  "light",
  "regular",
  "medium",
  "semibold",
  "bold",
];

function hasUprightWeights(group: FontFamilyOverride | undefined): boolean {
  return group !== undefined && FONT_WEIGHT_KEYS.some((key) => group[key] !== undefined);
}

/**
 * Resolve the `fontFamily` (+ optional numeric `fontWeight`) for a variant and
 * weight, honouring any host-app `setFonts` overrides.
 *
 * This is the single source of truth every text-rendering component goes
 * through — `StyledText` directly, control components via `useFontStyle` —
 * so a host override re-skins package text everywhere at once.
 *
 * Weight is carried either by a numeric `fontWeight` (one multi-weight CSS
 * family) or by the family name itself (discrete per-weight faces). Native is
 * always the latter: adding a numeric weight on top of an already-bold file
 * faux-bolds it. Web defaults to numeric for the package's own single
 * "Allo Sharp" (or another preset's) family, but an app loading per-weight
 * faces through `expo-font` gets its own family per weight on web too, and must declare
 * `webWeightStrategy: "family"` to avoid a second synthesised layer of bold.
 */
export function resolveFontStyle(
  overrides: FontOverrides,
  variant: FontVariant,
  weight: FontFamilyWeight,
  options: FontStyleOptions = {},
): ResolvedFontStyle {
  const { italic = false, serifPreset = "georgia", sansPreset = defaultSansPreset } = options;
  const isWeb = Platform.OS === "web";
  const overrideGroup = overrides.families?.[variant];
  const hasWeightOverride = hasUprightWeights(overrideGroup);
  // Precedence for the upright face: app override → preset → package default.
  const preset = variant === "serif" && serifPreset === "newsreader" && !hasWeightOverride;
  // The default preset is `fontFamilies.sansSerif` itself, so only another
  // preset swaps the map.
  const sansFamilies =
    variant === "sansSerif" && sansPreset !== defaultSansPreset && !hasWeightOverride
      ? sansPresetFamilies[sansPreset]
      : undefined;
  const defaults: Record<FontFamilyWeight, string> = preset
    ? isWeb
      ? { light: newsreaderFamilies.web, regular: newsreaderFamilies.web, medium: newsreaderFamilies.web, semibold: newsreaderFamilies.web, bold: newsreaderFamilies.web }
      : newsreaderFamilies.native
    : sansFamilies
      ? isWeb
        ? { light: sansFamilies.web, regular: sansFamilies.web, medium: sansFamilies.web, semibold: sansFamilies.web, bold: sansFamilies.web }
        : sansFamilies.native
      : fontFamilies[variant];

  const upright = hasWeightOverride && overrideGroup
    ? overrideGroup[weight] ?? overrideGroup.regular ?? defaults[weight]
    : defaults[weight];

  // A real italic face: the app's for this weight, else its italic regular,
  // else the preset's native italic file. Web preset italics ride on
  // `fontStyle` (the stylesheet serves the 400 italic under one family).
  const italicFace = !italic
    ? undefined
    : overrideGroup?.italic
      ? overrideGroup.italic[weight] ?? overrideGroup.italic.regular
      : preset && !isWeb
        ? newsreaderFamilies.nativeItalic
        : undefined;

  const fontFamily = italicFace ?? upright;
  const synthesized = italic && italicFace === undefined;

  const strategy = isWeb
    ? overrides.webWeightStrategy ?? defaultWebWeightStrategy
    : "family";

  return {
    fontFamily,
    ...(strategy === "numeric" && { fontWeight: WEB_FONT_WEIGHTS[weight] }),
    ...(synthesized && { fontStyle: "italic" as const }),
  };
}

/**
 * Resolve the font name for iOS native `TextInput` (SwiftUI `Font.custom`),
 * which looks up fonts by their OpenType PostScript name (nameID 6) rather
 * than an `expo-font` registration alias.
 *
 * Precedence:
 * 1. App override's `postScript` entry for `(variant, weight)`, falling back
 *    to `postScript.regular`.
 * 2. When the app overrode upright weights for `variant` without giving
 *    `postScript`, the app's resolved upright family name (never a bundled
 *    preset's PostScript name).
 * 3. For a bundled preset (`"allo"`, `"allo-friendly"`, `"allo-round"`), its
 *    bundled PostScript name (`sansPresetFamilies[preset].postScript[weight]`).
 * 4. Otherwise, the existing `resolveFontStyle(...).fontFamily` (unchanged
 *    for non-bundled presets like `"inter"` / `"geist"`, Georgia, and mono).
 */
export function resolvePostScriptFont(
  overrides: FontOverrides,
  variant: FontVariant,
  weight: FontFamilyWeight,
  options: Pick<FontStyleOptions, "serifPreset" | "sansPreset"> = {},
): string {
  const { serifPreset = "georgia", sansPreset = defaultSansPreset } = options;
  const overrideGroup = overrides.families?.[variant];

  const overridePostScript = overrideGroup?.postScript?.[weight] ?? overrideGroup?.postScript?.regular;
  if (overridePostScript) return overridePostScript;

  if (hasUprightWeights(overrideGroup)) {
    return resolveFontStyle(overrides, variant, weight, { serifPreset, sansPreset }).fontFamily;
  }

  if (variant === "sansSerif") {
    const presetPostScript = sansPresetFamilies[sansPreset].postScript?.[weight];
    if (presetPostScript) return presetPostScript;
  }

  return resolveFontStyle(overrides, variant, weight, { serifPreset, sansPreset }).fontFamily;
}

// Navigation theme fonts configuration
/** Keys of the `typography` size table. */
export type TypographySize = "xs" | "sm" | "base" | "lg" | "xl" | "2xl" | "3xl" | "4xl";

/**
 * A Tailwind-style size table for hand-built layouts. It is **not** the text
 * scale: `StyledText` (`size` / `semantic`) renders its own scale (body
 * 15/24.75, caption 12/18, label 14/21). Use `StyledText` for text.
 */
export const typography: Record<TypographySize, { fontSize: number; lineHeight: number }> = {
  xs:   { fontSize: 12, lineHeight: 16 },
  sm:   { fontSize: 14, lineHeight: 20 },
  base: { fontSize: 16, lineHeight: 24 },
  lg:   { fontSize: 18, lineHeight: 28 },
  xl:   { fontSize: 20, lineHeight: 28 },
  "2xl": { fontSize: 24, lineHeight: 32 },
  "3xl": { fontSize: 30, lineHeight: 36 },
  "4xl": { fontSize: 36, lineHeight: 40 },
};

// Navigation fonts are module-load constants (React Navigation themes are
// built from them once), so they follow the package default (Allo, sharp) and
// cannot follow `sansPreset` at runtime; an app on another preset that wants
// its face in navigation headers builds its own theme fonts from
// `sansPresetFamilies[preset]`.
//
// Web: single "Allo Sharp" family per weight slot, numeric fontWeight picks the
// right @font-face variant from the multi-weight stylesheet (see useResources).
const webNavigationFonts: NavigationFonts = {
  regular: {
    fontFamily: fontFamilies.sansSerif.regular || WEB_FONT_STACK,
    fontWeight: "400",
  },
  medium: {
    fontFamily: fontFamilies.sansSerif.medium || WEB_FONT_STACK,
    fontWeight: "500",
  },
  bold: {
    fontFamily: fontFamilies.sansSerif.semibold || WEB_FONT_STACK,
    fontWeight: "600",
  },
  heavy: {
    fontFamily: fontFamilies.sansSerif.bold || WEB_FONT_STACK,
    fontWeight: "700",
  },
};

// Native: each slot points at its own real Allo static file, so the family
// name alone carries the weight. No numeric fontWeight here — pairing one
// with an already-weighted static file triggers faux-bold on top of a real
// weight file (same rule as StyledText's getFontFamilyWeight).
const nativeNavigationFonts: NavigationFonts = {
  regular: {
    fontFamily: fontFamilies.sansSerif.regular || "System",
    fontWeight: "normal",
  },
  medium: {
    fontFamily: fontFamilies.sansSerif.medium || "System",
    fontWeight: "normal",
  },
  bold: {
    fontFamily: fontFamilies.sansSerif.semibold || "System",
    fontWeight: "normal",
  },
  heavy: {
    fontFamily: fontFamilies.sansSerif.bold || "System",
    fontWeight: "normal",
  },
};

const defaultNavigationFonts: NavigationFonts = {
  regular: {
    fontFamily: fontFamilies.sansSerif.regular || "sans-serif",
    fontWeight: "normal",
  },
  medium: {
    fontFamily: fontFamilies.sansSerif.regular || "sans-serif-medium",
    fontWeight: "normal",
  },
  bold: {
    fontFamily: fontFamilies.sansSerif.bold || "sans-serif",
    fontWeight: "600",
  },
  heavy: {
    fontFamily: fontFamilies.sansSerif.bold || "sans-serif",
    fontWeight: "700",
  },
};

// Navigation theme fonts configuration
export const navigationFonts: NavigationFonts = isWebRuntime
  ? webNavigationFonts
  : isReactNativeRuntime
    ? nativeNavigationFonts
    : defaultNavigationFonts;
