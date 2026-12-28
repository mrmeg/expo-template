/**
 * `renderEmail`: blocks and a brand in, subject, HTML, plain text and headers out.
 *
 * The HTML is built for mail clients, not browsers: nested `role="presentation"`
 * tables, every style inline as the light baseline, and three `<style>` blocks that
 * only add the phone-width rules, a `prefers-color-scheme: dark` layer, and the
 * same layer for Outlook (a client that drops one block keeps the others). No scripts, no external CSS,
 * no web fonts (the brand's family is named first and system faces follow), and
 * for Outlook on Windows an MSO-only fixed-width wrapper that keeps the column and
 * the 96 DPI setting that keeps images at their size. The plain-text part carries
 * the same words and every URL.
 *
 * Where it happens, all under `render/`: `check` (refusals), `layout` (tokens to
 * px), `blocksHtml`, `plainText`, `footer`, `document`, `address`, `types`.
 */
import { assertRenderableBrand, isDefinedBrand, normalizeHex, type EmailColors } from "./brand";
import { formatAddress, utf8Length } from "./render/address";
import { checkBlock, checkHref, checkString, type Checks } from "./render/check";
import { documentHtml } from "./render/document";
import { footerParts, footerText } from "./render/footer";
import { CARD_WIDTH, LETTER_WIDTH, senderFill, typeSteps, type ButtonColors, type Theme } from "./render/layout";
import { blockText } from "./render/plainText";
import { footerCopy, MAX_HTML_BYTES, MAX_SUBJECT_LENGTH, type EmailUnsubscribe, type FooterCopy, type RenderedEmail, type RenderEmailInput } from "./render/types";
import { cleanText, noEncodedWords, oneLine, truncate } from "./text";
import { assertHttpsUrl, assertPlainLine, shown } from "./validate";

export { formatAddress, utf8Length } from "./render/address";
export { footerCopy, MAX_HTML_BYTES, MAX_SUBJECT_LENGTH } from "./render/types";
export type { EmailKind, EmailMode, EmailSender, EmailUnsubscribe, FooterCopy, RenderEmailInput, RenderedEmail } from "./render/types";

const MAX_LANG_LENGTH = 35;
const LANG_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;
/** Languages written right to left, by primary subtag. */
const RTL_LANGUAGES = new Set(["ar", "he", "fa", "ur"]);

/** Renders one email. Throws, naming the block and field, on anything that would send a broken one. */
export function renderEmail(input: RenderEmailInput): RenderedEmail {
  const email = buildEmail(input, input.literalText !== true);
  const bytes = utf8Length(email.html);
  if (bytes > MAX_HTML_BYTES) {
    throw new Error(`renderEmail: the HTML is ${bytes} bytes; Gmail clips messages over about 102 KB, so keep it under ${MAX_HTML_BYTES}`);
  }
  return email;
}

/**
 * The render without the size check. `placeholders: false` takes `{{` in text as
 * text, for `renderTemplate`, whose words were checked before the data went in.
 */
