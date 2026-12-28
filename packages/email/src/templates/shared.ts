/**
 * What every default template shares: its options, the copy reader that fills
 * `{placeholders}` and refuses unknown ones, and the guards for data the app or a
 * visitor supplies.
 */
import { paragraph, type Block } from "../blocks";
import type { EmailBrand } from "../brand";
import type { EmailSender, FooterCopy } from "../render";
import { cleanText, oneLine, truncateMiddle } from "../text";
import { hasUnresolvedPlaceholder } from "../validate";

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
  /** Keep SES click tracking off the links, when one carries a token. The sign-in, reset, invite and deletion templates always do. */
  noTracking?: boolean;
}

/** A name someone typed for themselves, where it reaches another inbox. */
export const MAX_NAME_LENGTH = 40;

const MAX_VALUE_LENGTH = 300;
const MAX_BODY_BLOCKS = 1000;

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

/**
 * Returns `read(key)`: the copy field with its `{placeholders}` filled from
 * `values`. A placeholder with no value throws with the template and field named,
 * so an override like `"Hi {nmae}"` fails at once instead of reaching an inbox.
 * A `{{` in the words throws too; this is the only check for one in a template,
 * since in the values it is someone's text.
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
      if (!Object.hasOwn(defaults, key)) throw new Error(`${template}: options.copy.${key} is not one of its words (${Object.keys(defaults).join(", ")})`);
      if (typeof value !== "string") throw new Error(`${template}: options.copy.${key} must be a string`);
      (merged as Record<string, string>)[key] = value;
    }
  }
  return (key) => {
    const source = merged[key] as string;
    if (hasUnresolvedPlaceholder(source)) {
      throw new Error(`${template}: copy.${key} contains "{{"; its placeholders take one brace, as in {product}`);
    }
    return source.replace(PLACEHOLDER, (token, name: string) => {
      const value = Object.hasOwn(values, name) ? values[name] : undefined;
      if (value === undefined) {
        throw new Error(`${template}: copy.${key} uses {${name}}, which this email has no value for`);
      }
      // So padding in a value cannot push out the sentence it sits in.
      return truncateMiddle(value, MAX_VALUE_LENGTH);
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

/** One line of text from outside the app (a visitor, an error message). */
export function outsideLine(value: string): string {
  return oneLine(cleanText(value));
}

/** A value from an error or a form as text, whatever it really is. */
export function anyText(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  try {
    return value instanceof Error ? `${value.name}: ${value.message}` : String(value);
  } catch {
    return "(unreadable value)";
  }
}

/** A body given as a string, a block, or a list of either, as blocks. */
export function bodyBlocks(template: string, body: unknown, field: string): Block[] {
  const all: unknown[] = Array.isArray(body) ? body : [body];
  const items = all.length <= MAX_BODY_BLOCKS ? all : [...all.slice(0, MAX_BODY_BLOCKS - 200), "…", ...all.slice(-200)];
  const blocks = items.map((item, index): Block => {
    // One string, one paragraph: splitting on its blank lines would let someone's
    // words inside it start a paragraph in the app's voice.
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
