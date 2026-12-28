/**
 * What happens to text from outside the app (a name, a message, an error) before
 * it goes into an email. Escaping is the renderer's job; this is about shape.
 */

// The C0 and C1 controls that are not whitespace or a line break, and DEL.
// eslint-disable-next-line no-control-regex -- stripping control characters is the point
const INVISIBLE_CONTROLS = /[\u0000-\u0008\u000E-\u001B\u001F\u007F-\u0084\u0086-\u009F]/g;
// Embeddings and overrides, which show text backwards. The marks and isolates that mixed-direction text needs stay.
const BIDI_OVERRIDES = /[\u202A-\u202E]/g;
// Half of a surrogate pair on its own, which is not text and which SES refuses.
const LONE_SURROGATE = /\p{Surrogate}/gu;

/** Every character some mail client starts a new line at. */
// eslint-disable-next-line no-control-regex -- the separators are control characters
export const LINE_BREAK = /\r\n?|[\n\v\f\u001C-\u001E\u0085\u2028\u2029]/;

/** Control characters and broken surrogates out; line breaks stay. */
export function cleanText(value: string): string {
  return value.replace(INVISIBLE_CONTROLS, "").replace(BIDI_OVERRIDES, "").replace(LONE_SURROGATE, "\uFFFD");
}

/**
 * Every run of whitespace, line breaks included, as one space, so a value cannot
 * start a line of its own (a fake instruction and a link under the real ones).
 */
export function oneLine(value: string): string {
  // eslint-disable-next-line no-control-regex -- U+001C to U+001E and U+0085 break lines and are not in \s
  return value.replace(/[\s\u001C-\u001E\u0085]+/g, " ").trim();
}

/** At most `max` UTF-16 units, cut at a word where one is near, never inside a character, with an ellipsis. */
export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, "");
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * At most `max` UTF-16 units with the middle cut out: a warning the app wrote
 * after someone's padded value ("If this wasn't you...") is still there.
 */
export function truncateMiddle(value: string, max: number): string {
  if (value.length <= max) return value;
  if (max < 16) return truncate(value, max);
  const tail = Math.floor(max / 3);
  const head = value.slice(0, max - tail - 3).replace(/[\uD800-\uDBFF]$/, "");
  const end = value.slice(value.length - tail).replace(/^[\uDC00-\uDFFF]/, "");
  return `${head} \u2026 ${end}`;
}

/** An encoded word (`=?utf-8?q?...?=`), which mail clients decode in headers, can no longer start. */
export function noEncodedWords(value: string): string {
  return value.replace(/=\?/g, "= ?");
}

// eslint-disable-next-line no-misleading-character-class -- each code point is meant on its own
const INVISIBLE = /(?![\u200C\u200D\uFE0E\uFE0F])[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;
// eslint-disable-next-line no-misleading-character-class -- each code point is meant on its own
const JOINERS = /[\u200C\u200D\uFE0E\uFE0F]+/g;
const VISIBLE_ASCII = /[!-~]/;
// Nine digits or more, however they are spread out: any script's digits, any dash.
const PHONE = /\+?\p{Nd}(?:[\s().\u002F\\\p{Pd}]*\p{Nd}){8,}/gu;
// A date, with or without the hour that follows it (the minutes come after a colon).
const DATE = /^(?:(?:19|20)\d\d-\d\d?-\d\d?|\d\d?[./-]\d\d?[./-](?:19|20)\d\d)(?:[ T]\d\d?)?$/;
const MAX_UNLINKED = 5000;
// Starts only where a run of digits does, or a long run is retried from every digit.
const DOTTED_NUMBERS = /(?<!\d)\d+(?:\.\d+){3,}/g;
const SCHEME_URL = /[a-z][a-z0-9+.-]{0,20}:\/\/\S*/gi;
const LINKING_DOT = /[.\u2024](?=[\p{M}\u200C\u200D]*\p{L}[\p{M}\u200C\u200D]*\p{L})/gu;

/**
 * Words one user chose that reach another person under the brand (a name, an
 * invite note), made so that no mail client links them: URLs and phone numbers
 * go, and what else would autolink gets a space. At most `max` characters; may
 * return "".
 *
 * Read as a browser reads a host (NFKC, invisibles out), or the filter and the
 * link would disagree. Every rule leaves at least a space behind, so none can
 * join up a link that the one before it broke.
 */
export function unlinked(value: string, max: number): string {
  const limit = Math.min(max, MAX_UNLINKED);
  const seen = cleanText(value.slice(0, limit * 4))
    // NFKC reorders a run of combining marks, and a long one takes quadratic time.
    .replace(/\p{M}{31,}/gu, (run) => run.slice(0, 30))
    .normalize("NFKC").replace(INVISIBLE, "");
  // Joiners stay for emoji and the scripts that need them, never inside ASCII.
  const read = seen.replace(JOINERS, (run, at: number) =>
    VISIBLE_ASCII.test(seen.charAt(at - 1)) || VISIBLE_ASCII.test(seen.charAt(at + run.length)) ? "" : run,
  );
  const plain = read
    .replace(DOTTED_NUMBERS, (run) => run.replace(/\./g, " "))
    .replace(SCHEME_URL, " ")
    .replace(/([a-z]):(?=\S)/gi, "$1: ")
    .replace(/\/{2,}/g, "/")
    .replace(/\\{2,}/g, "\\")
    .replace(/(\p{L})\.(?=\d)/gu, "$1 ")
    .replace(LINKING_DOT, " ")
    .replace(/\u3002(?=\S)/g, "\u3002 ");
  const tidy = plain.split(LINE_BREAK).map((line) => line.replace(/[^\S\n]+/g, " ").trim()).join("\n");
  // Last, on the text as it will read: collapsing spaces is what lines a number up.
  const shown = tidy.replace(PHONE, (run) => (DATE.test(run) ? run : " ... "));
  const lines = shown.split("\n").map((line) => line.replace(/ +/g, " ").trim());
  return truncate(lines.join("\n").trim(), limit);
}
