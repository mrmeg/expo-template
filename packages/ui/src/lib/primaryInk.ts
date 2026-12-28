/**
 * The label colors of a control that is drawn in the app's `primary`, which can
 * be any opaque hex or `rgb()` color: another kind is returned as it is, and an
 * alpha is not taken into account. Internal (the exports map blocks it).
 *
 * On web an app's own color is a literal for one scheme (`setColors`), and so is a
 * shade of it: server HTML made without a scheme hint shows the light one until
 * hydration, as a filled button does.
 */
import { resolveRawColor, type ResolvedContrast, type Theme } from "../constants/colors";
import { blackOrWhite, contrastRatio, MIN_TEXT_CONTRAST, mix, parseRgb, textInk, toHex } from "./colorContrast";

interface InkTheme {
  theme: Theme;
  scheme: "light" | "dark";
  contrast: ResolvedContrast;
}

/**
 * `primary` as a label on the page, a card or a popover, each under `tint` of
 * `primary` itself. The token as it is when it reads at 4.5:1 on all three,
 * else a shade of it that does. A theme whose page is near white and whose card is
 * near black may have no such color: it gets the grey that reads best (4.49:1 at
 * `#FBFBFB` and black).
 */
export function primaryLabel({ theme, scheme, contrast }: InkTheme, tint = 0): string {
  const { primary, foreground, background, card, popover } = theme.colors;
  const raw = (color: string) => parseRgb(resolveRawColor(color, scheme, contrast));
  const brand = raw(primary);
  const toward = raw(foreground);
  if (!brand || !toward) return primary;
  const surfaces = [background, card, popover]
    .map(raw)
    .filter((surface) => surface !== null)
    .map((surface) => mix(surface, brand, tint));
  const ink = textInk(brand, toward, surfaces);
  // The token itself, so on web it stays the CSS variable.
  return toHex(ink) === toHex(brand) ? primary : toHex(ink);
}

/** `ink`, or black or white when `ink` does not read at 4.5:1 on a `primary` fill. */
export function onPrimaryLabel({ theme, scheme, contrast }: InkTheme, ink: string): string {
  const raw = (color: string) => parseRgb(resolveRawColor(color, scheme, contrast));
  const fill = raw(theme.colors.primary);
  const label = raw(ink);
  if (!fill || !label || contrastRatio(label, fill) >= MIN_TEXT_CONTRAST) return ink;
  return toHex(blackOrWhite(fill));
}
