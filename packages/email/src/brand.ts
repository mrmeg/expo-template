/**
 * The brand an email renders with: one object per product, validated once.
 *
 * `defineEmailBrand(input)` fills every default and throws on what would make
 * a bad email later: a link or logo that is not absolute https, a logo wider than
 * the card, a colour that is not hex, or text that falls under 4.5:1 on its
 * surface in either scheme.
 * Everything here is plain data, so a brand can be defined at module scope in
 * any runtime.
 */
import { assertEmailAddress, assertPlainLine, assertHttpsUrl } from "./validate";

/** The colours one scheme of an email uses. */
export interface EmailColors {
  /** Page background behind the card. */
  page: string;
  /** Card fill. */
  card: string;
  /** Card border and dividers. */
  border: string;
  /** Headings, values, the code. */
  heading: string;
  /** Body copy. */
  text: string;
  /** Labels, fine print, the footer. */
  muted: string;
  /** Button fill. */
  accent: string;
  /** Button label. */
  accentText: string;
  /** Inline links. */
  link: string;
  /** Code box and details panel fill. */
  inset: string;
  /** Code box and details panel border. */
  insetBorder: string;
  /** Edge of the button. Same as `accent` unless set, which draws none. */
  buttonBorder: string;
  /** Fill behind the code in the `highlight` code look. Same as `inset` unless set. */
  highlight: string;
  /** The code on `highlight`. Same as `heading` unless set. */
  highlightText: string;
  /** The lines of a `ruled` block. Same as `insetBorder` unless set. */
  rule: string;
}

export type EmailScheme = "light" | "dark";

/** The tones a `callout` block takes. */
export type CalloutTone = "info" | "success" | "warning" | "danger";

/** `card`: the logo centred over one card. `open`: no card, everything from the start of the line. */
export type EmailLayout = "card" | "open";

/** How a one-time code is drawn: in a box, as a large line on its own, or as a line on `colors.highlight`. */
export type EmailCodeLook = "box" | "line" | "highlight";

/** One family name (a system stack follows it), or the complete stack, ending in a generic family. */
export type EmailFontInput = string | readonly string[];

export const CALLOUT_TONES: readonly CalloutTone[] = ["info", "success", "warning", "danger"];

/** One callout tone in one scheme: a tint of the card, its border, and the text on it. */
export interface CalloutColors {
  background: string;
  border: string;
  text: string;
}

export interface EmailLogoInput {
  /** Absolute https URL of the logo for light backgrounds. */
  url: string;
  /** Absolute https URL of the logo for dark backgrounds; the light one is used when absent. */
  darkUrl?: string;
  /** Display width in px (serve the file at twice this for sharp screens). */
  width: number;
  /** Display height in px. */
  height: number;
  /** Alt text; defaults to the brand name. */
  alt?: string;
}

export interface EmailBrandInput {
  /** Product name shown in the header, footer and From name. */
  name: string;
  /** Absolute https origin of the product. */
  url: string;
  logo?: EmailLogoInput;
  colors?: { light?: Partial<EmailColors>; dark?: Partial<EmailColors> };
  /**
   * `dark` sends the dark colours to every reader, for a product that is only ever
   * dark; `colors.light` is then refused. Default `auto`: light, with a dark layer.
   */
  scheme?: "auto" | "dark";
  /** Family names; safe fallbacks are appended. A list is the whole stack, as written. Nothing is loaded. */
  fonts?: { sans?: EmailFontInput; heading?: EmailFontInput; mono?: EmailFontInput };
  /** Card corner in px; the button and insets follow in proportion. Default 14 (button 10). An object sets each. */
  radius?: number | { card?: number; inset?: number; button?: number };
  /** Default `card`. */
  layout?: EmailLayout;
  /** Default `box`. */
  codeLook?: EmailCodeLook;
  /** Default From; `name` defaults to the brand name. */
  from?: { name?: string; email: string };
  /** Default Reply-To; defaults to `support.email` when that is set. */
  replyTo?: string;
  support?: { email?: string; url?: string };
  /** Company that owns the product, for the footer. */
  legalName?: string;
  /** Postal address on one line; required for bulk mail. */
  address?: string;
}

