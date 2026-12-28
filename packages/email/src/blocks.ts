/**
 * Blocks: the body of an email as plain data, built by the functions below.
 *
 * Nothing here is HTML. Every string a block holds is escaped when the email
 * renders, so a name, a message or an order line can never become markup.
 * `trustedHtml` is the one exception, named so a reviewer can find every use.
 */
import type { CalloutTone } from "./brand";

// Only the functions below set it, to the kind they built, and JSON cannot carry
// it: parsed user input shaped like a block or a link is not one. A spread keeps
// it, and changing a spread's kind does not pass; `trustedHtml` alone loses it to a
// spread. `Symbol.for`, so two copies of the package in one process agree.
const MADE: unique symbol = Symbol.for("@mrmeg/email.made") as never;

/** True for a block or link that this file's functions built, or a copy of one. */
export function isMade(value: object): boolean {
  const made = (value as { [MADE]?: unknown })[MADE];
  return made !== undefined && made === (value as { kind?: unknown }).kind;
}

/** Inline content inside a paragraph, list item, callout or fine print. */
export type Inline = string | BoldInline | LinkInline;

export interface BoldInline {
  kind: "bold";
  text: string;
}

export interface LinkInline {
  readonly [MADE]: "link";
  kind: "link";
  label: string;
  url: string;
}

export interface HeadingBlock {
  readonly [MADE]: "heading";
  kind: "heading";
  text: string;
}

export interface ParagraphBlock {
  readonly [MADE]: "paragraph";
  kind: "paragraph";
  content: Inline[];
}

export interface ListBlock {
  readonly [MADE]: "list";
  kind: "list";
  items: Inline[][];
  ordered: boolean;
}

export interface DividerBlock {
  readonly [MADE]: "divider";
  kind: "divider";
}

export interface FinePrintBlock {
  readonly [MADE]: "finePrint";
  kind: "finePrint";
  content: Inline[];
}

export interface CalloutBlock {
  readonly [MADE]: "callout";
  kind: "callout";
  tone: CalloutTone;
  content: Inline[];
}

export interface ButtonBlock {
  readonly [MADE]: "button";
  kind: "button";
  label: string;
  url: string;
}

export interface CodeBlock {
  readonly [MADE]: "code";
  kind: "code";
  value: string;
}

/** One row of a `details` block. With `quantity`, it reads as item, quantity, amount. */
export interface DetailRow {
  label: string;
  value: string;
  quantity?: number | string;
  /** A value to copy (a password, an id): fixed-width, and one tap selects all of it. */
  copyable?: boolean;
}

export interface DetailsBlock {
  readonly [MADE]: "details";
  kind: "details";
  rows: DetailRow[];
  total?: { label: string; value: string };
}

/** One cell of a `ruled` block: a small label over its value, with an optional note under it. */
export interface RuledCell {
  label: string;
  value: string;
  note?: string;
}

export interface RuledBlock {
  readonly [MADE]: "ruled";
  kind: "ruled";
  rows: RuledCell[][];
}

export interface QuoteBlock {
  readonly [MADE]: "quote";
  kind: "quote";
  text: string;
  cite?: string;
}

export interface ImageBlock {
  readonly [MADE]: "image";
  kind: "image";
  url: string;
  alt: string;
  width: number;
  height: number;
}

export interface SignatureBlock {
  readonly [MADE]: "signature";
  kind: "signature";
  name: string;
  role?: string;
}

export interface TrustedHtmlBlock {
  readonly [MADE]: "trustedHtml";
  kind: "trustedHtml";
  html: string;
  text: string;
}

export type Block =
  | HeadingBlock
  | ParagraphBlock
  | ListBlock
  | DividerBlock
  | FinePrintBlock
  | CalloutBlock
  | ButtonBlock
  | CodeBlock
  | DetailsBlock
  | RuledBlock
  | QuoteBlock
  | ImageBlock
  | SignatureBlock
  | TrustedHtmlBlock;

/** Bold text inside a paragraph, list item, callout or fine print. */
export function bold(text: string): BoldInline {
  return { kind: "bold", text };
}

/** An inline link. `url` must be absolute https (or `mailto:`), checked at render. */
export function link(label: string, url: string): LinkInline {
  return { [MADE]: "link", kind: "link", label, url };
}

