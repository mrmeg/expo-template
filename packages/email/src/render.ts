/**
 * `renderEmail`: blocks and a brand in, subject, HTML, plain text and headers out.
 *
 * The HTML is built for mail clients, not browsers: nested `role="presentation"`
 * tables, every style inline as the light baseline, and two `<style>` blocks that
 * only add the phone-width rules and then a `prefers-color-scheme: dark` layer
 * (a client that drops one block keeps the other). No scripts, no external CSS,
 * no web fonts (the brand's family is named first and system faces follow), and
 * for Outlook on Windows an MSO-only fixed-width wrapper that keeps the column and
 * the 96 DPI setting that keeps images at their size. The plain-text part carries
 * the same words and every URL.
 */
import type { CalloutTone, EmailBrand, EmailColors } from "./brand";
import { CALLOUT_TONES, contrastRatio, normalizeHex, readableInk } from "./brand";
import type { Block, DetailsBlock, Inline, RuledBlock } from "./blocks";
import {
  assertEmailAddress,
  assertHttpsUrl,
  assertPlainLine,
  escapeHtml,
  hasUnresolvedPlaceholder,
  type UrlRules,
} from "./validate";

export type EmailMode = "product" | "letter";
export type EmailKind = "transactional" | "bulk";

export interface EmailUnsubscribe {
  /** One-click unsubscribe endpoint; it must accept a POST (RFC 8058). */
  url: string;
  /** A page to change which emails they get. */
  preferencesUrl?: string;
  /** An address (or `mailto:` URL) that unsubscribes whoever writes to it. */
  mailto?: string;
}

/** The footer's own words, for translations. `{product}`, `{url}` and `{email}` are filled in. */
export interface FooterCopy {
  sentBy: string;
  supportBoth: string;
  supportUrl: string;
  supportEmail: string;
  unsubscribe: string;
  preferences: string;
}

export const footerCopy: FooterCopy = {
  sentBy: "Sent by {product}",
  supportBoth: "Questions? Visit {url} or write to {email}.",
  supportUrl: "Questions? Visit {url}.",
  supportEmail: "Questions? Write to {email}.",
  unsubscribe: "Unsubscribe",
  preferences: "Email preferences",
};

/** A business the product sends for, such as a shop on a marketplace: its name and colour lead the email. */
export interface EmailSender {
  /** Shown in the header instead of the product, which stays in the footer. */
  name: string;
  /** `#rgb` or `#rrggbb`, any colour: the ink on it is black or white, whichever reads at 4.5:1. */
  color: string;
}

export interface RenderEmailInput {
  brand: EmailBrand;
  /** Product mode only: lead with this business instead of the brand. Set From and Reply-To where you send. */
  sender?: EmailSender;
  /** `product`: logo, one card, footer. `letter`: no card, reading-size text, as from a person. */
  mode: EmailMode;
  /** `bulk` needs `unsubscribe.url` and `brand.address`. */
  kind: EmailKind;
  /** Plain text, at most 140 characters. */
  subject: string;
  /** The inbox preview line, hidden in the body. */
  preheader: string;
  blocks: readonly Block[];
  unsubscribe?: EmailUnsubscribe;
  /** Why they got this email, one sentence, shown in the footer. */
  footerNote?: string;
  /** `lang` on `<html>`; default `en`. */
  lang?: string;
  /** Text direction on `<html>`; default `rtl` when `lang` is Arabic, Hebrew, Persian or Urdu, else `ltr`. */
  dir?: "ltr" | "rtl";
  /** Override the footer's words (translations). */
  footerCopy?: Partial<FooterCopy>;
  /** Permit `http://localhost` links and images, for local development only. */
  allowInsecureUrls?: boolean;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
  /** `List-Unsubscribe` and `List-Unsubscribe-Post` when `unsubscribe` is set. */
  headers: Record<string, string>;
  /** `"Name" <email>` from `brand.from`. */
  from: string | undefined;
  replyTo: string | undefined;
}

/** Cognito's limit, and a good one for every inbox. */
export const MAX_SUBJECT_LENGTH = 140;
/** Gmail clips a message at about 102 KB of HTML; stay under this. */
export const MAX_HTML_BYTES = 100_000;

/** The product card's widest column. */
const CARD_WIDTH = 520;
const CARD_PADDING = 32;
const LETTER_WIDTH = 560;
const LANG_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;
/** Languages written right to left, by primary subtag. */
const RTL_LANGUAGES = new Set(["ar", "he", "fa", "ur"]);

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function checkPlaceholders(value: string, where: string): void {
  if (hasUnresolvedPlaceholder(value)) {
    throw new Error(`renderEmail: ${where} contains an unresolved "{{": ${JSON.stringify(value)}`);
  }
}

function checkString(value: unknown, where: string, placeholders = true): string {
  if (typeof value !== "string") throw new Error(`renderEmail: ${where} must be a string`);
  if (placeholders) checkPlaceholders(value, where);
  return value;
}

/**
 * `mailto:` links pass when the address is valid; everything else must be absolute
 * https. Returns the trimmed, checked value, which is what the email writes.
 */
