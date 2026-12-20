/**
 * The bytes of a `data:` URI. NitroUI's `fetch` reads `http` and `https` only, and its Hermes has no `atob`,
 * so an image given inline is decoded here.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const VALUES = new Map<string, number>()
for (let index = 0; index < ALPHABET.length; index++) VALUES.set(ALPHABET.charAt(index), index)
// The URL-safe alphabet, which a JWT uses and some encoders write into data URIs.
VALUES.set('-', 62)
VALUES.set('_', 63)

/** Decodes standard or URL-safe base64, with or without padding. White space is skipped. */
export function decodeBase64(text: string): Uint8Array {
  const clean = text.replace(/[\s=]/g, '')
  if (clean.length % 4 === 1) throw new Error('The base64 text is cut short.')
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4))
  let written = 0
  let buffer = 0
  let bits = 0
  for (let index = 0; index < clean.length; index++) {
    const value = VALUES.get(clean.charAt(index))
    if (value === undefined) throw new Error(`"${clean.charAt(index)}" is not a base64 character.`)
    buffer = (buffer << 6) | value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes[written++] = (buffer >> bits) & 0xff
    }
  }
  return bytes
}

function utf8(text: string): Uint8Array {
  const bytes: number[] = []
  for (const character of text) {
    const code = character.codePointAt(0) as number
    if (code < 0x80) bytes.push(code)
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
  }
  return Uint8Array.from(bytes)
}

export function isDataUri(uri: string): boolean {
  return uri.slice(0, 5).toLowerCase() === 'data:'
}

/** The payload of `data:[<type>][;base64],<payload>`: base64 when it says so, percent-encoded text otherwise. */
export function decodeDataUri(uri: string): ArrayBuffer {
  const comma = uri.indexOf(',')
  if (!isDataUri(uri) || comma === -1) throw new Error('Expected a data URI with a comma before its payload.')
  const header = uri.slice(5, comma)
  const payload = uri.slice(comma + 1)
  const bytes = /;base64$/i.test(header) ? decodeBase64(payload) : utf8(decodeURIComponent(payload))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
