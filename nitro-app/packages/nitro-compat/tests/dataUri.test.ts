import { describe, expect, test } from 'bun:test'
import { decodeBase64, decodeDataUri, isDataUri } from '../src/rn/dataUri'

const bytesOf = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer))

describe('decodeBase64', () => {
  test('decodes every padding length', () => {
    expect(Array.from(decodeBase64('TQ=='))).toEqual([77])
    expect(Array.from(decodeBase64('TWE='))).toEqual([77, 97])
    expect(Array.from(decodeBase64('TWFu'))).toEqual([77, 97, 110])
  })

  test('reads text without padding and skips line breaks', () => {
    expect(Array.from(decodeBase64('TQ'))).toEqual([77])
    expect(Array.from(decodeBase64('TW\nFu\r\n'))).toEqual([77, 97, 110])
  })

  test('reads the URL-safe alphabet', () => {
    expect(Array.from(decodeBase64('-_8'))).toEqual([251, 255])
    expect(Array.from(decodeBase64('+/8='))).toEqual([251, 255])
  })

  test('matches the platform decoder on every byte value', () => {
    const all = Uint8Array.from({ length: 256 }, (_, index) => index)
    expect(Array.from(decodeBase64(Buffer.from(all).toString('base64')))).toEqual(Array.from(all))
  })

  test('refuses a character outside the alphabet and a length no encoder writes', () => {
    expect(() => decodeBase64('TW*u')).toThrow('not a base64 character')
    expect(() => decodeBase64('TWFuT')).toThrow('cut short')
  })
})

describe('decodeDataUri', () => {
  test('decodes a base64 PNG header', () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const uri = `data:image/png;base64,${Buffer.from(png).toString('base64')}`
    expect(bytesOf(decodeDataUri(uri))).toEqual(Array.from(png))
  })

  test('decodes percent-encoded text as UTF-8', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>é ✓ 😀</text></svg>'
    const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    expect(Buffer.from(decodeDataUri(uri)).toString('utf8')).toBe(svg)
  })

  test('accepts a header with no media type', () => {
    expect(bytesOf(decodeDataUri('data:,A%20B'))).toEqual([65, 32, 66])
    expect(bytesOf(decodeDataUri('data:;base64,TWFu'))).toEqual([77, 97, 110])
  })

  test('refuses what is not a data URI', () => {
    expect(() => decodeDataUri('https://example.com/a.png')).toThrow('data URI')
    expect(() => decodeDataUri('data:image/png;base64')).toThrow('data URI')
  })
})

test('isDataUri ignores the case of the scheme', () => {
  expect(isDataUri('DATA:image/png;base64,AA==')).toBe(true)
  expect(isDataUri('https://example.com/data:')).toBe(false)
})