/** A validated brand with every default filled. Build it with `defineEmailBrand`. */
export interface EmailBrand {
  name: string;
  url: string;
  logo?: { url: string; darkUrl?: string; width: number; height: number; alt: string };
  colors: { light: EmailColors; dark: EmailColors };
  /** Callout tints, derived from `colors` so text on them stays at 4.5:1 or more. */
  callouts: { light: Record<CalloutTone, CalloutColors>; dark: Record<CalloutTone, CalloutColors> };
  scheme: "auto" | "dark";
  layout: EmailLayout;
  codeLook: EmailCodeLook;
  /** Complete CSS font stacks. */
  fonts: { sans: string; heading: string; mono: string };
  /** Corners in px. */
  radius: { card: number; inset: number; button: number };
  from?: { name: string; email: string };
  replyTo?: string;
  support?: { email?: string; url?: string };
  legalName?: string;
  address?: string;
}

/**
 * The kit's default light and dark colours (`packages/ui/src/constants/colors.ts`):
 * `surfaceSunken`, `card`, `border`, `foreground`, `textDim`, `mutedForeground`,
 * `primary`, `primaryForeground`, `link`, `muted`, `borderStrong`. The last four
 * follow another colour unless a brand sets them. Email HTML cannot
 * import the theme, so the values are copied; a root test fails when they drift.
 */
export const DEFAULT_EMAIL_COLORS: { light: EmailColors; dark: EmailColors } = {
  light: {
    page: "#FAFAFA",
    card: "#FFFFFF",
    border: "#E5E5E5",
    heading: "#0A0A0A",
    text: "#525252",
    muted: "#525252",
    accent: "#171717",
    accentText: "#FAFAFA",
    link: "#0F766E",
    inset: "#F5F5F5",
    insetBorder: "#D4D4D4",
    buttonBorder: "#171717",
    highlight: "#F5F5F5",
    highlightText: "#0A0A0A",
    rule: "#D4D4D4",
  },
  dark: {
    page: "#0A0A0A",
    card: "#171717",
    border: "#262626",
    heading: "#FAFAFA",
    text: "#A4A4A4",
    muted: "#A4A4A4",
    accent: "#E5E5E5",
    accentText: "#171717",
    link: "#5EEAD4",
    inset: "#262626",
    insetBorder: "#404040",
    buttonBorder: "#E5E5E5",
    highlight: "#262626",
    highlightText: "#FAFAFA",
    rule: "#404040",
  },
};

/** Status hues the callouts tint from (the kit's `success`, readable `warning`, `destructive`). `info` uses the brand's `link`. */
const TONE_BASES: Record<EmailScheme, Record<Exclude<CalloutTone, "info">, string>> = {
  light: { success: "#15803D", warning: "#B45309", danger: "#DC2626" },
  dark: { success: "#4ADE80", warning: "#FBBF24", danger: "#F87171" },
};

const SANS_FALLBACK = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO_FALLBACK = "ui-monospace,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace";

/** WCAG AA for body text. */
export const MIN_CONTRAST = 4.5;

/** The widest the header logo may be: the product card's width, in px. */
const MAX_LOGO_WIDTH = 520;

/**
 * Every pair of text and the surface it sits on, in either scheme: the button
 * label, body and headings on the card, muted text (labels, fine print, the
 * footer) on the card and on the page, links on the card, and what the code box
 * and the details panel hold (the code and values, labels, quantities).
 */
