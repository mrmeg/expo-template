/**
 * Color math for the places that adjust a color until it reads: the ink of a
 * `tinted` Badge, a toggle's label, the toast's status glyph, the soft focus halo. Internal (the
 * exports map blocks it). It works on literal colors, so resolve a web
 * `var(--c-*)` with `resolveRawColor` first.
 */

export type Rgb = [number, number, number];

/** The WCAG floor for a part of the UI that carries meaning (1.4.11). */
export const MIN_GRAPHIC_CONTRAST = 3;

/** The WCAG floor for text of normal size (1.4.3). */
export const MIN_TEXT_CONTRAST = 4.5;

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

/**
 * Hex or `rgb()` / `rgba()` (alpha dropped); `null` for anything else. That
 * includes what is not a string: an override may be `undefined`, or a
 * `PlatformColor`, whatever its type says.
 */
export function parseRgb(color: unknown): Rgb | null {
  if (typeof color !== "string") return null;
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(color);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  let hex = color.trim().replace(/^#/, "");
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

export function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/**
 * `from` moved `amount` (0-1) of the way to `to`, rounded to whole channels so
 * the contrast is checked on the color that is drawn. Also what `to` looks
 * like at that alpha over `from`.
 */
export function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return [0, 1, 2].map((i) => Math.round(from[i] + (to[i] - from[i]) * amount)) as Rgb;
}

/** WCAG relative luminance, 0 to 1. */
export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * `color` moved toward `toward` in 5% steps until it reaches `min` on
 * `surface`, which keeps its hue as far as it can: `color` itself when it
 * already does, `null` when not even `toward` gets there.
 */
export function shiftToContrast(color: Rgb, toward: Rgb, surface: Rgb, min: number): Rgb | null {
  for (let step = 0; step <= 20; step += 1) {
    const shifted = mix(color, toward, step / 20);
    if (contrastRatio(shifted, surface) >= min) return shifted;
  }
  return null;
}

/** Black or white, whichever reads better on `surface`: always 4.5:1 or more. */
export function blackOrWhite(surface: Rgb): Rgb {
  return contrastRatio(BLACK, surface) >= contrastRatio(WHITE, surface) ? BLACK : WHITE;
}

/**
 * `color` as text that reads on every one of `surfaces`: itself when it does,
 * else moved toward `toward` as little as that takes, else black, white or, for
 * surfaces that need both, the grey that reads best on all of them.
 */
export function textInk(color: Rgb, toward: Rgb, surfaces: Rgb[]): Rgb {
  const lowest = (ink: Rgb) => Math.min(...surfaces.map((surface) => contrastRatio(ink, surface)));
  for (let step = 0; step <= 20; step += 1) {
    const ink = mix(color, toward, step / 20);
    if (lowest(ink) >= MIN_TEXT_CONTRAST) return ink;
  }
  const best = lowest(BLACK) >= lowest(WHITE) ? BLACK : WHITE;
  if (lowest(best) >= MIN_TEXT_CONTRAST) return best;
  // Surfaces so far apart that one needs dark ink and another light: a grey between.
  return Array.from({ length: 256 }, (_, v): Rgb => [v, v, v]).reduce((a, b) => (lowest(b) > lowest(a) ? b : a), best);
}
