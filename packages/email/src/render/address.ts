/** Byte lengths and RFC 2047 addresses, without TextEncoder or Buffer. */

/** UTF-8 byte length without TextEncoder. */
export function utf8Length(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const point = char.codePointAt(0) ?? 0;
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export function utf8Bytes(value: string): number[] {
  const out: number[] = [];
  for (const char of value) {
    const point = char.codePointAt(0) ?? 0;
    if (point < 0x80) out.push(point);
    else if (point < 0x800) out.push(0xc0 | (point >> 6), 0x80 | (point & 63));
    else if (point < 0x10000) out.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 63), 0x80 | (point & 63));
    else out.push(0xf0 | (point >> 18), 0x80 | ((point >> 12) & 63), 0x80 | ((point >> 6) & 63), 0x80 | (point & 63));
  }
  return out;
}

export const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function base64(bytes: number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    out += BASE64[(n >> 18) & 63] as string;
    out += BASE64[(n >> 12) & 63] as string;
    out += i + 1 < bytes.length ? (BASE64[(n >> 6) & 63] as string) : "=";
    out += i + 2 < bytes.length ? (BASE64[n & 63] as string) : "=";
  }
  return out;
}

/**
 * RFC 2047 caps an encoded word at 75 characters: `=?UTF-8?B?` and `?=` take 12,
 * leaving 60 base64 characters, which hold 45 bytes.
 */
export const ENCODED_WORD_BYTES = 45;

/**
 * `"Name" <email>`. A name outside ASCII becomes RFC 2047 encoded words, which
 * SES and every MTA expect in a From header: as many as it takes to keep each at
 * 75 characters or fewer, split between characters (never inside one), joined by
 * a space that decoding drops.
 */
export function formatAddress(name: string, email: string): string {
  // eslint-disable-next-line no-control-regex -- ASCII test
  if (/^[\x20-\x7E]*$/.test(name) && !name.includes("=?")) return `"${name.replace(/(["\\])/g, "\\$1")}" <${email}>`;
  const words: string[] = [];
  let bytes: number[] = [];
  for (const char of name) {
    const charBytes = utf8Bytes(char);
    if (bytes.length > 0 && bytes.length + charBytes.length > ENCODED_WORD_BYTES) {
      words.push(`=?UTF-8?B?${base64(bytes)}?=`);
      bytes = [];
    }
    bytes.push(...charBytes);
  }
  if (bytes.length > 0) words.push(`=?UTF-8?B?${base64(bytes)}?=`);
  return `${words.join(" ")} <${email}>`;
}
