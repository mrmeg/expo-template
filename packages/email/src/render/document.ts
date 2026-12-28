/** The document around the blocks: head, dark layers, phone rules, header or sender band, card, open or letter column, preheader. */
import type { Block } from "../blocks";
import type { CalloutTone, EmailBrand } from "../brand";
import { escapeHtml } from "../validate";
import { blockHtml, gapBefore } from "./blocksHtml";
import { footerHtml, type FooterParts } from "./footer";
import { box, CARD_WIDTH, codeLine, CODE_TRACKING, LETTER_WIDTH, onPage, type Theme } from "./layout";

interface DarkRule {
  selector: string;
  declarations: string;
  /** What it recolours, which is how Outlook marks it. */
  on: "text" | "background";
}

function darkRules(theme: Theme): DarkRule[] {
  const { brand, mode } = theme;
  const d = brand.colors.dark;
  const callouts = brand.callouts.dark;
  const button = theme.button.dark;
  const band = theme.sender?.dark;
  const rules: DarkRule[] = [];
  const text = (selector: string, color: string) => rules.push({ selector, declarations: `color:${color}!important`, on: "text" });
  const fill = (selector: string, declarations: string) => rules.push({ selector, declarations, on: "background" });
  const pageColor = mode === "letter" ? d.card : d.page;
  fill(".em-body", `background-color:${pageColor}!important`);
  fill(".em-bg", `background-color:${pageColor}!important`);
  fill(".em-card", `background-color:${d.card}!important;border-color:${d.border}!important`);
  text(".em-h", d.heading);
  text(".em-brand", onPage(d));
  text(".em-t", d.text);
  text(".em-m", d.muted);
  text(".em-a", d.link);
  fill(".em-btn", `background-color:${button.fill}!important;border-color:${button.edge}!important`);
  text(".em-btn-t", button.label);
  fill(".em-hl", `background-color:${d.highlight}!important`);
  text(".em-hl", d.highlightText);
  fill(".em-inset", `background-color:${d.inset}!important;border-color:${d.insetBorder}!important`);
  fill(".em-line", `border-color:${d.rule}!important`);
  fill(".em-row", `border-color:${d.insetBorder}!important`);
  fill(".em-rule", `border-color:${d.border}!important`);
  for (const tone of Object.keys(callouts) as CalloutTone[]) {
    fill(`.em-co-${tone}`, `background-color:${callouts[tone].background}!important;border-color:${callouts[tone].border}!important`);
  }
  if (band) {
    fill(".em-band", `background-color:${band.fill}!important`);
    text(".em-band-t", band.label);
  }
  if (brand.logo?.darkUrl) {
    rules.push(
      { selector: ".em-logo-l", declarations: "display:none!important", on: "text" },
      { selector: ".em-logo-d", declarations: "display:block!important;max-height:none!important;overflow:visible!important", on: "text" },
    );
  }
  return rules;
}

/** For clients that honour `prefers-color-scheme`. */
function darkLayer(rules: readonly DarkRule[]): string {
  return rules.map((rule) => `${rule.selector}{${rule.declarations}}`).join("\n");
}

/**
 * The same layer for Outlook.com and the Outlook apps, which ignore the media
 * query and mark what they recolour with `data-ogsc` (text) and `data-ogsb`
 * (backgrounds). It gets its own `<style>` block: a client that rejects attribute
 * selectors drops this one and keeps the others.
 */
function outlookDarkLayer(rules: readonly DarkRule[]): string {
  return rules.map((rule) => `${rule.on === "text" ? "[data-ogsc]" : "[data-ogsb]"} ${rule.selector}{${rule.declarations}}`).join("\n");
}

