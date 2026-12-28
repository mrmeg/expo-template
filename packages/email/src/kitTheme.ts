/**
 * An app's design tokens as email brand fields. It takes plain objects shaped
 * like `@mrmeg/expo-ui`'s, so the package keeps no dependencies.
 *
 * It never makes a brand throw: email goes out with the app's design as near as
 * an inbox allows. A colour that is not hex is left at the default, a text
 * colour under 4.5:1 is nudged until it reads, and sizes are held in range.
 */
import {
  CONTRAST_PAIRS,
  DEFAULT_EMAIL_COLORS,
  DEFAULT_EMAIL_FONT_SIZES,
  DEFAULT_EMAIL_SPACING,
  FONT_NAME_PATTERN,
  MIN_CONTRAST,
  OPEN_CONTRAST_PAIRS,
  contrastRatio,
  mix,
  normalizeHex,
  type EmailBrandInput,
  type EmailColors,
  type EmailLayout,
  type EmailRadius,
  type EmailScheme,
  type EmailTones,
} from "./brand";

/** The kit token behind each email colour. The others follow one of these unless the brand sets them. */
export const KIT_COLOR_TOKENS = {
  page: "surfaceSunken",
  card: "card",
  border: "border",
  heading: "foreground",
  text: "textDim",
  muted: "mutedForeground",
  accent: "primary",
  accentText: "primaryForeground",
  link: "link",
  inset: "muted",
  insetBorder: "borderStrong",
} as const satisfies Partial<Record<keyof EmailColors, string>>;

const KIT_TONE_TOKENS = { success: "success", warning: "warning", danger: "destructive" } as const satisfies Record<keyof EmailTones, string>;

/** What `emailThemeFromKit` reads; the kit's `ColorOverrides`, `ShapeOverrides` and scales fit it. */
export interface KitTokens {
  colors?: { light?: object; dark?: object };
  shape?: { card?: { borderRadius?: number }; button?: { borderRadius?: number } };
  spacing?: object;
  fontSizes?: object;
  fonts?: { sans?: string; heading?: string; mono?: string };
}

function token(source: object | undefined, key: string): unknown {
  return source && Object.hasOwn(source, key) ? (source as Record<string, unknown>)[key] : undefined;
}

function hex(value: unknown): string | undefined {
  return typeof value === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? normalizeHex(value, "colors") : undefined;
}

/** `color` moved toward black or white, no further than it takes to read on every surface; undefined when neither can. */
function readable(color: string, surfaces: readonly string[]): string | undefined {
  let best: { color: string; step: number } | undefined;
  for (const end of ["#000000", "#FFFFFF"]) {
    for (let step = 0; step <= 50; step += 1) {
      const candidate = mix(end, color, step / 50);
      if (surfaces.every((surface) => contrastRatio(candidate, surface) >= MIN_CONTRAST)) {
        if (!best || step < best.step) best = { color: candidate, step };
        break;
      }
    }
  }
  return best?.color;
}

function schemeColors(scheme: EmailScheme, source: object | undefined, layout: EmailLayout): Partial<EmailColors> {
  const pairs = layout === "open" ? [...CONTRAST_PAIRS, ...OPEN_CONTRAST_PAIRS] : CONTRAST_PAIRS;
  const defaults = DEFAULT_EMAIL_COLORS[scheme];
  const given: Partial<EmailColors> = {};
  for (const [key, name] of Object.entries(KIT_COLOR_TOKENS)) {
    const value = hex(token(source, name));
    if (value) given[key as keyof EmailColors] = value;
  }
  const colors: EmailColors = { ...defaults, ...given };
  for (const text of new Set(pairs.map(([fg]) => fg))) {
    const surfaces = pairs.filter(([fg]) => fg === text).map(([, bg]) => colors[bg]);
    if (surfaces.every((surface) => contrastRatio(colors[text], surface) >= MIN_CONTRAST)) continue;
    const fixed = readable(colors[text], surfaces);
    // Surfaces at opposite ends: no text reads on all of them, so none of this scheme is used.
    if (!fixed) return {};
    colors[text] = given[text] = fixed;
  }
  return given;
}

function schemeTones(source: object | undefined): Partial<EmailTones> {
  const tones: Partial<EmailTones> = {};
  for (const [key, name] of Object.entries(KIT_TONE_TOKENS)) {
    const value = hex(token(source, name));
    if (value) tones[key as keyof EmailTones] = value;
  }
  return tones;
}

function steps<T extends object>(defaults: T, source: object | undefined, min: number, max: number): Partial<T> {
  const out: Record<string, number> = {};
  for (const key of Object.keys(defaults)) {
    const value = token(source, key);
    if (typeof value === "number" && Number.isFinite(value)) out[key] = Math.min(max, Math.max(min, Math.round(value)));
  }
  return out as Partial<T>;
}

/**
 * The brand fields that follow a design system: spread them into `defineEmailBrand`.
 * The kit's corners are the defaults (card 14, button 8). Name an `open` layout or
 * a `dark` scheme here, not in the brand, so the colours are fitted to it.
 */
export function emailThemeFromKit(
  given: KitTokens,
  options: Pick<EmailBrandInput, "layout" | "scheme"> = {},
): Pick<EmailBrandInput, "colors" | "tones" | "radius" | "spacing" | "fontSizes" | "fonts" | "layout" | "scheme"> {
  const { layout = "card", scheme = "auto" } = options;
  const tokens: KitTokens = given ?? {};
  const corner = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? Math.min(40, Math.max(0, Math.round(value))) : fallback;
  const radius: Partial<EmailRadius> = {
    card: corner(tokens.shape?.card?.borderRadius, 14),
    button: corner(tokens.shape?.button?.borderRadius, 8),
  };
  const fonts: NonNullable<EmailBrandInput["fonts"]> = {};
  for (const key of ["sans", "heading", "mono"] as const) {
    const value: unknown = tokens.fonts?.[key];
    const name = typeof value === "string" ? value.trim() : "";
    if (name && FONT_NAME_PATTERN.test(name)) fonts[key] = name;
  }
  return {
    // Only when named, so spreading this over a brand never resets its own.
    ...(options.layout && { layout }),
    ...(options.scheme && { scheme }),
    colors: {
      ...(scheme === "dark" ? {} : { light: schemeColors("light", tokens.colors?.light, layout) }),
      dark: schemeColors("dark", tokens.colors?.dark, layout),
    },
    tones: { light: schemeTones(tokens.colors?.light), dark: schemeTones(tokens.colors?.dark) },
    radius,
    spacing: steps(DEFAULT_EMAIL_SPACING, tokens.spacing, 0, 64),
    fontSizes: steps(DEFAULT_EMAIL_FONT_SIZES, tokens.fontSizes, 11, 40),
    fonts,
  };
}
