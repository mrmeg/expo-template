/** Every refusal of a block, an inline or a link, naming the block and field. */
import { isMade, type Block, type Inline } from "../blocks";
import { CALLOUT_TONES } from "../brand";
import { assertEmailAddress, assertHttpsUrl, assertPlainLine, hasUnresolvedPlaceholder, shownUrl, type UrlRules } from "../validate";

export interface Checks extends UrlRules {
  /** Refuse `{{` in text. URLs and codes are always checked. */
  placeholders: boolean;
}

const MAX_CODE_LENGTH = 128;
const BLOCK_KINDS = new Set<string>([
  "heading", "paragraph", "list", "divider", "finePrint", "callout", "button", "code", "details", "ruled", "quote", "image", "signature", "trustedHtml",
]);

export function checkPlaceholders(value: string, where: string): void {
  if (hasUnresolvedPlaceholder(value)) {
    // Never the value: it can hold a code or a token.
    throw new Error(`renderEmail: ${where} contains an unresolved "{{"`);
  }
}

export function checkString(value: unknown, where: string, placeholders = true): string {
  if (typeof value !== "string") throw new Error(`renderEmail: ${where} must be a string`);
  if (placeholders) checkPlaceholders(value, where);
  return value;
}

/**
 * `mailto:` links pass when the address is valid; everything else must be absolute
 * https. Returns the trimmed, checked value, which is what the email writes.
 */
export function checkHref(value: unknown, where: string, rules: UrlRules): string {
  const url = checkString(value, where);
  const trimmed = url.trim();
  if (/^mailto:/i.test(trimmed)) {
    const [recipient = "", ...query] = trimmed.slice("mailto:".length).split("?");
    const address = decodeMailtoAddress(recipient);
    const context = `renderEmail: ${where}`;
    assertPlainLine(trimmed, context);
    assertEmailAddress(address, context);
    // An address someone typed (`a@b.com?bcc=...`, `all%2Cx@b.com`) must not add recipients.
    const fields = query.join("?").split("&").filter(Boolean);
    if (trimmed.length > 2000 || query.length > 1 || /["<>\s]/.test(trimmed) || /[%&#/]/.test(address) || !fields.every((field) => /^(?:subject|body)=/i.test(field))) {
      throw new Error(`${context} must be a plain mailto: link to one address, with at most a subject and body, got ${shownUrl(url)}`);
    }
    return trimmed;
  }
  return assertHttpsUrl(url, `renderEmail: ${where}`, rules);
}

export function decodeMailtoAddress(address: string): string {
  return address.replace(/%40/gi, "@").replace(/%2B/gi, "+");
}

/** Checks inline content; returns a copy with every link URL as it was checked. */
export function checkInline(content: readonly Inline[], where: string, rules: Checks): Inline[] {
  if (!Array.isArray(content)) throw new Error(`renderEmail: ${where} must be inline content`);
  return content.map((item, index) => {
    const at = `${where}[${index}]`;
    if (typeof item === "string") {
      if (rules.placeholders) checkPlaceholders(item, at);
      return item;
    }
    if (item && item.kind === "bold") {
      checkString(item.text, `${at} (bold).text`, rules.placeholders);
      return item;
    }
    if (item && item.kind === "link") {
      if (!isMade(item)) throw new Error(`renderEmail: ${at} (link) was not built with link(); data shaped like a link is not one`);
      checkString(item.label, `${at} (link).label`, rules.placeholders);
      return { ...item, url: checkHref(item.url, `${at} (link).url`, rules) };
    }
    throw new Error(`renderEmail: ${at} is not a string, bold() or link()`);
  });
}

/** Checks one block; returns a copy with every URL as it was checked, so the email writes that value. */
export function checkBlock(block: Block, index: number, rules: Checks): Block {
  const checkText = (value: unknown, field: string) => checkString(value, field, rules.placeholders);
  const where = `blocks[${index}] (${block?.kind ?? "unknown"})`;
  if (BLOCK_KINDS.has(block?.kind) && !isMade(block)) {
    throw new Error(`renderEmail: ${where} was not built with ${block.kind}(); data shaped like one is not one (a block that went through JSON is rebuilt with it)`);
  }
  switch (block?.kind) {
    case "heading":
      checkText(block.text, `${where}.text`);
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
      checkText(block.label, `${where}.label`);
      const url = checkHref(block.url, `${where}.url`, rules);
      if (/^mailto:/i.test(url)) throw new Error(`renderEmail: ${where}.url must be an absolute https URL, got ${shownUrl(block.url)}`);
      return { ...block, url };
    }
    case "code":
      checkString(block.value, `${where}.value`);
      if (block.value.length > MAX_CODE_LENGTH) throw new Error(`renderEmail: ${where}.value is ${block.value.length} characters; a code is at most ${MAX_CODE_LENGTH}`);
      if (block.value.trim() === "") throw new Error(`renderEmail: ${where}.value is empty`);
      return block;
    case "details":
      if (!Array.isArray(block.rows)) throw new Error(`renderEmail: ${where}.rows must be an array`);
      block.rows.forEach((row, rowIndex) => {
        checkText(row.label, `${where}.rows[${rowIndex}].label`);
        checkText(row.value, `${where}.rows[${rowIndex}].value`);
        if (row.quantity !== undefined) checkText(String(row.quantity), `${where}.rows[${rowIndex}].quantity`);
      });
      if (block.total) {
        checkText(block.total.label, `${where}.total.label`);
        checkText(block.total.value, `${where}.total.value`);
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
          checkText(cell?.label, `${at}.label`);
          checkText(cell.value, `${at}.value`);
          if (cell.note !== undefined) checkText(cell.note, `${at}.note`);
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
      checkText(block.alt, `${where}.alt`);
      for (const field of ["width", "height"] as const) {
        const value = block[field];
        if (!Number.isInteger(value) || value <= 0) {
          throw new Error(`renderEmail: ${where}.${field} must be a whole number of px, got ${JSON.stringify(value)}`);
        }
      }
      return { ...block, url };
    }
    case "signature":
      checkText(block.name, `${where}.name`);
      if (block.role !== undefined) checkText(block.role, `${where}.role`);
      return block;
    case "trustedHtml":
      checkString(block.html, `${where}.html`);
      checkText(block.text, `${where}.text`);
      if (/<\s*(script|link|style|iframe|object|embed|form)\b/i.test(block.html)) {
        throw new Error(`renderEmail: ${where}.html may not contain <script>, <link>, <style>, <iframe>, <object>, <embed> or <form>`);
      }
      return block;
    default:
      throw new Error(`renderEmail: ${where} is not a block; build blocks with the functions in @mrmeg/email`);
  }
}
