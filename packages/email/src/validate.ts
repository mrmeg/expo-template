/**
 * The checks and escapes every other module shares. No `URL` or `TextEncoder`:
 * the main entry has to run with no DOM or Node globals typed in.
 */

/** Text for HTML text nodes and attribute values alike. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// C0 and C1 controls, DEL and the line and paragraph separators: never valid in a header
// or a one-line field, and the start of a header injection when they are.
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const CONTROL_PATTERN = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/;

/** Throws when `value` holds a line break or another control character. */
export function assertPlainLine(value: string, context: string): void {
  if (CONTROL_PATTERN.test(value)) throw new Error(`${context} must be one line with no control characters`);
}

/** A value as an error may show it: short, and nothing that rewrites a log line. */
export function shown(value: unknown): string {
  if (typeof value !== "string") return `a ${value === null ? "null" : typeof value}`;
  const cut = value.length > 80 ? `${value.slice(0, 80)}...` : value;
  return JSON.stringify(cut).replace(/[^ -~]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/** A URL as an error may show it: scheme and host. The path, query and fragment hold live tokens. */
export function shownUrl(value: unknown): string {
  if (typeof value !== "string") return shown(value);
  const url = value.slice(0, 300).trim();
  const match = /^([a-z][a-z0-9+.-]*:\/\/)?([^/?#\s]*)(.?)/i.exec(url);
  const origin = `${match?.[1] ?? ""}${(match?.[2] ?? "").replace(/^.*@/, "...@")}`;
  // No host to show: a known scheme alone, and nothing at all of a relative URL.
  if (!match?.[1]) {
    const scheme = /^(?:mailto|tel|sms|javascript|data|file|https?):/i.exec(url)?.[0];
    return shown(scheme ? `${scheme}...` : "a relative URL");
  }
  return shown(match?.[3] ? `${origin}/...` : origin);
}

const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]+$/;

/** Returns the trimmed address or throws with `context` named. */
export function assertEmailAddress(value: unknown, context: string): string {
  const address = typeof value === "string" ? value.trim() : "";
  if (!EMAIL_PATTERN.test(address) || CONTROL_PATTERN.test(address)) {
    throw new Error(`${context} must be an email address, got ${shown(value)}`);
  }
  return address;
}

// Dot-atoms and DNS labels: narrower than EMAIL_PATTERN, because SES refuses the rest in a header.
const REPLYABLE_LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const REPLYABLE_LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

/** True when an address can go into a header as it is, and every mail parser reads the same mailbox. */
export function isSafeAddress(address: string): boolean {
  if (address.length > 254) return false;
  const [local = "", domain = "", ...rest] = address.split("@");
  // `=?…?=` is an encoded word, which some parsers decode into another address.
  if (rest.length > 0 || local.length > 64 || local.includes("=?") || !REPLYABLE_LOCAL.test(local)) return false;
  const labels = domain.split(".");
  return labels.length > 1 && labels.every((label) => REPLYABLE_LABEL.test(label)) && /[A-Za-z]/.test(labels[labels.length - 1] as string);
}

// No userinfo: in `https://acme.com@evil.example/` the host is evil.example, so an
// `@` before the path never passes.
const URL_PATTERN = /^(https?):\/\/(\[[0-9A-Fa-f:.]+\]|[^\s/?#:@[\]]+)(?::(\d{1,5}))?(?:[/?#]\S*)?$/;
const LOOPBACK_HOSTS = new Set(["localhost", "[::1]"]);
const LOOPBACK_IPV4 = /^127(\.\d{1,3}){3}$/;
// Characters that never belong in a URL we write into an attribute or a header.
/** Far past any real link; much longer stops the email, or the process. */
const MAX_URL_LENGTH = 8000;
const INTERNAL_SUFFIX = /(?:^|\.)(?:localhost|localdomain|local|internal|home\.arpa)$/;
const UNSAFE_URL_CHARACTERS = /["<>\\`{}|^\s]/;

/** A dotted quad outside the private, loopback, link-local and reserved ranges. */
function isPublicIpv4(host: string): boolean {
  const parts = host.split(".");
  // Only the plain form: `127.1`, `0x7f.0.0.1` and `0177.0.0.1` are all loopback in a browser.
  if (parts.length !== 4 || !parts.every((part) => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)) return false;
  const [a, b] = parts.map(Number) as [number, number];
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100) return b < 64 || b > 127;
  if (a === 169) return b !== 254;
  if (a === 172) return b < 16 || b > 31;
  if (a === 192) return b !== 168;
  if (a === 198) return b !== 18 && b !== 19;
  return true;
}

/** Judges the host a browser would open: width variants folded, a trailing dot dropped. */
function isPublicHost(written: string): boolean {
  // IPv6: global unicast (2000::/3) only.
  if (written.startsWith("[")) {
    const groups = written.slice(1, -1).split(":");
    if (!/^\[[23][0-9a-f]{3}:[0-9a-f:]*\]$/.test(written) || written.startsWith("[2002:")) return false;
    const gaps = written.split("::").length - 1;
    return !written.includes(":::") && groups.length <= 8 && groups.every((group) => group.length <= 4) && (gaps === 1 || (gaps === 0 && groups.length === 8));
  }
  if (/[%\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(written)) return false;
  const host = written.normalize("NFKC").replace(/\u3002/g, ".").toLowerCase().replace(/\.$/, "");
  if (/[/\\?#@:[\]]/.test(host)) return false;
  const labels = host.split(".");
  if (labels.length < 2 || labels.includes("")) return false;
  const last = labels[labels.length - 1] as string;
  // A numeric last label makes the whole host an IPv4 address.
  if (/^(?:\d+|0x[0-9a-f]*)$/.test(last)) return isPublicIpv4(host);
  return !INTERNAL_SUFFIX.test(host);
}

export interface UrlRules {
  /** Permit `http://localhost` (and loopback hosts) for local development. */
  allowInsecureUrls?: boolean;
}

/**
 * Returns the trimmed `value` when it is an absolute https URL on a public host, or
 * throws with `context` named; write the returned value, never the input.
 * `allowInsecureUrls` also lets loopback hosts through, over http or https;
 * nothing else is ever accepted, so a link that fell back to
 * `http://localhost:3000` fails here instead of reaching an inbox.
 */
export function assertHttpsUrl(value: unknown, context: string, rules: UrlRules = {}): string {
  const url = typeof value === "string" ? value.trim() : "";
  // As written into HTML, where each & takes five characters.
  if (url.length > MAX_URL_LENGTH || url.length + url.split("&").length * 4 > MAX_URL_LENGTH) throw new Error(`${context} must be at most ${MAX_URL_LENGTH} characters, got ${url.length}`);
  const match = URL_PATTERN.exec(url);
  const got = shownUrl(value);
  if (!match || UNSAFE_URL_CHARACTERS.test(url) || CONTROL_PATTERN.test(url)) {
    throw new Error(`${context} must be an absolute https URL, got ${got}`);
  }
  const scheme = match[1];
  const host = (match[2] ?? "").toLowerCase();
  const loopback = LOOPBACK_HOSTS.has(host) || LOOPBACK_IPV4.test(host);
  if (loopback) {
    if (!rules.allowInsecureUrls) {
      // The hint only where the option exists: a brand's URLs are always public.
      const hint = "allowInsecureUrls" in rules ? " (allowInsecureUrls permits it in local development only)" : "; use the public https origin";
      throw new Error(`${context} points at ${host}, which no reader can open, got ${got}${hint}`);
    }
    return url;
  }
  if (scheme !== "https") throw new Error(`${context} must be an absolute https URL, got ${got}`);
  if (match[3] !== undefined && Number(match[3]) > 65535) throw new Error(`${context} must be an absolute https URL, got ${got}`);
  if (!isPublicHost(host)) throw new Error(`${context} must name a public host, got ${got}`);
  return url;
}

/** Template placeholders a renderer never filled: `{{name}}`, `{{ name }}`, or a stray `{{`. */
export function hasUnresolvedPlaceholder(value: string): boolean {
  return value.includes("{{");
}