function phoneRules(theme: Theme): string {
  const { brand, space } = theme;
  if (theme.mode === "letter") return `.em-gutter{padding:${space.lg}px ${space.md}px!important}`;
  const code = Math.round(brand.fontSizes.body * 2 * 0.87);
  const line = Math.round(codeLine(brand).size * 0.87);
  return [
    `.em-gutter{padding:${space.lg}px ${theme.open ? space.mdl : space.smd}px!important}`,
    `.em-pad{padding:${space.lg + space.xs}px ${space.mdl}px!important}`,
    `.em-band{padding:${space.lg}px ${space.mdl}px!important}`,
    ".em-btn-wrap{width:100%!important}",
    ".em-btn-t{display:block!important}",
    `.em-code{font-size:${code}px!important;letter-spacing:${CODE_TRACKING - 2}px!important;padding-left:${space.md + CODE_TRACKING - 2}px!important}`,
    `.em-code-l{font-size:${line}px!important;line-height:${Math.round(line * 1.2)}px!important;letter-spacing:${CODE_TRACKING / 2 - 1}px!important}`,
  ].join("\n");
}

function headerHtml(brand: EmailBrand, theme: Theme): string {
  const logo = brand.logo;
  const color = onPage(theme.light);
  // With no card to sit over, the name is the size of a section heading.
  const { size, line } = theme.open ? { size: brand.fontSizes.lg, line: Math.round(brand.fontSizes.lg * 1.33) } : theme.type.label;
  if (!logo) {
    return `<p class="em-brand" style="margin:0;font-family:${brand.fonts.heading};font-size:${size}px;line-height:${line}px;font-weight:600;letter-spacing:0.01em;text-align:${theme.open ? theme.start : "center"};color:${color};">${escapeHtml(brand.name)}</p>`;
  }
  const img = (src: string, className: string, display: string) =>
    `<img class="${className ? `${className} ` : ""}em-brand" src="${escapeHtml(src)}" alt="${escapeHtml(logo.alt)}" width="${logo.width}" height="${logo.height}" style="display:${display};font-family:${brand.fonts.heading};font-size:${size}px;color:${color};width:${logo.width}px;max-width:100%;height:auto;margin:${theme.open ? "0" : "0 auto"};border:0;outline:none;text-decoration:none;border-radius:${brand.radius.button}px;">`;
  const light = img(logo.url, "em-logo-l", "block");
  if (!logo.darkUrl) return light;
  // Hidden until the dark layer shows it; Outlook on Windows never sees it.
  return `${light}<!--[if !mso]><!--><div class="em-logo-d" style="display:none;max-height:0;overflow:hidden;">${img(logo.darkUrl, "", "block")}</div><!--<![endif]-->`;
}

/** The sender's name on their own colour. `corners` rounds the top to meet the card. */
function bandHtml(sender: NonNullable<Theme["sender"]>, theme: Theme, corners: number): string {
  const { brand, space } = theme;
  const { fill, label } = sender.light;
  const size = Math.round(brand.fontSizes.xl * 1.18);
  return `<td class="em-band" bgcolor="${fill}" align="${theme.start}" style="padding:${space.lg + space.xs}px ${space.xl}px;background-color:${fill};${corners > 0 ? `border-radius:${corners}px ${corners}px 0 0;` : ""}"><p class="em-band-t" style="margin:0;font-family:${brand.fonts.heading};font-size:${size}px;line-height:${Math.round(size * 1.23)}px;font-weight:600;word-break:break-word;color:${label};">${escapeHtml(sender.name)}</p></td>`;
}