export function buildEmail(input: RenderEmailInput, placeholders: boolean): RenderedEmail {
  const { brand } = input;
  if (!isDefinedBrand(brand)) {
    throw new Error("renderEmail: brand must come from defineEmailBrand(); store its input as JSON, never its result");
  }
  assertRenderableBrand(brand, "renderEmail");
  if (input.mode !== "product" && input.mode !== "letter") {
    throw new Error(`renderEmail: mode must be "product" or "letter", got ${JSON.stringify(input.mode)}`);
  }
  if (input.kind !== "transactional" && input.kind !== "bulk") {
    throw new Error(`renderEmail: kind must be "transactional" or "bulk", got ${JSON.stringify(input.kind)}`);
  }
  const rules: Checks = { allowInsecureUrls: input.allowInsecureUrls === true, placeholders };

  const typed = checkString(input.subject, "subject", placeholders);
  // With literalText the subject holds someone's words: an invisible character must not stop it.
  const plain = (placeholders ? typed.replace(/[\u202A-\u202E]/g, "") : oneLine(cleanText(typed))).replace(/\s+/g, " ").trim();
  if (plain === "") throw new Error("renderEmail: subject is empty");
  if (plain.length > MAX_SUBJECT_LENGTH) {
    throw new Error(`renderEmail: subject is ${plain.length} characters; keep it to ${MAX_SUBJECT_LENGTH}`);
  }
  const subject = truncate(noEncodedWords(plain), MAX_SUBJECT_LENGTH);
  assertPlainLine(subject, "renderEmail: subject");
  const preheader = checkString(input.preheader, "preheader", placeholders).replace(/\s+/g, " ").trim();
  if (input.footerNote !== undefined) checkString(input.footerNote, "footerNote", placeholders);
  const lang = input.lang ?? "en";
  if (lang.length > MAX_LANG_LENGTH || !LANG_PATTERN.test(lang)) throw new Error(`renderEmail: lang must be a language tag such as "en" or "pt-BR", got ${shown(lang)}`);
  const dir = input.dir ?? (RTL_LANGUAGES.has((lang.split("-")[0] ?? "").toLowerCase()) ? "rtl" : "ltr");
  if (dir !== "ltr" && dir !== "rtl") throw new Error(`renderEmail: dir must be "ltr" or "rtl", got ${shown(input.dir)}`);

  if (!Array.isArray(input.blocks)) throw new Error("renderEmail: blocks must be an array");
  // From here on, the checked copies: every URL is the value that passed.
  const blocks = input.blocks.map((block, index) => checkBlock(block, index, rules));

  const words: FooterCopy = { ...footerCopy };
  for (const [key, value] of Object.entries(input.footerCopy ?? {})) {
    if (!Object.hasOwn(footerCopy, key)) throw new Error(`renderEmail: footerCopy.${key} is not one of its words (${Object.keys(footerCopy).join(", ")})`);
    if (value === undefined) continue;
    for (const [token, name] of checkString(value, `footerCopy.${key}`).matchAll(/\{([A-Za-z]+)\}/g)) {
      if (!["product", "url", "email"].includes(name as string)) throw new Error(`renderEmail: footerCopy.${key} uses ${token}; it takes {product}, {url} and {email}`);
    }
    words[key as keyof FooterCopy] = value;
  }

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
  const { light, dark } = brand.colors;

  let sender: Theme["sender"];
  let buttonColors = (colors: EmailColors): ButtonColors => ({ fill: colors.accent, label: colors.accentText, edge: colors.buttonBorder });
  if (input.sender) {
    if (letter) throw new Error("renderEmail: sender needs product mode; a letter has no header to lead");
    const name = checkString(input.sender.name, "sender.name", placeholders).replace(/\s+/g, " ").trim();
    if (name === "") throw new Error("renderEmail: sender.name is empty");
    const color = normalizeHex(input.sender.color, "sender.color", "renderEmail");
    sender = { name, light: senderFill(color, light, light.page), dark: senderFill(color, dark, dark.page) };
    buttonColors = (colors) => senderFill(color, colors, open ? colors.page : colors.card);
  }
  const theme: Theme = {
    brand,
    light,
    mode,
    open,
    button: { light: buttonColors(light), dark: buttonColors(dark) },
    sender,
    start: dir === "rtl" ? "right" : "left",
    end: dir === "rtl" ? "left" : "right",
    contentWidth: letter ? LETTER_WIDTH : open ? CARD_WIDTH : CARD_WIDTH - brand.spacing.xl * 2,
    space: brand.spacing,
    noTrack: input.noTracking ? " ses:no-track" : "",
    ...typeSteps(brand, letter, open),
  };

  // A code email keeps the code the only run of digits (what mail clients key
  // one-time-code detection on), so its footer leaves the postal address out.
  // Bulk mail always shows it.
  const hasCode = blocks.some((block) => block.kind === "code");
  const parts = footerParts({ ...input, unsubscribe }, theme, words, hasCode && input.kind !== "bulk");

  const html = documentHtml({ theme, subject, preheader, lang, dir, blocks, parts });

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