function checkHref(value: unknown, where: string, rules: UrlRules): string {
  const url = checkString(value, where);
  const trimmed = url.trim();
  if (/^mailto:/i.test(trimmed)) {
    const address = trimmed.slice("mailto:".length).split("?")[0] ?? "";
    assertEmailAddress(decodeMailtoAddress(address), `renderEmail: ${where}`);
    if (/["<>\s]/.test(trimmed)) throw new Error(`renderEmail: ${where} must be a plain mailto: link, got ${JSON.stringify(url)}`);
    return trimmed;
  }
  return assertHttpsUrl(url, `renderEmail: ${where}`, rules);
}

function decodeMailtoAddress(address: string): string {
  return address.replace(/%40/gi, "@");
}

/** Checks inline content; returns a copy with every link URL as it was checked. */
function checkInline(content: readonly Inline[], where: string, rules: UrlRules): Inline[] {
  if (!Array.isArray(content)) throw new Error(`renderEmail: ${where} must be inline content`);
  return content.map((item, index) => {
    const at = `${where}[${index}]`;
    if (typeof item === "string") {
      checkPlaceholders(item, at);
      return item;
    }
    if (item && item.kind === "bold") {
      checkString(item.text, `${at} (bold).text`);
      return item;
    }
    if (item && item.kind === "link") {
      checkString(item.label, `${at} (link).label`);
      return { ...item, url: checkHref(item.url, `${at} (link).url`, rules) };
    }
    throw new Error(`renderEmail: ${at} is not a string, bold() or link()`);
  });
}

/** Checks one block; returns a copy with every URL as it was checked, so the email writes that value. */
function checkBlock(block: Block, index: number, rules: UrlRules): Block {
  const where = `blocks[${index}] (${block?.kind ?? "unknown"})`;
  switch (block?.kind) {
    case "heading":
      checkString(block.text, `${where}.text`);
      return block;
    case "paragraph":
    case "finePrint":
      return { ...block, content: checkInline(block.content, `${where}.content`, rules) };
    case "callout":
      if (!CALLOUT_TONES.includes(block.tone)) {
        throw new Error(`renderEmail: ${where}.tone must be one of ${CALLOUT_TONES.join(", ")}, got ${JSON.stringify(block.tone)}`);
      }
      return { ...block, content: checkInline(block.content, `${where}.content`, rules) };
    case "list":
      return { ...block, items: block.items.map((item, itemIndex) => checkInline(item, `${where}.items[${itemIndex}]`, rules)) };
    case "divider":
      return block;
    case "button": {
      checkString(block.label, `${where}.label`);
      const url = checkHref(block.url, `${where}.url`, rules);
      if (/^mailto:/i.test(url)) throw new Error(`renderEmail: ${where}.url must be an absolute https URL, got ${JSON.stringify(block.url)}`);
      return { ...block, url };
    }
    case "code":
      checkString(block.value, `${where}.value`);
      if (block.value.trim() === "") throw new Error(`renderEmail: ${where}.value is empty`);
      return block;
    case "details":
      if (!Array.isArray(block.rows)) throw new Error(`renderEmail: ${where}.rows must be an array`);
      block.rows.forEach((row, rowIndex) => {
        checkString(row.label, `${where}.rows[${rowIndex}].label`);
        checkString(row.value, `${where}.rows[${rowIndex}].value`);
        if (row.quantity !== undefined) checkString(String(row.quantity), `${where}.rows[${rowIndex}].quantity`);
      });
      if (block.total) {
        checkString(block.total.label, `${where}.total.label`);
        checkString(block.total.value, `${where}.total.value`);
      }
      return block;
    case "ruled":
      if (!Array.isArray(block.rows) || block.rows.length === 0) throw new Error(`renderEmail: ${where}.rows needs at least one row`);
      block.rows.forEach((cells, rowIndex) => {
        if (!Array.isArray(cells) || cells.length < 1 || cells.length > 2) {
          throw new Error(`renderEmail: ${where}.rows[${rowIndex}] must hold one or two cells; three do not fit a phone`);
        }
        cells.forEach((cell, cellIndex) => {
          const at = `${where}.rows[${rowIndex}][${cellIndex}]`;
          checkString(cell?.label, `${at}.label`);
          checkString(cell.value, `${at}.value`);
          if (cell.note !== undefined) checkString(cell.note, `${at}.note`);
        });
      });
      return block;
    case "quote":
      // Someone else's words: a visitor may well type "{{", so only the type is checked.
      checkString(block.text, `${where}.text`, false);
      if (block.cite !== undefined) checkString(block.cite, `${where}.cite`, false);
      return block;
    case "image": {
      const url = assertHttpsUrl(checkString(block.url, `${where}.url`), `renderEmail: ${where}.url`, rules);
      checkString(block.alt, `${where}.alt`);
      for (const field of ["width", "height"] as const) {
        const value = block[field];
        if (!Number.isInteger(value) || value <= 0) {
          throw new Error(`renderEmail: ${where}.${field} must be a whole number of px, got ${JSON.stringify(value)}`);
        }
      }
      return { ...block, url };
    }
    case "signature":
      checkString(block.name, `${where}.name`);
      if (block.role !== undefined) checkString(block.role, `${where}.role`);
      return block;
    case "trustedHtml":
      checkString(block.html, `${where}.html`);
      checkString(block.text, `${where}.text`);
      if (/<\s*(script|link|style|iframe|object|embed|form)\b/i.test(block.html)) {
        throw new Error(`renderEmail: ${where}.html may not contain <script>, <link>, <style>, <iframe>, <object>, <embed> or <form>`);
      }
      return block;
    default:
      throw new Error(`renderEmail: ${where} is not a block; build blocks with the functions in @mrmeg/email`);
  }
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

interface ButtonColors {
  fill: string;
  label: string;
  edge: string;
}

/** Below this against the page, a fill can't be told from it. */
const MIN_FILL_CONTRAST = 1.5;

/** The sender's colour as a fill with its ink, or the brand's button colours where it would vanish into the page. */
function senderFill(color: string, colors: EmailColors, surface: string): ButtonColors {
  if (contrastRatio(color, surface) < MIN_FILL_CONTRAST) return { fill: colors.accent, label: colors.accentText, edge: colors.accent };
  return { fill: color, label: readableInk(color), edge: color };
}

interface Theme {
  brand: EmailBrand;
  light: EmailColors;
  mode: EmailMode;
  /** No card: the brand's `open` layout. */
  open: boolean;
  /** The button's fill, label and edge, per scheme: the brand's, or the sender's. */
  button: { light: ButtonColors; dark: ButtonColors };
  /** The side a line starts on, and the side it ends on: swapped under `dir="rtl"`. */
  start: "left" | "right";
  end: "left" | "right";
  /** px of content inside the card or letter column. */
  contentWidth: number;
  body: { size: number; line: number };
}

/** Font, size, leading and colour for a cell or element. */
function fontStyle(theme: Theme, size: number, line: number, color: string, extra = ""): string {
  return `font-family:${theme.brand.fonts.sans};font-size:${size}px;line-height:${line}px;color:${color};${extra}`;
}

/** `fontStyle` for a `p` or heading, whose default margins some clients keep. */
function textStyle(theme: Theme, size: number, line: number, color: string, extra = ""): string {
  return `margin:0;${fontStyle(theme, size, line, color, extra)}`;
}

function linkHtml(label: string, url: string, className: string, color: string): string {
  return `<a href="${escapeHtml(url)}" target="_blank" class="${className}" style="color:${color};text-decoration:underline;">${escapeHtml(label)}</a>`;
}

function inlineHtml(content: readonly Inline[], theme: Theme, linkClass = "em-a", linkColor = theme.light.link): string {
  return content
    .map((item) => {
      if (typeof item === "string") return escapeHtml(item);
      if (item.kind === "bold") {
        return `<strong class="em-h" style="font-weight:600;color:${theme.light.heading};">${escapeHtml(item.text)}</strong>`;
      }
      return linkHtml(item.label, item.url, linkClass, linkColor);
    })
    .join("");
}

function inlineText(content: readonly Inline[]): string {
  return content
    .map((item) => {
      if (typeof item === "string") return item;
      if (item.kind === "bold") return item.text;
      return linkText(item.label, item.url);
    })
    .join("");
}

function linkText(label: string, url: string): string {
  const shown = url.replace(/^mailto:/i, "");
  return label.trim() === shown || label.trim() === url ? shown : `${label}: ${shown}`;
}

/** A full-width presentation table around one cell. */
function box(cellAttributes: string, inner: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td ${cellAttributes}>${inner}</td></tr></table>`;
}

// ---------------------------------------------------------------------------
// Blocks to HTML
// ---------------------------------------------------------------------------

function detailsHtml(block: DetailsBlock, theme: Theme): string {
  const c = theme.light;
  const hasQuantity = block.rows.some((row) => row.quantity !== undefined && String(row.quantity) !== "");
  const size = theme.mode === "letter" ? 15 : 14;
  const line = theme.mode === "letter" ? 22 : 20;
  const rowLine = theme.open ? c.border : c.insetBorder;
  const cell = (first: boolean) => `padding:10px 0;${first ? "" : `border-top:1px solid ${rowLine};`}`;
  const rowClass = (first: boolean) => (first ? "" : theme.open ? " em-rule" : " em-row");
  const gap = `padding-${theme.end}:12px;`;
  const rows = block.rows.map((row, index) => {
    const first = index === 0;
    const quantity =
      row.quantity !== undefined && String(row.quantity) !== "" ? `&times;&nbsp;${escapeHtml(String(row.quantity))}` : "";
    return [
      "<tr>",
      `<td class="em-t${rowClass(first)}" valign="top" style="${cell(first)}${gap}${fontStyle(theme, size, line, c.text)}">${escapeHtml(row.label)}</td>`,
      hasQuantity
        ? `<td class="em-m${rowClass(first)}" valign="top" align="${theme.end}" style="${cell(first)}${gap}white-space:nowrap;${fontStyle(theme, size, line, c.muted)}">${quantity}</td>`
        : "",
      `<td class="em-h${rowClass(first)}" valign="top" align="${theme.end}" style="${cell(first)}word-break:break-word;${fontStyle(theme, size, line, c.heading)}">${escapeHtml(row.value)}</td>`,
      "</tr>",
    ].join("");
  });
  if (block.total) {
    const first = block.rows.length === 0;
    const strong = "font-weight:600;";
    rows.push(
      [
        "<tr>",
        `<td class="em-h${rowClass(first)}" valign="top" style="${cell(first)}${gap}${fontStyle(theme, size, line, c.heading, strong)}">${escapeHtml(block.total.label)}</td>`,
        hasQuantity ? `<td${first ? "" : ` class="${rowClass(first).trim()}"`} style="${cell(first)}"></td>` : "",
        `<td class="em-h${rowClass(first)}" valign="top" align="${theme.end}" style="${cell(first)}${fontStyle(theme, size, line, c.heading, strong)}">${escapeHtml(block.total.value)}</td>`,
        "</tr>",
      ].join(""),
    );
  }
  const table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>`;
  // An open layout has no panels: the rows sit on the page.
  if (theme.open) return table;
  return box(
    `class="em-inset" style="padding:4px 16px;background-color:${c.inset};border:1px solid ${c.insetBorder};border-radius:${theme.brand.radius.inset}px;"`,
    table,
  );
}

function ruledHtml(block: RuledBlock, theme: Theme): string {
  const c = theme.light;
  const line = `2px solid ${c.rule}`;
  const rows = block.rows.map((cells, rowIndex) => {
    const last = rowIndex === block.rows.length - 1;
    const tds = cells.map((cell, index) => {
      const second = index === 1;
      const single = cells.length === 1;
      const note =
        cell.note !== undefined && cell.note.trim() !== ""
          ? `<p class="em-m" style="${textStyle(theme, 14, 20, c.muted)}">${escapeHtml(cell.note)}</p>`
          : "";
      const side = second ? `border-${theme.start}:${line};padding-${theme.start}:16px;` : single ? "" : `padding-${theme.end}:12px;`;
      return [
        `<td class="em-line" valign="top" ${single ? 'colspan="2"' : 'width="50%"'} style="padding-top:12px;padding-bottom:12px;border-top:${line};${last ? `border-bottom:${line};` : ""}${side}word-break:break-word;">`,
        `<p class="em-m" style="${textStyle(theme, 14, 20, c.muted)}">${escapeHtml(cell.label)}</p>`,
        `<p class="em-h" style="${textStyle(theme, 18, 26, c.heading, "font-weight:700;")}">${escapeHtml(cell.value)}</p>`,
        note,
        "</td>",
      ].join("");
    });
    return `<tr>${tds.join("")}</tr>`;
  });
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">${rows.join("")}</table>`;
}

function codeHtml(value: string, theme: Theme): string {
  const c = theme.light;
  const { brand } = theme;
  // One text node, no whitespace around it: what mail clients detect and copy.
  const text = escapeHtml(value);
  const select = "-webkit-user-select:all;user-select:all;";
  if (brand.codeLook === "box") {
    return box(
      `class="em-inset em-h em-code" align="center" style="padding:16px 16px 16px 24px;background-color:${c.inset};border:1px solid ${c.insetBorder};border-radius:${brand.radius.inset}px;font-family:${brand.fonts.mono};font-size:30px;line-height:36px;font-weight:700;letter-spacing:8px;color:${c.heading};${select}"`,
      text,
    );
  }
  const type = `font-family:${brand.fonts.mono};font-size:44px;line-height:52px;font-weight:700;letter-spacing:4px;`;
  if (brand.codeLook === "line") {
    return box(`class="em-h em-code-l" align="${theme.start}" style="${type}color:${c.heading};${select}"`, text);
  }
  // The table is as wide as the code, so the mark hugs it.
  return [
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr>`,
    `<td class="em-hl em-code-l" bgcolor="${c.highlight}" style="padding:6px 14px 6px 18px;background-color:${c.highlight};border-radius:${brand.radius.inset}px;${type}color:${c.highlightText};${select}">${text}</td>`,
    `</tr></table>`,
  ].join("");
}

function blockHtml(block: Block, theme: Theme, headingIndex: number): string {
  const c = theme.light;
  const { brand } = theme;
  const letter = theme.mode === "letter";
  switch (block.kind) {
    case "heading": {
      const first = headingIndex === 0;
      const [size, line] = first ? (letter ? [20, 28] : theme.open ? [28, 34] : [22, 28]) : letter ? [17, 26] : [17, 24];
      const tag = first ? "h1" : "h2";
      return `<${tag} class="em-h" style="margin:0;font-family:${brand.fonts.heading};font-size:${size}px;line-height:${line}px;font-weight:600;letter-spacing:-0.01em;color:${c.heading};">${escapeHtml(block.text)}</${tag}>`;
    }
    case "paragraph":
      return `<p class="em-t" style="${textStyle(theme, theme.body.size, theme.body.line, c.text)}">${inlineHtml(block.content, theme)}</p>`;
    case "finePrint":
      return `<p class="em-m" style="${textStyle(theme, 14, 21, c.muted)}">${inlineHtml(block.content, theme, "em-m", c.muted)}</p>`;
    case "callout": {
      const tone = brand.callouts.light[block.tone];
      return box(
        `class="em-co-${block.tone}" style="padding:14px 16px;background-color:${tone.background};border:1px solid ${tone.border};border-radius:${brand.radius.inset}px;"`,
        `<p class="em-h" style="${textStyle(theme, theme.body.size, theme.body.line, tone.text)}">${inlineHtml(block.content, theme)}</p>`,
      );
    }
    case "list": {
      const markerWidth = block.ordered ? 24 : 18;
      const rows = block.items.map((item, index) => {
        const last = index === block.items.length - 1;
        const pad = last ? "0" : "0 0 8px 0";
        const marker = block.ordered ? `${index + 1}.` : "&bull;";
        return `<tr><td class="em-m" valign="top" width="${markerWidth}" style="width:${markerWidth}px;padding:${pad};${fontStyle(theme, theme.body.size, theme.body.line, c.muted)}">${marker}</td><td class="em-t" valign="top" style="padding:${pad};${fontStyle(theme, theme.body.size, theme.body.line, c.text)}">${inlineHtml(item, theme)}</td></tr>`;
      });
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>`;
    }
    case "divider":
      return box(`class="em-rule" style="border-top:1px solid ${c.border};font-size:1px;line-height:1px;height:1px;"`, "&nbsp;");
    case "button": {
      if (letter) {
        return `<p class="em-t" style="${textStyle(theme, theme.body.size, theme.body.line, c.text)}">${linkHtml(block.label, block.url, "em-a", c.link)}</p>`;
      }
      const radius = brand.radius.button;
      const { fill, label, edge } = theme.button.light;
      // The dark layer may draw an edge the light scheme has none of: both keep its width.
      const edged = edge !== fill || theme.button.dark.edge !== theme.button.dark.fill;
      return [
        `<table role="presentation" class="em-btn-wrap" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">`,
        `<tr><td class="em-btn" align="center" bgcolor="${fill}" style="background-color:${fill};${edged ? `border:2px solid ${edge};` : ""}border-radius:${radius}px;mso-padding-alt:12px 24px;">`,
        `<a href="${escapeHtml(block.url)}" target="_blank" class="em-btn-t" style="display:inline-block;padding:12px 24px;font-family:${brand.fonts.sans};font-size:15px;line-height:20px;font-weight:600;color:${label};text-decoration:none;border-radius:${radius}px;">${escapeHtml(block.label)}</a>`,
        `</td></tr></table>`,
      ].join("");
    }
    case "code":
      return codeHtml(block.value, theme);
    case "details":
      return detailsHtml(block, theme);
    case "ruled":
      return ruledHtml(block, theme);
    case "quote": {
      const lines = escapeHtml(block.text.replace(/\r\n?/g, "\n")).split("\n").join("<br>");
      const cite =
        block.cite !== undefined && block.cite.trim() !== ""
          ? `<p class="em-m" style="margin:8px 0 0 0;${fontStyle(theme, 14, 21, c.muted)}">${escapeHtml(block.cite)}</p>`
          : "";
      return box(
        `class="em-quote" style="padding:${theme.start === "left" ? "2px 0 2px 16px" : "2px 16px 2px 0"};"`,
        `<p class="em-h" style="${textStyle(theme, theme.body.size, theme.body.line, c.heading)}">${lines}</p>${cite}`,
      );
    }
    case "image": {
      const width = Math.min(block.width, theme.contentWidth);
      const height = Math.round((block.height * width) / block.width);
      return `<img src="${escapeHtml(block.url)}" alt="${escapeHtml(block.alt)}" width="${width}" height="${height}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none;border-radius:${brand.radius.inset}px;">`;
    }
    case "signature": {
      const role =
        block.role !== undefined && block.role.trim() !== ""
          ? `<p class="em-m" style="${textStyle(theme, 14, 20, c.muted)}">${escapeHtml(block.role)}</p>`
          : "";
      return `<p class="em-h" style="${textStyle(theme, theme.body.size, 22, c.heading, "font-weight:600;")}">${escapeHtml(block.name)}</p>${role}`;
    }
    case "trustedHtml":
      return block.html;
  }
}

/** Space above a block, in px, from what came before it. */
function gapBefore(block: Block, previous: Block | undefined): number {
  if (!previous) return 0;
  if (previous.kind === "heading") return block.kind === "heading" ? 8 : 12;
  if (block.kind === "heading") return 28;
  if (previous.kind === "button" || block.kind === "button") return 24;
  if (previous.kind === "divider" || block.kind === "divider") return 24;
  // A signature sits under its sign-off line ("Thanks,").
  if (block.kind === "signature") return 8;
  if (block.kind === "finePrint") return 20;
  return 16;
}

// ---------------------------------------------------------------------------
// Blocks to text
// ---------------------------------------------------------------------------

/**
 * A one-line field as one line of the text part: every run of whitespace, line
 * breaks included, becomes one space, so a name or a value cannot start a line
 * of its own (a fake instruction and a link under the real ones).
 */
function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function blockText(block: Block): string {
  switch (block.kind) {
    case "heading":
      return oneLine(block.text);
    case "paragraph":
    case "finePrint":
    case "callout":
      return oneLine(inlineText(block.content));
    case "list":
      return block.items.map((item, index) => `${block.ordered ? `${index + 1}.` : "-"} ${oneLine(inlineText(item))}`).join("\n");
    case "divider":
      return "----";
    case "button":
      return oneLine(linkText(block.label, block.url));
    case "code":
      return oneLine(block.value);
    case "details": {
      const lines = block.rows.map((row) => {
        const quantity = row.quantity !== undefined && String(row.quantity) !== "" ? ` × ${oneLine(String(row.quantity))}` : "";
        return `${oneLine(row.label)}${quantity}: ${oneLine(row.value)}`;
      });
      if (block.total) lines.push(`${oneLine(block.total.label)}: ${oneLine(block.total.value)}`);
      return lines.join("\n");
    }
    case "ruled":
      return block.rows
        .flat()
        .map((cell) => {
          const note = cell.note !== undefined && cell.note.trim() !== "" ? ` (${oneLine(cell.note)})` : "";
          return `${oneLine(cell.label)}: ${oneLine(cell.value)}${note}`;
        })
        .join("\n");
    case "quote": {
      // Several lines on purpose; each is marked as quoted.
      const lines = block.text.replace(/\r\n?/g, "\n").split("\n").map((line) => `> ${line}`.trimEnd());
      if (block.cite !== undefined && block.cite.trim() !== "") lines.push(oneLine(block.cite));
      return lines.join("\n");
    }
    case "image":
      return block.alt.trim() === "" ? "" : `[${oneLine(block.alt)}]`;
    case "signature": {
      const name = oneLine(block.name);
      return block.role !== undefined && block.role.trim() !== "" ? `${name}\n${oneLine(block.role)}` : name;
    }
    case "trustedHtml":
      return block.text;
  }
}

// ---------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------

function fillFooter(template: string, values: Record<string, string>): string {
  return template.replace(/\{(product|url|email)\}/g, (token, key: string) => values[key] ?? token);
}

/** `https://acme.com/help/` reads as `acme.com/help`. */
function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

interface FooterParts {
  note?: string;
  sentBy: { html: string; text: string };
  legal?: string;
  support?: { html: string; text: string };
  unsubscribe?: { html: string; text: string };
}

function footerParts(input: RenderEmailInput, theme: Theme, words: FooterCopy, hideAddress: boolean): FooterParts {
  const { brand } = input;
  const c = theme.light;
  const muted = (label: string, url: string) => linkHtml(label, url, "em-m", c.muted);
  const parts: FooterParts = {
    sentBy: {
      html: fillFooter(escapeHtml(words.sentBy), { product: muted(brand.name, brand.url) }),
      text: `${fillFooter(words.sentBy, { product: brand.name })}: ${brand.url}`,
    },
  };
  if (input.footerNote !== undefined && input.footerNote.trim() !== "") parts.note = oneLine(input.footerNote);
  const legal = [brand.legalName, hideAddress ? undefined : brand.address].filter((part): part is string => !!part);
  if (legal.length > 0) parts.legal = legal.join(" · ");
  if (brand.support) {
    const { email, url } = brand.support;
    const template = email && url ? words.supportBoth : url ? words.supportUrl : words.supportEmail;
    parts.support = {
      html: fillFooter(escapeHtml(template), {
        url: url ? muted(displayUrl(url), url) : "",
        email: email ? muted(email, `mailto:${email}`) : "",
      }),
      text: fillFooter(template, { url: url ?? "", email: email ?? "" }),
    };
  }
  if (input.unsubscribe) {
    const { url, preferencesUrl } = input.unsubscribe;
    const html = [muted(words.unsubscribe, url)];
    const text = [`${words.unsubscribe}: ${url}`];
    if (preferencesUrl) {
      html.push(muted(words.preferences, preferencesUrl));
      text.push(`${words.preferences}: ${preferencesUrl}`);
    }
    parts.unsubscribe = { html: html.join(" &nbsp;&middot;&nbsp; "), text: text.join("\n") };
  }
  return parts;
}

function footerHtml(parts: FooterParts, theme: Theme, align: "center" | "left" | "right"): string {
  const c = theme.light;
  const lines = [
    parts.note ? escapeHtml(parts.note) : undefined,
    parts.sentBy.html,
    parts.legal ? escapeHtml(parts.legal) : undefined,
    parts.support?.html,
    parts.unsubscribe?.html,
  ].filter((line): line is string => line !== undefined);
  return lines
    .map(
      (line, index) =>
        `<p class="em-m" style="margin:${index === lines.length - 1 ? "0" : "0 0 6px 0"};${fontStyle(theme, 14, 20, c.muted, `text-align:${align};`)}">${line}</p>`,
    )
    .join("");
}

function footerText(parts: FooterParts): string {
  return [parts.note, parts.sentBy.text, parts.legal, parts.support?.text, parts.unsubscribe?.text]
    .filter((line): line is string => line !== undefined)
    .join("\n");
}

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------

function darkLayer(brand: EmailBrand, mode: EmailMode, buttonColors: ButtonColors, band: ButtonColors | undefined): string {
  const d = brand.colors.dark;
  const callouts = brand.callouts.dark;
  const pageColor = mode === "letter" ? d.card : d.page;
  const rules = [
    `.em-body,.em-bg{background-color:${pageColor}!important}`,
    `.em-card{background-color:${d.card}!important;border-color:${d.border}!important}`,
    `.em-h{color:${d.heading}!important}`,
    `.em-t{color:${d.text}!important}`,
    `.em-m{color:${d.muted}!important}`,
    `.em-a{color:${d.link}!important}`,
    `.em-btn{background-color:${buttonColors.fill}!important;border-color:${buttonColors.edge}!important}`,
    `.em-btn-t{color:${buttonColors.label}!important}`,
    `.em-hl{background-color:${d.highlight}!important;color:${d.highlightText}!important}`,
    `.em-line{border-color:${d.rule}!important}`,
    `.em-inset{background-color:${d.inset}!important;border-color:${d.insetBorder}!important}`,
    `.em-row{border-color:${d.insetBorder}!important}`,
    `.em-rule{border-color:${d.border}!important}`,
    ...(Object.keys(callouts) as CalloutTone[]).map(
      (tone) => `.em-co-${tone}{background-color:${callouts[tone].background}!important;border-color:${callouts[tone].border}!important}`,
    ),
  ];
  if (band) rules.push(`.em-band{background-color:${band.fill}!important}`, `.em-band-t{color:${band.label}!important}`);
  if (brand.logo?.darkUrl) {
    rules.push(".em-logo-l{display:none!important}", ".em-logo-d{display:block!important;max-height:none!important;overflow:visible!important}");
  }
  return rules.join("\n");
}

function phoneRules(mode: EmailMode, open: boolean): string {
  if (mode === "letter") return ".em-gutter{padding:24px 16px!important}";
  return [
    open ? ".em-gutter{padding:24px 20px!important}" : ".em-gutter{padding:24px 12px!important}",
    ".em-pad{padding:28px 20px!important}",
    ".em-band{padding:24px 20px!important}",
    ".em-code-l{font-size:38px!important;line-height:46px!important;letter-spacing:3px!important}",
    ".em-btn-wrap{width:100%!important}",
    ".em-btn-t{display:block!important}",
    ".em-code{font-size:26px!important;letter-spacing:6px!important;padding-left:22px!important}",
  ].join("\n");
}

function headerHtml(brand: EmailBrand, theme: Theme): string {
  const logo = brand.logo;
  const side = theme.open ? theme.start : "center";
  if (!logo) {
    return `<p class="em-h" style="margin:0;font-family:${brand.fonts.heading};font-size:${theme.open ? "18px;line-height:24px" : "14px;line-height:20px"};font-weight:600;letter-spacing:0.01em;text-align:${side};color:${theme.light.heading};">${escapeHtml(brand.name)}</p>`;
  }
  const img = (src: string, className: string, display: string) =>
    `<img class="${className}" src="${escapeHtml(src)}" alt="${escapeHtml(logo.alt)}" width="${logo.width}" height="${logo.height}" style="display:${display};width:${logo.width}px;max-width:100%;height:auto;margin:${theme.open ? "0" : "0 auto"};border:0;outline:none;text-decoration:none;border-radius:${brand.radius.button}px;">`;
  const light = img(logo.url, "em-logo-l", "block");
  if (!logo.darkUrl) return light;
  // Hidden until the dark layer shows it; Outlook never sees it.
  return `${light}<!--[if !mso]><!--><div class="em-logo-d" style="display:none;max-height:0;overflow:hidden;">${img(logo.darkUrl, "", "block")}</div><!--<![endif]-->`;
}

/** The sender's name on their own colour. `corners` rounds the top to meet the card. */
function bandHtml(sender: EmailSender, band: ButtonColors, theme: Theme, corners: number): string {
  return `<td class="em-band" bgcolor="${band.fill}" align="${theme.start}" style="padding:28px 32px;background-color:${band.fill};${corners > 0 ? `border-radius:${corners}px ${corners}px 0 0;` : ""}"><p class="em-band-t" style="margin:0;font-family:${theme.brand.fonts.heading};font-size:26px;line-height:32px;font-weight:600;word-break:break-word;color:${band.label};">${escapeHtml(sender.name)}</p></td>`;
}

/** UTF-8 byte length without TextEncoder. */
export function utf8Length(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const point = char.codePointAt(0) ?? 0;
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
  }
  return bytes;
}

function utf8Bytes(value: string): number[] {
  const out: number[] = [];
  for (const char of value) {
    const point = char.codePointAt(0) ?? 0;
    if (point < 0x80) out.push(point);
    else if (point < 0x800) out.push(0xc0 | (point >> 6), 0x80 | (point & 63));
    else if (point < 0x10000) out.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 63), 0x80 | (point & 63));
    else out.push(0xf0 | (point >> 18), 0x80 | ((point >> 12) & 63), 0x80 | ((point >> 6) & 63), 0x80 | (point & 63));
  }
  return out;
}

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function base64(bytes: number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    out += BASE64[(n >> 18) & 63] as string;
    out += BASE64[(n >> 12) & 63] as string;
    out += i + 1 < bytes.length ? (BASE64[(n >> 6) & 63] as string) : "=";
    out += i + 2 < bytes.length ? (BASE64[n & 63] as string) : "=";
  }
  return out;
}

