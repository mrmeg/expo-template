/**
 * What every default template shares: its options, the copy reader that fills
 * `{placeholders}` and refuses unknown ones, and the guards for data the app or a
 * visitor supplies.
 */
import { paragraph, type Block } from "../blocks";
import type { EmailBrand } from "../brand";
import type { EmailSender, FooterCopy } from "../render";

/** Options every default template takes. */
export interface TemplateOptions<Copy> {
  /** Replace any of the template's words, field by field. `{placeholders}` are filled the same way. */
  copy?: Partial<Copy>;
  /** Replace the footer's words. */
  footerCopy?: Partial<FooterCopy>;
  /** `lang` on `<html>`; default `en`. Translate with `copy` and `footerCopy`. */
  lang?: string;
  /** Text direction; default `rtl` when `lang` is Arabic, Hebrew, Persian or Urdu, else `ltr`. */
  dir?: "ltr" | "rtl";
  /** Lead with a business the product sends for (its name and colour) instead of the brand. Not for `letter`. */
  sender?: EmailSender;
  /** Permit `http://localhost` links, for local development only. */
  allowInsecureUrls?: boolean;
}

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

/**
 * Returns `read(key)`: the copy field with its `{placeholders}` filled from
 * `values`. A placeholder with no value throws with the template and field named,
 * so an override like `"Hi {nmae}"` fails at once instead of reaching an inbox.
 * Values are inserted as plain text and escaped when the email renders.
 */
export function copyReader<Copy extends Record<string, string>>(
  template: string,
  defaults: Copy,
  overrides: Partial<Copy> | undefined,
  values: Record<string, string | undefined>,
): (key: keyof Copy & string) => string {
  const merged: Copy = { ...defaults };
  if (overrides) {
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined) continue;
      if (!(key in defaults)) throw new Error(`${template}: options.copy.${key} is not one of its words (${Object.keys(defaults).join(", ")})`);
      if (typeof value !== "string") throw new Error(`${template}: options.copy.${key} must be a string`);
      (merged as Record<string, string>)[key] = value;
    }
  }
  return (key) => {
    const source = merged[key] as string;
    return source.replace(PLACEHOLDER, (token, name: string) => {
      const value = values[name];
      if (value === undefined) {
        throw new Error(`${template}: copy.${key} uses {${name}}, which this email has no value for`);
      }
      return value;
    });
  };
}

/** A required, non-empty string field of `data`. */
export function requireText(template: string, value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`${template}: data.${field} is required`);
  return value.trim();
}

/** An optional string field of `data`: trimmed, or undefined when empty. */
export function optionalText(template: string, value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new Error(`${template}: data.${field} must be a string`);
  return value.trim() === "" ? undefined : value.trim();
}

/**
 * Text from outside the app (a visitor, an error message): control characters
 * dropped, whitespace collapsed, and `{{` split with a zero-width space so the
 * renderer's unresolved-placeholder check never trips on someone else's words.
 */
export function outsideLine(value: string): string {
  return breakPlaceholders(
    value
      // eslint-disable-next-line no-control-regex -- stripping control characters is the point
      .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

/** `{{` becomes `{\u200B{`: it reads the same and is no longer a placeholder. */
export function breakPlaceholders(value: string): string {
  return value.replace(/\{(?=\{)/g, "{\u200B");
}

/** At most `max` characters, cut at a word where one is near, with an ellipsis. */
export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** A body given as a string, a block, or a list of either, as blocks. */
export function bodyBlocks(template: string, body: unknown, field: string): Block[] {
  const items = Array.isArray(body) ? body : [body];
  const blocks = items.map((item, index) => {
    if (typeof item === "string") return paragraph(item);
    if (item && typeof item === "object" && typeof (item as Block).kind === "string") return item as Block;
    throw new Error(`${template}: data.${field}[${index}] must be a string or a block`);
  });
  if (blocks.length === 0) throw new Error(`${template}: data.${field} is empty`);
  return blocks;
}

/** The plain text of the first paragraph-like block, for a default preheader. */
export function firstText(blocks: readonly Block[]): string | undefined {
  for (const block of blocks) {
    if (block.kind === "paragraph" || block.kind === "callout") {
      const text = block.content.map((item) => (typeof item === "string" ? item : item.kind === "bold" ? item.text : item.label)).join("");
      if (text.trim() !== "") return text.trim();
    }
  }
  return undefined;
}

/** The values every template's copy may use. */
export function baseValues(brand: EmailBrand): Record<string, string> {
  return { product: brand.name };
}
