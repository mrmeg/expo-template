/**
 * The color of the main button, worked out for both themes.
 *
 * `bun run init --primary "#8A3B12"` writes the result into
 * `shared/config/brandTheme.ts`. It runs here and not in the app, so no color
 * math ships to a visitor.
 */

/** The page behind the button in each theme (`background` in the kit's palette). */
const PAGE = { light: "#FFFFFF", dark: "#0A0A0A" } as const;
/** Where a link is hardest to read: a card, which in dark is lighter than the page. */
const CARD = { light: "#FFFFFF", dark: "#171717" } as const;
const INK = { onDark: "#FFFFFF", onLight: "#171717" } as const;
/** WCAG AA: text, and the edge of a control. */
const TEXT_CONTRAST = 4.5;
const EDGE_CONTRAST = 3;

type Rgb = [number, number, number];

export interface BrandScheme {
  primary: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  link: string;
}

/** `#abc`, `abc123` or `#ABC123` as `#ABC123`; `null` for anything else. */
export function parseHexColor(input: string): string | null {
  const digits = input.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(digits)) {
    return `#${[...digits].map((digit) => digit + digit).join("")}`.toUpperCase();
  }
  return /^[0-9a-f]{6}$/i.test(digits) ? `#${digits.toUpperCase()}` : null;
}

function toRgb(hex: string): Rgb {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)) as Rgb;
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** `color` moved toward `toward` in 2% steps, no further than it takes to reach `ratio` on `surface`. */
function until(color: string, toward: string, surface: string, ratio: number): string {
  const from = toRgb(color);
  const to = toRgb(toward);
  for (let step = 0; step <= 50; step += 1) {
    const mixed = toHex(from.map((channel, i) => channel + (to[i] - channel) * (step / 50)) as Rgb);
    if (contrastRatio(mixed, surface) >= ratio) return mixed;
  }
  return toward;
}

/** White where it reads on `fill`, the kit's near-black where it does not. */
function inkOn(fill: string): string {
  if (contrastRatio(INK.onDark, fill) >= TEXT_CONTRAST) return INK.onDark;
  return contrastRatio(INK.onLight, fill) >= TEXT_CONTRAST ? INK.onLight : "#000000";
}

export function deriveBrandColors(primary: string): { light: BrandScheme; dark: BrandScheme } {
  const scheme = (page: string, card: string, away: string): BrandScheme => {
    // The fill keeps the color as given unless the button would melt into the page.
    const fill = until(primary, away, page, EDGE_CONTRAST);
    const ink = inkOn(fill);
    return {
      primary: fill,
      primaryForeground: ink,
      accent: fill,
      accentForeground: ink,
      link: until(primary, away, card, TEXT_CONTRAST),
    };
  };
  return { light: scheme(PAGE.light, CARD.light, "#000000"), dark: scheme(PAGE.dark, CARD.dark, "#FFFFFF") };
}

/** `shared/config/brandTheme.ts` with the colors in place of the empty default. */
export function writeBrandColors(source: string, primary: string): string {
  const declaration = /export const brandColors: ColorOverrides = \{[\s\S]*?\n?\};/;
  if (!declaration.test(source)) throw new Error("shared/config/brandTheme.ts has no `brandColors` to fill in.");
  const { light, dark } = deriveBrandColors(primary);
  const block = (name: string, scheme: BrandScheme) =>
    [
      `  ${name}: {`,
      ...Object.entries(scheme).map(([token, value]) => `    ${token}: "${value}",`),
      "  },",
    ].join("\n");
  return source.replace(
    declaration,
    ["export const brandColors: ColorOverrides = {", block("light", light), block("dark", dark), "};"].join("\n"),
  );
}