/** The whole HTML document. */
export function documentHtml(options: {
  theme: Theme;
  subject: string;
  preheader: string;
  lang: string;
  dir: "ltr" | "rtl";
  blocks: readonly Block[];
  parts: FooterParts;
}): string {
  const { theme, subject, preheader, lang, dir, blocks, parts } = options;
  const { brand, mode, light, space, open, sender } = theme;
  const letter = mode === "letter";
  let headingIndex = 0;
  const rows = blocks.map((block, index) => {
    const html = blockHtml(block, theme, block.kind === "heading" ? headingIndex++ : -1);
    const gap = gapBefore(block, blocks[index - 1], theme.space);
    return `<tr><td style="padding:${gap === 0 ? "0" : `${gap}px 0 0 0`};">${html}</td></tr>`;
  });
  // Long URLs and error strings wrap instead of widening the email past a phone.
  const content = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="word-break:break-word;overflow-wrap:anywhere;">${rows.join("\n")}</table>`;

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
        `<tr><td style="padding:${space.xl}px 0 0 0;">${box(`class="em-rule" style="border-top:1px solid ${light.border};font-size:1px;line-height:1px;height:1px;"`, "&nbsp;")}</td></tr>`,
        `<tr><td style="padding:${space.md}px 0 0 0;">${footerHtml(parts, theme, align)}</td></tr>`,
      ].join("\n"),
    );
  } else if (open) {
    const gap = space.lg + space.xs;
    const header = sender
      ? `<tr>${bandHtml(sender, theme, 0)}</tr><tr><td style="font-size:1px;line-height:${gap}px;height:${gap}px;">&nbsp;</td></tr>`
      : `<tr><td align="${align}" style="padding:0 0 ${gap}px 0;">${headerHtml(brand, theme)}</td></tr>`;
    column = table(
      `width="100%" style="max-width:${CARD_WIDTH}px;"`,
      [
        header,
        `<tr><td align="${align}">${content}</td></tr>`,
        `<tr><td align="${align}" style="padding:${space.xl}px 0 0 0;">${footerHtml(parts, theme, align)}</td></tr>`,
      ].join("\n"),
    );
  } else {
    const corners = sender ? `0 0 ${brand.radius.card}px ${brand.radius.card}px` : `${brand.radius.card}px`;
    column = table(
      `width="100%" style="max-width:${CARD_WIDTH}px;"`,
      [
        sender
          ? `<tr>${bandHtml(sender, theme, brand.radius.card)}</tr>`
          : `<tr><td align="center" style="padding:0 0 ${space.lg}px 0;">${headerHtml(brand, theme)}</td></tr>`,
        `<tr><td class="em-card em-pad" style="padding:${space.xl}px;background-color:${light.card};border:1px solid ${light.border};${sender ? "border-top:0;" : ""}border-radius:${corners};">${content}</td></tr>`,
        `<tr><td style="padding:${space.lg}px ${space.md}px 0 ${space.md}px;">${footerHtml(parts, theme, align)}</td></tr>`,
      ].join("\n"),
    );
  }

  const preheaderHtml =
    preheader === ""
      ? ""
      : `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}${"&zwnj;&nbsp;".repeat(60)}</div>`;

  // A dark-only brand says so, and its light colours are its dark ones.
  const colorScheme = brand.scheme === "dark" ? "dark" : "light dark";
  const dark = darkRules(theme);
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
    // Three blocks: a client that drops one it cannot parse keeps the others.
    "<style>",
    "@media only screen and (max-width: 600px) {",
    phoneRules(theme),
    "}",
    "</style>",
    "<style>",
    "@media (prefers-color-scheme: dark) {",
    darkLayer(dark),
    "}",
    "</style>",
    "<style>",
    outlookDarkLayer(dark),
    "</style>",
    "</head>",
    `<body class="em-body" style="margin:0;padding:0;width:100%;background-color:${pageColor};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">`,
    preheaderHtml,
    `<div role="article"${/^en\b/i.test(lang) ? ' aria-roledescription="email"' : ""} aria-label="${escapeHtml(subject)}" lang="${lang}" dir="${dir}">`,
    table(
      `class="em-bg" width="100%" style="background-color:${pageColor};"`,
      [
        `<tr><td class="em-gutter" align="${columnAlign}" style="padding:${letter ? `${space.xl}px ${space.lg}px` : `${space.xl + space.sm}px ${space.md}px`};">`,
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

  return html;
}