/**
 * RFC 2047 caps an encoded word at 75 characters: `=?UTF-8?B?` and `?=` take 12,
 * leaving 60 base64 characters, which hold 45 bytes.
 */
const ENCODED_WORD_BYTES = 45;

/**
 * `"Name" <email>`. A name outside ASCII becomes RFC 2047 encoded words, which
 * SES and every MTA expect in a From header: as many as it takes to keep each at
 * 75 characters or fewer, split between characters (never inside one), joined by
 * a space that decoding drops.
 */
export function formatAddress(name: string, email: string): string {
  // eslint-disable-next-line no-control-regex -- ASCII test
  if (/^[\x20-\x7E]*$/.test(name)) return `"${name.replace(/(["\\])/g, "\\$1")}" <${email}>`;
  const words: string[] = [];
  let bytes: number[] = [];
  for (const char of name) {
    const charBytes = utf8Bytes(char);
    if (bytes.length > 0 && bytes.length + charBytes.length > ENCODED_WORD_BYTES) {
      words.push(`=?UTF-8?B?${base64(bytes)}?=`);
      bytes = [];
    }
    bytes.push(...charBytes);
  }
  if (bytes.length > 0) words.push(`=?UTF-8?B?${base64(bytes)}?=`);
  return `${words.join(" ")} <${email}>`;
}