/** A heading. The first renders as the email's `h1`, later ones as `h2`. */
export function heading(text: string): HeadingBlock {
  return { [MADE]: "heading", kind: "heading", text };
}

/** A paragraph of plain strings, `bold()` and `link()`. */
export function paragraph(...content: Inline[]): ParagraphBlock {
  return { [MADE]: "paragraph", kind: "paragraph", content };
}

/** A bulleted list, or numbered steps with `{ ordered: true }`. Each item is inline content or an array of it. */
export function list(items: ReadonlyArray<Inline | readonly Inline[]>, options: { ordered?: boolean } = {}): ListBlock {
  return {
    [MADE]: "list",
    kind: "list",
    items: items.map((item) => (Array.isArray(item) ? [...(item as readonly Inline[])] : [item as Inline])),
    ordered: options.ordered === true,
  };
}

/** A hairline between sections. */
export function divider(): DividerBlock {
  return { [MADE]: "divider", kind: "divider" };
}

/** Small muted text: what happens if the reader does nothing, why they got this. */
export function finePrint(...content: Inline[]): FinePrintBlock {
  return { [MADE]: "finePrint", kind: "finePrint", content };
}

/** A tinted box for the one thing the reader must not miss. */
export function callout(tone: CalloutTone, ...content: Inline[]): CalloutBlock {
  return { [MADE]: "callout", kind: "callout", tone, content };
}

/** The email's one filled button. In letter mode it renders as a plain text link. */
export function button(label: string, url: string): ButtonBlock {
  return { [MADE]: "button", kind: "button", label, url };
}

/**
 * The one-time code, in the look the brand's `codeLook` names: the value stays one unbroken text node (letter-spacing
 * draws the gaps) and selects whole on tap. Any string passes, so Cognito's
 * `{####}` does too.
 */
export function code(value: string): CodeBlock {
  return { [MADE]: "code", kind: "code", value };
}

/** Label and value rows for receipts and tickets, with an optional total row. */
export function details(rows: readonly DetailRow[], total?: { label: string; value: string }): DetailsBlock {
  const block: DetailsBlock = { [MADE]: "details", kind: "details", rows: rows.map((row) => ({ ...row })) };
  if (total) block.total = { ...total };
  return block;
}

/**
 * A form's cells between firm lines, like a job ticket or an invoice head: each
 * row holds one cell, or two side by side.
 */
export function ruled(rows: ReadonlyArray<readonly RuledCell[]>): RuledBlock {
  return { [MADE]: "ruled", kind: "ruled", rows: rows.map((row) => row.map((cell) => ({ ...cell }))) };
}

/** Text someone else wrote, such as a contact-form message. Line breaks are kept. */
export function quote(text: string, cite?: string): QuoteBlock {
  const block: QuoteBlock = { [MADE]: "quote", kind: "quote", text };
  if (cite !== undefined) block.cite = cite;
  return block;
}

/** An image at most the card's width. `url` must be absolute https; `alt` describes it. */
export function image(options: { url: string; alt: string; width: number; height: number }): ImageBlock {
  return { [MADE]: "image", kind: "image", url: options.url, alt: options.alt, width: options.width, height: options.height };
}

/** A sender's name and, optionally, role, for mail written as from a person. */
export function signature(options: { name: string; role?: string }): SignatureBlock {
  const block: SignatureBlock = { [MADE]: "signature", kind: "signature", name: options.name };
  if (options.role !== undefined) block.role = options.role;
  return block;
}

/**
 * The single escape hatch: `html` goes into the email unescaped and `text` into
 * the plain-text part. Only for markup you wrote and reviewed; never for
 * anything a user typed.
 *
 * Only the object this returns is trusted. A copy is refused at render, so
 * `{ ...block, ...data }` cannot put someone's `html` in a reviewed block.
 *
 * The HTML is not sanitised. `renderEmail` refuses a few tags (`<script>`,
 * `<style>`, `<iframe>` and the like) to catch a mistake, but that check is not a
 * safety net: attributes, event handlers, `javascript:` links and broken markup
 * all pass, so whatever reaches `html` reaches the reader.
 */
export function trustedHtml(html: string, text: string): TrustedHtmlBlock {
  const block = { kind: "trustedHtml", html, text };
  // Frozen, and the mark is not enumerable: no copy or later change passes.
  Object.defineProperty(block, MADE, { value: "trustedHtml" });
  return Object.freeze(block) as TrustedHtmlBlock;
}
