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

// C0 controls, DEL and the line and paragraph separators: never valid in a header
// or a one-line field, and the start of a header injection when they are.
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const CONTROL_PATTERN = /[\u0000-\u001F\u007F\u2028\u2029]/;

/** Throws when `value` holds a line break or another control character. */
export function assertPlainLine(value: string, context: string): void {
  if (CONTROL_PATTERN.test(value)) throw new Error(`${context} must be one line with no control characters`);
}

const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]+$/;

/** Returns the trimmed address or throws with `context` named. */
export function assertEmailAddress(value: unknown, context: string): string {
  const address = typeof value === "string" ? value.trim() : "";
  if (!EMAIL_PATTERN.test(address) || CONTROL_PATTERN.test(address)) {
    throw new Error(`${context} must be an email address, got ${JSON.stringify(value)}`);
  }
  return address;
}

// No userinfo: in `https://acme.com@evil.example/` the host is evil.example, so an
// `@` before the path never passes.
const URL_PATTERN = /^(https?):\/\/(\[[0-9A-Fa-f:.]+\]|[^\s/?#:@[\]]+)(?::(\d{1,5}))?(?:[/?#]\S*)?$/;
const LOOPBACK_HOSTS = new Set(["localhost", "[::1]"]);
const LOOPBACK_IPV4 = /^127(\.\d{1,3}){3}$/;
// Characters that never belong in a URL we write into an attribute or a header.
const UNSAFE_URL_CHARACTERS = /["<>\\`{}|^\s]/;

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
  const match = URL_PATTERN.exec(url);
  const shown = JSON.stringify(value);
  if (!match || UNSAFE_URL_CHARACTERS.test(url) || CONTROL_PATTERN.test(url)) {
    throw new Error(`${context} must be an absolute https URL, got ${shown}`);
  }
  const scheme = match[1];
  const host = (match[2] ?? "").toLowerCase();
  const loopback = LOOPBACK_HOSTS.has(host) || LOOPBACK_IPV4.test(host);
  if (loopback) {
    if (!rules.allowInsecureUrls) {
      // The hint only where the option exists: a brand's URLs are always public.
      const hint = "allowInsecureUrls" in rules ? " (allowInsecureUrls permits it in local development only)" : "; use the public https origin";
      throw new Error(`${context} points at ${host}, which no reader can open, got ${shown}${hint}`);
    }
    return url;
  }
  if (scheme !== "https") throw new Error(`${context} must be an absolute https URL, got ${shown}`);
  if (!host.includes(".")) throw new Error(`${context} must name a public host, got ${shown}`);
  return url;
}

/** Template placeholders a renderer never filled: `{{name}}`, `{{ name }}`, or a stray `{{`. */
export function hasUnresolvedPlaceholder(value: string): boolean {
  return value.includes("{{");
}