/** Renders one email. Throws, naming the block and field, on anything that would send a broken one. */
export function renderEmail(input: RenderEmailInput): RenderedEmail {
  const { brand } = input;
  if (!brand || !brand.colors?.light || !brand.callouts) {
    throw new Error("renderEmail: brand must come from defineEmailBrand()");
  }
  if (input.mode !== "product" && input.mode !== "letter") {
    throw new Error(`renderEmail: mode must be "product" or "letter", got ${JSON.stringify(input.mode)}`);
  }
  if (input.kind !== "transactional" && input.kind !== "bulk") {
    throw new Error(`renderEmail: kind must be "transactional" or "bulk", got ${JSON.stringify(input.kind)}`);
  }
  const rules: UrlRules = { allowInsecureUrls: input.allowInsecureUrls === true };

  const subject = checkString(input.subject, "subject").replace(/\s+/g, " ").trim();
  if (subject === "") throw new Error("renderEmail: subject is empty");
  if (subject.length > MAX_SUBJECT_LENGTH) {
    throw new Error(`renderEmail: subject is ${subject.length} characters; keep it to ${MAX_SUBJECT_LENGTH}`);
  }
  assertPlainLine(subject, "renderEmail: subject");
  const preheader = checkString(input.preheader, "preheader").replace(/\s+/g, " ").trim();
  if (input.footerNote !== undefined) checkString(input.footerNote, "footerNote");
  const lang = input.lang ?? "en";
  if (!LANG_PATTERN.test(lang)) throw new Error(`renderEmail: lang must be a language tag such as "en" or "pt-BR", got ${JSON.stringify(lang)}`);
  const dir = input.dir ?? (RTL_LANGUAGES.has((lang.split("-")[0] ?? "").toLowerCase()) ? "rtl" : "ltr");
  if (dir !== "ltr" && dir !== "rtl") throw new Error(`renderEmail: dir must be "ltr" or "rtl", got ${JSON.stringify(input.dir)}`);

  if (!Array.isArray(input.blocks)) throw new Error("renderEmail: blocks must be an array");
  // From here on, the checked copies: every URL is the value that passed.
  const blocks = input.blocks.map((block, index) => checkBlock(block, index, rules));

  const words: FooterCopy = { ...footerCopy, ...input.footerCopy };
  for (const [key, value] of Object.entries(words)) checkString(value, `footerCopy.${key}`);

  const headers: Record<string, string> = {};
  let unsubscribe: EmailUnsubscribe | undefined;
  if (input.unsubscribe) {
    const url = checkHref(input.unsubscribe.url, "unsubscribe.url", rules);
    if (/^mailto:/i.test(url)) throw new Error("renderEmail: unsubscribe.url must be an https URL; put an address in unsubscribe.mailto");
    unsubscribe = { url };
    if (input.unsubscribe.preferencesUrl !== undefined) {
      unsubscribe.preferencesUrl = assertHttpsUrl(
        checkString(input.unsubscribe.preferencesUrl, "unsubscribe.preferencesUrl"),
        "renderEmail: unsubscribe.preferencesUrl",
        rules,
      );
    }
    const targets = [`<${url}>`];
    const mailtoInput = input.unsubscribe.mailto;
    if (mailtoInput !== undefined && mailtoInput.trim() !== "") {
      const mailto = checkHref(/^mailto:/i.test(mailtoInput.trim()) ? mailtoInput.trim() : `mailto:${mailtoInput.trim()}`, "unsubscribe.mailto", rules);
      unsubscribe.mailto = mailto;
      targets.push(`<${mailto}>`);
    }
    headers["List-Unsubscribe"] = targets.join(", ");
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  if (input.kind === "bulk") {
    if (!unsubscribe?.url) throw new Error("renderEmail: bulk mail needs unsubscribe.url (and the footer link and List-Unsubscribe header it makes)");
    if (!brand.address) throw new Error("renderEmail: bulk mail needs brand.address, the sender's postal address");
  }

  const mode = input.mode;
  const letter = mode === "letter";
  const open = !letter && brand.layout === "open";
  const light = brand.colors.light;
  const dark = brand.colors.dark;

  let sender: EmailSender | undefined;
  if (input.sender) {
    if (letter) throw new Error("renderEmail: sender needs product mode; a letter has no header to lead");
    const name = checkString(input.sender.name, "sender.name").replace(/\s+/g, " ").trim();
    if (name === "") throw new Error("renderEmail: sender.name is empty");
    sender = { name, color: normalizeHex(input.sender.color, "sender.color", "renderEmail") };
  }
  const buttonColors = (colors: EmailColors): ButtonColors =>
    sender
      ? senderFill(sender.color, colors, open ? colors.page : colors.card)
      : { fill: colors.accent, label: colors.accentText, edge: colors.buttonBorder };
  const buttons = { light: buttonColors(light), dark: buttonColors(dark) };
  const band = sender ? { light: senderFill(sender.color, light, light.page), dark: senderFill(sender.color, dark, dark.page) } : undefined;
  const theme: Theme = {
    brand,
    light,
    mode,
    open,
    button: buttons,
    start: dir === "rtl" ? "right" : "left",
    end: dir === "rtl" ? "left" : "right",
    contentWidth: letter ? LETTER_WIDTH : open ? CARD_WIDTH : CARD_WIDTH - CARD_PADDING * 2,
    body: letter ? { size: 16, line: 26 } : { size: 15, line: 24 },
  };

  // A code email keeps the code the only run of digits (what mail clients key
  // one-time-code detection on), so its footer leaves the postal address out.
  // Bulk mail always shows it.
  const hasCode = blocks.some((block) => block.kind === "code");
  const parts = footerParts({ ...input, unsubscribe }, theme, words, hasCode && input.kind !== "bulk");

  let headingIndex = 0;
  const rows = blocks.map((block, index) => {
    const html = blockHtml(block, theme, block.kind === "heading" ? headingIndex++ : -1);
    const gap = gapBefore(block, blocks[index - 1]);
    return `<tr><td style="padding:${gap === 0 ? "0" : `${gap}px 0 0 0`};">${html}</td></tr>`;
  });
  const content = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("\n")}</table>`;

  const table = (attributes: string, inner: string) =>
    `<table role="presentation" ${attributes} cellpadding="0" cellspacing="0" border="0">${inner}</table>`;
  const pageColor = letter ? light.card : light.page;
  const fixedWidth = letter ? LETTER_WIDTH : CARD_WIDTH;
  const align = letter || open ? theme.start : "center";
  // A letter's column sits at the start of the window; the others sit in its middle.
  const columnAlign = letter ? theme.start : "center";

  let column: string;
  if (letter) {
    column = table(
      `width="100%" style="max-width:${LETTER_WIDTH}px;"`,
      [
        `<tr><td>${content}</td></tr>`,
        `<tr><td style="padding:32px 0 0 0;">${box(`class="em-rule" style="border-top:1px solid ${light.border};font-size:1px;line-height:1px;height:1px;"`, "&nbsp;")}</td></tr>`,
        `<tr><td style="padding:16px 0 0 0;">${footerHtml(parts, theme, align)}</td></tr>`,
      ].join("\n"),
    );
  } else if (open) {
    const header =
      sender && band
        ? `<tr>${bandHtml(sender, band.light, theme, 0)}</tr><tr><td style="font-size:1px;line-height:28px;height:28px;">&nbsp;</td></tr>`
        : `<tr><td align="${align}" style="padding:0 0 28px 0;">${headerHtml(brand, theme)}</td></tr>`;
    column = table(
      `width="100%" style="max-width:${CARD_WIDTH}px;"`,
      [header, `<tr><td align="${align}">${content}</td></tr>`, `<tr><td align="${align}" style="padding:32px 0 0 0;">${footerHtml(parts, theme, align)}</td></tr>`].join("\n"),
    );
  } else {
    const corners = band ? `0 0 ${brand.radius.card}px ${brand.radius.card}px` : `${brand.radius.card}px`;
    column = table(
      `width="100%" style="max-width:${CARD_WIDTH}px;"`,
      [
        sender && band
          ? `<tr>${bandHtml(sender, band.light, theme, brand.radius.card)}</tr>`
          : `<tr><td align="center" style="padding:0 0 24px 0;">${headerHtml(brand, theme)}</td></tr>`,
        `<tr><td class="em-card em-pad" style="padding:${CARD_PADDING}px;background-color:${light.card};border:1px solid ${light.border};${band ? "border-top:0;" : ""}border-radius:${corners};">${content}</td></tr>`,
        `<tr><td style="padding:24px 16px 0 16px;">${footerHtml(parts, theme, align)}</td></tr>`,
      ].join("\n"),
    );
  }

  const preheaderHtml =
    preheader === ""
      ? ""
      : `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}${"&zwnj;&nbsp;".repeat(60)}</div>`;

  // A dark-only brand says so, and its light colours are its dark ones.
  const colorScheme = brand.scheme === "dark" ? "dark" : "light dark";
  const html = [
    "<!doctype html>",
    `<html lang="${lang}" dir="${dir}" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta http-equiv="X-UA-Compatible" content="IE=edge">',
    `<meta name="color-scheme" content="${colorScheme}">`,
    `<meta name="supported-color-schemes" content="${colorScheme}">`,
    `<title>${escapeHtml(subject)}</title>`,
    // Outlook on Windows scales images by the screen's DPI without this.
    "<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->",
    // Two blocks: a client that drops one it cannot parse keeps the other.
    "<style>",
    "@media only screen and (max-width: 600px) {",
    phoneRules(mode, open),
    "}",
    "</style>",
    "<style>",
    "@media (prefers-color-scheme: dark) {",
    darkLayer(brand, mode, buttons.dark, band?.dark),
    "}",
    "</style>",
    "</head>",
    `<body class="em-body" style="margin:0;padding:0;width:100%;background-color:${pageColor};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">`,
    preheaderHtml,
    `<div role="article" aria-roledescription="email" aria-label="${escapeHtml(subject)}" lang="${lang}" dir="${dir}">`,
    table(
      `class="em-bg" width="100%" style="background-color:${pageColor};"`,
      [
        `<tr><td class="em-gutter" align="${columnAlign}" style="padding:${letter ? "32px 24px" : "40px 16px"};">`,
        `<!--[if mso]><table role="presentation" width="${fixedWidth}" align="${columnAlign}" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->`,
        column,
        "<!--[if mso]></td></tr></table><![endif]-->",
        "</td></tr>",
      ].join("\n"),
    ),
    "</div>",
    "</body>",
    "</html>",
    "",
  ].join("\n");

  const bytes = utf8Length(html);
  if (bytes > MAX_HTML_BYTES) {
    throw new Error(`renderEmail: the HTML is ${bytes} bytes; Gmail clips messages over about 102 KB, so keep it under ${MAX_HTML_BYTES}`);
  }

  const body = blocks
    .map(blockText)
    .filter((part) => part.trim() !== "")
    .join("\n\n");
  const text = `${body}\n\n--\n${footerText(parts)}\n`;

  return {
    subject,
    html,
    text,
    headers,
    from: brand.from ? formatAddress(brand.from.name, brand.from.email) : undefined,
    replyTo: brand.replyTo,
  };
}
