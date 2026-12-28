/** The footer, in both parts. */
import { oneLine } from "../text";
import { escapeHtml } from "../validate";
import { fontStyle, linkHtml, type Theme } from "./layout";
import type { FooterCopy, RenderEmailInput } from "./types";

export function fillFooter(template: string, values: Record<string, string>): string {
  return template.replace(/\{(product|url|email)\}/g, (token, key: string) => values[key] ?? token);
}

/** `https://acme.com/help/` reads as `acme.com/help`. */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

export interface FooterParts {
  note?: string;
  sentBy: { html: string; text: string };
  legal?: string;
  support?: { html: string; text: string };
  unsubscribe?: { html: string; text: string };
}

export function footerParts(input: RenderEmailInput, theme: Theme, words: FooterCopy, hideAddress: boolean): FooterParts {
  const { brand } = input;
  const c = theme.light;
  const muted = (label: string, url: string) => linkHtml(label, url, "em-m", c.muted, theme.noTrack);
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

export function footerHtml(parts: FooterParts, theme: Theme, align: "center" | "left" | "right"): string {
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
        `<p class="em-m" style="margin:${index === lines.length - 1 ? "0" : `0 0 ${Math.max(0, theme.space.sm - theme.space.xxs)}px 0`};${fontStyle(theme, theme.type.caption.size, theme.type.caption.line, c.muted, `text-align:${align};`)}">${line}</p>`,
    )
    .join("");
}

export function footerText(parts: FooterParts): string {
  return [parts.note, parts.sentBy.text, parts.legal, parts.support?.text, parts.unsubscribe?.text]
    .filter((line): line is string => line !== undefined)
    .join("\n");
}
