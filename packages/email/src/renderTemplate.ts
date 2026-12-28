/**
 * How the default templates render. Their data is other people's words, so it can
 * never stop an email: a `{{` in it is text (`copyReader` checks the template's own
 * words), and what is too long is cut with an ellipsis instead of refused.
 * Mistakes in code still throw: a bad URL, an empty code, bulk without unsubscribe.
 */
import type { EmailBrand } from "./brand";
import { paragraph, type Block, type DetailRow, type Inline, type RuledCell } from "./blocks";
import { buildEmail, MAX_HTML_BYTES, MAX_SUBJECT_LENGTH, utf8Length, type RenderEmailInput, type RenderedEmail } from "./render";
import { cleanText, noEncodedWords, oneLine, truncate, truncateMiddle } from "./text";

/**
 * Tried in order until the HTML fits under Gmail's clip; an ordinary email fits the
 * first. `chars` is per field, `count` per list of blocks, rows, items or spans.
 */
const LIMITS = [
  { chars: 50_000, count: 500 },
  { chars: 12_000, count: 100 },
  { chars: 3000, count: 40 },
  { chars: 500, count: 20 },
  { chars: 100, count: 8 },
  { chars: 40, count: 4 },
] as const;

type Limit = (typeof LIMITS)[number];

/** Not a string: returned as it is, for the renderer to name in its error. */
function clip<T>(value: T, max: number): T {
  return typeof value === "string" ? (cleanText(truncate(value, max)) as T) : value;
}

/** The first and the last of a list that is too long; the app's own words are at the ends. */
function ends<T>(items: readonly T[], count: number, cut: T): T[] {
  if (items.length <= count) return [...items];
  const tail = Math.min(count - 1, Math.max(3, Math.floor(count / 4)));
  return [...items.slice(0, Math.max(1, count - tail)), cut, ...items.slice(items.length - tail)];
}

function spanText(item: Inline): string {
  const text = typeof item === "string" ? item : item?.kind === "bold" ? item.text : item?.label;
  return typeof text === "string" ? text : "";
}

/** The longest spans give way first, so one padded value never costs the words around it. */
function clipInline(content: Inline[], limit: Limit): Inline[] {
  if (!Array.isArray(content)) return content;
  const items = ends<Inline>(content, limit.count, "…");
  const lengths = items.map((item) => spanText(item).length).sort((a, b) => a - b);
  let left: number = limit.chars;
  let each: number = limit.chars;
  for (let index = 0; index < lengths.length; index += 1) {
    const share = Math.floor(left / (lengths.length - index));
    const length = lengths[index] as number;
    if (length > share) {
      each = Math.max(1, share);
      break;
    }
    left -= length;
  }
  const cut = (text: string): string => (typeof text === "string" ? cleanText(truncateMiddle(text, each)) : text);
  return items.map((item) => {
    if (typeof item === "string") return cut(item);
    if (item?.kind === "bold") return { ...item, text: cut(item.text) };
    if (item?.kind === "link") return { ...item, label: cut(item.label) };
    return item;
  });
}

function clipBlock(block: Block, limit: Limit): Block {
  const short = Math.min(limit.chars, 300);
  switch (block?.kind) {
    case "heading":
      return { ...block, text: clip(block.text, short) };
    case "paragraph":
    case "finePrint":
    case "callout":
      return { ...block, content: clipInline(block.content, limit) };
    case "list": {
      const items = ends<Inline[]>(block.items, limit.count, ["…"]).map((item) => clipInline(item, limit));
      return { ...block, items };
    }
    case "button":
      return { ...block, label: clip(block.label, short) };
    case "details": {
      if (!Array.isArray(block.rows)) return block;
      const rows = ends<DetailRow>(block.rows, limit.count, { label: "…", value: "" }).map((row) => ({
        ...row,
        label: clip(row.label, short),
        value: clip(row.value, limit.chars),
        ...(row.quantity === undefined ? {} : { quantity: clip(row.quantity, short) }),
      }));
      const total = block.total && { label: clip(block.total.label, short), value: clip(block.total.value, short) };
      return total ? { ...block, rows, total } : { ...block, rows };
    }
    case "ruled": {
      if (!Array.isArray(block.rows)) return block;
      const rows = ends<RuledCell[]>(block.rows, limit.count, [{ label: "…", value: "" }]).map((cells) =>
        Array.isArray(cells)
          ? cells.map((cell) => ({
              ...cell,
              label: clip(cell?.label, short),
              value: clip(cell?.value, limit.chars),
              ...(cell?.note === undefined ? {} : { note: clip(cell.note, short) }),
            }))
          : cells,
      );
      return { ...block, rows };
    }
    case "quote":
      return { ...block, text: clip(block.text, limit.chars), cite: clip(block.cite, short) };
    case "image":
      return { ...block, alt: clip(block.alt, short) };
    case "signature":
      return { ...block, name: clip(block.name, short), role: clip(block.role, short) };
    default:
      // `code` is never cut (half a code is a wrong code), and neither is trustedHtml.
      return block;
  }
}

function clipBlocks(blocks: readonly Block[], limit: Limit): Block[] {
  return ends<Block>(blocks, limit.count, paragraph("…")).map((block) => clipBlock(block, limit));
}

/** A language tag, or `en`: a stored locale (`en_US`, junk) must not stop a security notice. */
function templateLang(lang: string | undefined): string | undefined {
  if (lang === undefined) return undefined;
  if (typeof lang !== "string") return "en";
  const tag = lang.slice(0, 100).replace(/_/g, "-");
  return tag.length <= 35 && /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/.test(tag) ? tag : "en";
}

/** What a template says; the brand and the caller's options supply the rest. */
type TemplateEmail = Pick<
  RenderEmailInput,
  "subject" | "preheader" | "blocks" | "footerNote" | "unsubscribe" | "noTracking"
> &
  Partial<Pick<RenderEmailInput, "mode" | "kind">>;

/** The options every template takes and passes straight through. */
type PassedOptions = Pick<RenderEmailInput, "lang" | "dir" | "footerCopy" | "sender" | "allowInsecureUrls" | "noTracking">;

/** `renderEmail` for a template's own use: a product, transactional email unless it says otherwise. Not exported from the package. */
export function renderTemplate(brand: EmailBrand, options: PassedOptions, email: TemplateEmail): RenderedEmail {
  const { lang: givenLang, dir, footerCopy, sender, allowInsecureUrls, noTracking } = options;
  const input: RenderEmailInput = { mode: "product", kind: "transactional", ...email, brand, dir, footerCopy, allowInsecureUrls };
  if (sender) {
    // The business typed its name; one with nothing to show gives the header back to the brand.
    const name = truncate(oneLine(cleanText(sender.name)), 100);
    if (/[\p{L}\p{N}\p{P}\p{S}]/u.test(name)) input.sender = { name, color: sender.color };
  }
  if (noTracking) input.noTracking = true;
  const subject = truncate(noEncodedWords(oneLine(cleanText(input.subject))) || input.brand.name, MAX_SUBJECT_LENGTH);
  const preheader = truncate(oneLine(cleanText(input.preheader)), 300);
  const footerNote = clip(input.footerNote, 500);
  const lang = templateLang(givenLang);
  for (const limit of LIMITS) {
    const email = buildEmail({ ...input, lang, subject, preheader, footerNote, blocks: clipBlocks(input.blocks, limit) }, false);
    if (utf8Length(email.html) <= MAX_HTML_BYTES) return email;
  }
  throw new Error("renderTemplate: the HTML stays over Gmail's 100 KB limit with its text cut; look for a very long URL, code or trustedHtml");
}