const CONTRAST_PAIRS: readonly (readonly [keyof EmailColors, keyof EmailColors])[] = [
  ["accentText", "accent"],
  ["text", "card"],
  ["heading", "card"],
  ["muted", "card"],
  ["muted", "page"],
  ["link", "card"],
  ["heading", "inset"],
  ["text", "inset"],
  ["muted", "inset"],
  ["highlightText", "highlight"],
];

/** Pairs that only an open layout draws: with no card, body text sits on the page. */
const OPEN_CONTRAST_PAIRS: typeof CONTRAST_PAIRS = [
  ["text", "page"],
  ["heading", "page"],
  ["link", "page"],
];

/** Colours that take another colour's value until a brand sets them. */
const FOLLOWS: readonly (readonly [keyof EmailColors, keyof EmailColors])[] = [
  ["buttonBorder", "accent"],
  ["highlight", "inset"],
  ["highlightText", "heading"],
  ["rule", "insetBorder"],
];

const COLOR_KEYS: readonly (keyof EmailColors)[] = [
  "page",
  "card",
  "border",
  "heading",
  "text",
  "muted",
  "accent",
  "accentText",
  "link",
  "inset",
  "insetBorder",
  "buttonBorder",
  "highlight",
  "highlightText",
  "rule",
];

const HEX_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** `#abc` or `#aabbcc` to `#AABBCC`; throws on anything else. */
export function normalizeHex(value: string, field: string, context = "defineEmailBrand"): string {
  if (typeof value !== "string" || !HEX_PATTERN.test(value)) {
    throw new Error(`${context}: ${field} must be a #rgb or #rrggbb colour, got ${JSON.stringify(value)}`);
  }
  const hex = value.slice(1);
  const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex;
  return `#${full.toUpperCase()}`;
}

