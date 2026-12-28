/** The measurements one render uses, from the brand's tokens, and the pieces every part of the HTML shares. */
import type { Inline } from "../blocks";
import { contrastRatio, MIN_CONTRAST, readableInk, type EmailBrand, type EmailColors, type EmailSpacing } from "../brand";
import { escapeHtml } from "../validate";
import type { EmailMode } from "./types";

/** The product card's widest column. */
export const CARD_WIDTH = 520;
export const LETTER_WIDTH = 560;
/** Between a code's characters; the left padding takes as much again, so it stays centred. */
export const CODE_TRACKING = 8;

export interface ButtonColors {
  fill: string;
  label: string;
  edge: string;
}

/** Below this against the page, a fill can't be told from it. */
const MIN_FILL_CONTRAST = 1.5;

/** The sender's colour as a fill with its ink, or the brand's button colours where it would vanish into the page. */
export function senderFill(color: string, colors: EmailColors, surface: string): ButtonColors {
  if (contrastRatio(color, surface) < MIN_FILL_CONTRAST) return { fill: colors.accent, label: colors.accentText, edge: colors.accent };
  return { fill: color, label: readableInk(color), edge: color };
}

export interface Theme {
  brand: EmailBrand;
  light: EmailColors;
  mode: EmailMode;
  /** No card: the brand's `open` layout. */
  open: boolean;
  /** The button's fill, label and edge, per scheme: the brand's, or the sender's. */
  button: { light: ButtonColors; dark: ButtonColors };
  /** The sender's name and the band it sits on, per scheme. */
  sender?: { name: string; light: ButtonColors; dark: ButtonColors };
  /** The side a line starts on, and the side it ends on: swapped under `dir="rtl"`. */
  start: "left" | "right";
  end: "left" | "right";
  /** px of content inside the card or letter column. */
  contentWidth: number;
  body: TextStep;
  /** ` ses:no-track`, or nothing. */
  noTrack: string;
  space: EmailSpacing;
  type: { title: TextStep; section: TextStep; details: TextStep; small: TextStep; caption: TextStep; label: TextStep };
}

export interface TextStep {
  size: number;
  line: number;
}

/** The type steps of one mode, from the brand's scale. A letter reads a size up, and its title a size down. */
export function typeSteps(brand: EmailBrand, letter: boolean, open: boolean): Pick<Theme, "body" | "type"> {
  const { xl, lg, body, base } = brand.fontSizes;
  const step = (size: number, leading: number): TextStep => ({ size, line: Math.round(size * leading) });
  const bodySize = body + (letter ? 1 : 0);
  return {
    body: step(bodySize, 1.6),
    type: {
      title: letter ? step(Math.max(bodySize, xl - 2), 1.4) : open ? step(Math.round(xl * 1.27), 1.21) : step(xl, 1.27),
      section: step(lg, 1.45),
      details: letter ? step(base + 1, 1.47) : step(base, 1.43),
      small: step(base, 1.5),
      caption: step(base, 1.43),
      label: step(base, 1.43),
    },
  };
}

/** The code in the `line` and `highlight` looks. */
export function codeLine(brand: EmailBrand): TextStep {
  const size = Math.round(brand.fontSizes.body * 2.9);
  return { size, line: Math.round(size * 1.18) };
}

/** A button is at least this tall, whatever the spacing. */
export const TOUCH_TARGET = 44;
export const BUTTON_LINE = 20;

export function buttonPadding(space: EmailSpacing): number {
  return Math.max(space.smd, Math.ceil((TOUCH_TARGET - BUTTON_LINE) / 2));
}

/** Font, size, leading and colour for a cell or element. */
export function fontStyle(theme: Theme, size: number, line: number, color: string, extra = ""): string {
  return `font-family:${theme.brand.fonts.sans};font-size:${size}px;line-height:${line}px;color:${color};${extra}`;
}

/** `fontStyle` for a `p` or heading, whose default margins some clients keep. */
export function textStyle(theme: Theme, size: number, line: number, color: string, extra = ""): string {
  return `margin:0;${fontStyle(theme, size, line, color, extra)}`;
}

export function linkHtml(label: string, url: string, className: string, color: string, noTrack: string): string {
  return `<a href="${escapeHtml(url)}"${noTrack} target="_blank" class="${className}" style="color:${color};text-decoration:underline;">${escapeHtml(label)}</a>`;
}

export function inlineHtml(content: readonly Inline[], theme: Theme, linkClass = "em-a", linkColor = theme.light.link): string {
  return content
    .map((item) => {
      if (typeof item === "string") return escapeHtml(item);
      if (item.kind === "bold") {
        return `<strong class="em-h" style="font-weight:600;color:${theme.light.heading};">${escapeHtml(item.text)}</strong>`;
      }
      return linkHtml(item.label, item.url, linkClass, linkColor, theme.noTrack);
    })
    .join("");
}

/** A full-width presentation table around one cell. */
export function box(cellAttributes: string, inner: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td ${cellAttributes}>${inner}</td></tr></table>`;
}

/** The product name sits on the page, not the card: the heading colour where it reads there, else `muted`, which always does. */
export function onPage(colors: EmailColors): string {
  return contrastRatio(colors.heading, colors.page) >= MIN_CONTRAST ? colors.heading : colors.muted;
}