function channels(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** WCAG 2 relative luminance of a `#RRGGBB` colour. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two `#RRGGBB` colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** White or black, whichever a reader can read on `color`: white at 4.5:1 or more, else black, which then has at least that. */
export function readableInk(color: string): string {
  return contrastRatio("#FFFFFF", color) >= MIN_CONTRAST ? "#FFFFFF" : "#000000";
}

/** `amount` of `top` over `bottom`, mixed per channel in sRGB. */
function mix(top: string, bottom: string, amount: number): string {
  const a = channels(top);
  const b = channels(bottom);
  const out = a.map((channel, index) => Math.round(channel * amount + (b[index] as number) * (1 - amount)));
  return `#${out.map((channel) => channel.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/**
 * A callout's tint, border and text for one scheme. The tint starts at 10% of the
 * tone (16% in dark) over the card and steps back toward the card until `heading`
 * and `link` on it read at 4.5:1, which always ends because both are checked on `card`.
 */
function deriveCallouts(scheme: EmailScheme, colors: EmailColors): Record<CalloutTone, CalloutColors> {
  const bases: Record<CalloutTone, string> = { info: colors.link, ...TONE_BASES[scheme] };
  const start = scheme === "light" ? 0.1 : 0.16;
  const out = {} as Record<CalloutTone, CalloutColors>;
  for (const tone of CALLOUT_TONES) {
    const base = bases[tone];
    let amount = start;
    let background = mix(base, colors.card, amount);
    while (amount > 0 && [colors.heading, colors.link].some((color) => contrastRatio(color, background) < MIN_CONTRAST)) {
      amount = Math.max(0, amount - 0.02);
      background = mix(base, colors.card, amount);
    }
    out[tone] = { background, border: mix(base, colors.card, scheme === "light" ? 0.4 : 0.45), text: colors.heading };
  }
  return out;
}

const FONT_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,63}$/;

const GENERIC_FAMILIES = ["serif", "sans-serif", "monospace"];
/** A list may also name the system faces that start with a hyphen (`-apple-system`). */
const LISTED_FONT_PATTERN = /^-?[A-Za-z0-9][A-Za-z0-9 _-]{0,63}$/;

function quoteFamily(name: string): string {
  return /^-?[A-Za-z][A-Za-z0-9-]*$/.test(name) ? name : `'${name}'`;
}

function fontStack(name: EmailFontInput | undefined, fallback: string, field: string): string {
  if (name === undefined) return fallback;
  if (typeof name !== "string") {
    const names = Array.isArray(name) ? name.map((family: unknown) => (typeof family === "string" ? family.trim() : "")) : [];
    if (names.length === 0 || !names.every((family) => LISTED_FONT_PATTERN.test(family))) {
      throw new Error(`defineEmailBrand: fonts.${field} must list family names (letters, digits, spaces, hyphens), got ${JSON.stringify(name)}`);
    }
    if (!GENERIC_FAMILIES.includes(names[names.length - 1] as string)) {
      throw new Error(`defineEmailBrand: fonts.${field} must end in ${GENERIC_FAMILIES.join(", ")}, so a reader without the others still gets the right kind of face`);
    }
    return names.map(quoteFamily).join(",");
  }
  const trimmed = name.trim();
  if (!FONT_NAME_PATTERN.test(trimmed)) {
    throw new Error(
      `defineEmailBrand: fonts.${field} must be one family name (letters, digits, spaces, hyphens), got ${JSON.stringify(name)}`,
    );
  }
  return `${quoteFamily(trimmed)},${fallback}`;
}

/** A corner in px, rounded. */
function corner(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 40) {
    throw new Error(`defineEmailBrand: ${field} must be from 0 to 40 px, got ${JSON.stringify(value)}`);
  }
  return Math.round(value);
}

function oneOf<T extends string>(value: T | undefined, allowed: readonly T[], field: string): T {
  if (value === undefined) return allowed[0] as T;
  if (!allowed.includes(value)) {
    throw new Error(`defineEmailBrand: ${field} must be ${allowed.map((item) => `"${item}"`).join(" or ")}, got ${JSON.stringify(value)}`);
  }
  return value;
}

function positiveInteger(value: number, field: string, max: number, why = ""): number {
  if (!Number.isInteger(value) || value <= 0 || value > max) {
    throw new Error(`defineEmailBrand: ${field} must be a whole number of px from 1 to ${max}${why}, got ${JSON.stringify(value)}`);
  }
  return value;
}

function optionalLine(value: string | undefined, field: string): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  assertPlainLine(trimmed, `defineEmailBrand: ${field}`);
  return trimmed;
}

/** Validates a brand and fills its defaults. Throws with the field named. */
export function defineEmailBrand(input: EmailBrandInput): EmailBrand {
  if (!input || typeof input !== "object") throw new Error("defineEmailBrand: expected a brand object");

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) throw new Error("defineEmailBrand: name is empty");
  assertPlainLine(name, "defineEmailBrand: name");

  const url = assertHttpsUrl(input.url, "defineEmailBrand: url").replace(/\/+$/, "");

  const scheme = oneOf(input.scheme, ["auto", "dark"], "scheme");
  const layout = oneOf<EmailLayout>(input.layout, ["card", "open"], "layout");
  const codeLook = oneOf<EmailCodeLook>(input.codeLook, ["box", "line", "highlight"], "codeLook");
  if (scheme === "dark" && input.colors?.light) {
    throw new Error('defineEmailBrand: scheme "dark" sends colors.dark to every reader; remove colors.light');
  }

  const colors = { light: { ...DEFAULT_EMAIL_COLORS.light }, dark: { ...DEFAULT_EMAIL_COLORS.dark } };
  for (const side of ["light", "dark"] as const) {
    const overrides = input.colors?.[side] ?? {};
    for (const key of Object.keys(overrides) as (keyof EmailColors)[]) {
      if (!COLOR_KEYS.includes(key)) throw new Error(`defineEmailBrand: colors.${side}.${String(key)} is not an email colour`);
      const value = overrides[key];
      if (value === undefined) continue;
      colors[side][key] = normalizeHex(value, `colors.${side}.${key}`);
    }
    const c = colors[side];
    for (const [key, source] of FOLLOWS) {
      if (overrides[key] === undefined) c[key] = c[source];
    }
    for (const [fg, bg] of layout === "open" ? [...CONTRAST_PAIRS, ...OPEN_CONTRAST_PAIRS] : CONTRAST_PAIRS) {
      const ratio = contrastRatio(c[fg], c[bg]);
      if (ratio < MIN_CONTRAST) {
        throw new Error(
          `defineEmailBrand: colors.${side}.${fg} (${c[fg]}) on colors.${side}.${bg} (${c[bg]}) is ${ratio.toFixed(2)}:1; email text needs ${MIN_CONTRAST}:1`,
        );
      }
    }
  }

  if (scheme === "dark") colors.light = { ...colors.dark };

  let logo: EmailBrand["logo"];
  if (input.logo) {
    logo = {
      url: assertHttpsUrl(input.logo.url, "defineEmailBrand: logo.url"),
      width: positiveInteger(input.logo.width, "logo.width", MAX_LOGO_WIDTH, " (the card's width)"),
      height: positiveInteger(input.logo.height, "logo.height", 600),
      alt: optionalLine(input.logo.alt, "logo.alt") ?? name,
    };
    if (input.logo.darkUrl !== undefined) logo.darkUrl = assertHttpsUrl(input.logo.darkUrl, "defineEmailBrand: logo.darkUrl");
    if (scheme === "dark" && logo.darkUrl) {
      logo.url = logo.darkUrl;
      delete logo.darkUrl;
    }
  }

  const corners = typeof input.radius === "object" && input.radius !== null ? input.radius : { card: input.radius };
  const card = corner(corners.card ?? 14, typeof input.radius === "object" ? "radius.card" : "radius");
  const radius = {
    card,
    inset: corners.inset === undefined ? Math.round((card * 6) / 7) : corner(corners.inset, "radius.inset"),
    button: corners.button === undefined ? Math.round((card * 5) / 7) : corner(corners.button, "radius.button"),
  };

  let support: EmailBrand["support"];
  if (input.support) {
    support = {};
    if (input.support.email !== undefined && input.support.email.trim() !== "") {
      support.email = assertEmailAddress(input.support.email, "defineEmailBrand: support.email");
    }
    if (input.support.url !== undefined && input.support.url.trim() !== "") {
      support.url = assertHttpsUrl(input.support.url, "defineEmailBrand: support.url");
    }
    if (!support.email && !support.url) support = undefined;
  }

  let from: EmailBrand["from"];
  if (input.from) {
    from = {
      name: optionalLine(input.from.name, "from.name") ?? name,
      email: assertEmailAddress(input.from.email, "defineEmailBrand: from.email"),
    };
  }

  const replyTo =
    input.replyTo !== undefined && input.replyTo.trim() !== ""
      ? assertEmailAddress(input.replyTo, "defineEmailBrand: replyTo")
      : support?.email;

  const brand: EmailBrand = {
    name,
    url,
    colors,
    scheme,
    layout,
    codeLook,
    callouts: { light: deriveCallouts(scheme === "dark" ? "dark" : "light", colors.light), dark: deriveCallouts("dark", colors.dark) },
    fonts: {
      sans: fontStack(input.fonts?.sans, SANS_FALLBACK, "sans"),
      heading: fontStack(input.fonts?.heading ?? input.fonts?.sans, SANS_FALLBACK, "heading"),
      mono: fontStack(input.fonts?.mono, MONO_FALLBACK, "mono"),
    },
    radius,
  };
  if (logo) brand.logo = logo;
  if (from) brand.from = from;
  if (replyTo) brand.replyTo = replyTo;
  if (support) brand.support = support;
  const legalName = optionalLine(input.legalName, "legalName");
  if (legalName) brand.legalName = legalName;
  const address = optionalLine(input.address, "address");
  if (address) brand.address = address;
  return brand;
}
