/**
 * Minimal, zero-dependency ThumbHash decoder for `kit/Image`.
 *
 * Loaded lazily via `import('./thumbhash')` only when an `<Image>` actually
 * receives a `thumbhash:/...` placeholder, so pages without thumbhashes never
 * fetch or execute it.
 *
 * Follows Evan Wallace's ThumbHash specification (LPQA DCT layout, 5-byte
 * header + optional alpha byte + 4-bit AC nibbles).
 */

export interface DecodedThumbHash {
  width: number
  height: number
  rgba: Uint8ClampedArray
}

/** Decodes standard or URL-safe base64 (with or without `=` padding) into bytes. */
function decodeBase64(input: string): Uint8Array | null {
  const cleaned = input.trim().replace(/-/g, '+').replace(/_/g, '/')
  if (cleaned.length === 0) return null
  const padLen = (4 - (cleaned.length % 4)) % 4
  const padded = cleaned + '='.repeat(padLen)
  if (!/^[A-Za-z0-9+/]+=*$/.test(padded)) return null

  try {
    if (typeof atob === 'function') {
      const binary = atob(padded)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
      return bytes
    }
    // Node/Bun fallback when `atob` is unavailable.
    return new Uint8Array(Buffer.from(padded, 'base64'))
  } catch {
    return null
  }
}

/**
 * Decodes a ThumbHash (base64 string or raw bytes) into `{ width, height, rgba }`,
 * or returns `null` if the input is malformed or truncated.
 */
export function decodeThumbHash(input: string | Uint8Array): DecodedThumbHash | null {
  const hash = typeof input === 'string' ? decodeBase64(input) : input
  if (hash === null || hash.length < 5) return null

  const header24 = hash[0]! | (hash[1]! << 8) | (hash[2]! << 16)
  const header16 = hash[3]! | (hash[4]! << 8)

  const lDc = (header24 & 63) / 63
  const pDc = ((header24 >> 6) & 63) / 31.5 - 1
  const qDc = ((header24 >> 12) & 63) / 31.5 - 1
  const lScale = ((header24 >> 18) & 31) / 31
  const hasAlpha = (header24 >> 23) !== 0

  const pScale = ((header16 >> 3) & 63) / 63
  const qScale = ((header16 >> 9) & 63) / 63
  const isLandscape = (header16 >> 15) !== 0

  const rawDim = header16 & 7
  if (rawDim === 0) return null

  const lx = Math.max(3, isLandscape ? (hasAlpha ? 5 : 7) : rawDim)
  const ly = Math.max(3, isLandscape ? rawDim : (hasAlpha ? 5 : 7))

  if (hasAlpha && hash.length < 6) return null
  const aDc = hasAlpha ? (hash[5]! & 15) / 15 : 1
  const aScale = hasAlpha ? (hash[5]! >> 4) / 15 : 1

  const acStart = hasAlpha ? 6 : 5
  let acIndex = 0
  const decodeChannel = (nx: number, ny: number, scale: number): number[] | null => {
    const ac: number[] = []
    for (let cy = 0; cy < ny; cy += 1) {
      for (let cx = cy ? 0 : 1; cx * ny < nx * (ny - cy); cx += 1) {
        const byteIndex = acStart + (acIndex >> 1)
        if (byteIndex >= hash.length) return null
        const nibble = (hash[byteIndex]! >> ((acIndex & 1) << 2)) & 15
        ac.push((nibble / 7.5 - 1) * scale)
        acIndex += 1
      }
    }
    return ac
  }

  const lAc = decodeChannel(lx, ly, lScale)
  const pAc = decodeChannel(3, 3, pScale * 1.25)
  const qAc = decodeChannel(3, 3, qScale * 1.25)
  const aAc = hasAlpha ? decodeChannel(5, 5, aScale) : []
  if (lAc === null || pAc === null || qAc === null || aAc === null) return null

  // Approximate aspect ratio from the header counts.
  const ratioX = isLandscape ? (hasAlpha ? 5 : 7) : rawDim
  const ratioY = isLandscape ? rawDim : (hasAlpha ? 5 : 7)
  const ratio = ratioX / ratioY
  const width = Math.max(1, Math.round(ratio > 1 ? 32 : 32 * ratio))
  const height = Math.max(1, Math.round(ratio > 1 ? 32 / ratio : 32))

  const rgba = new Uint8ClampedArray(width * height * 4)
  const fxCount = Math.max(lx, hasAlpha ? 5 : 3)
  const fyCount = Math.max(ly, hasAlpha ? 5 : 3)
  const fxTable = new Float64Array(width * fxCount)
  const fyTable = new Float64Array(height * fyCount)

  for (let x = 0; x < width; x += 1) {
    const base = x * fxCount
    for (let cx = 0; cx < fxCount; cx += 1) {
      fxTable[base + cx] = Math.cos((Math.PI / width) * (x + 0.5) * cx)
    }
  }
  for (let y = 0; y < height; y += 1) {
    const base = y * fyCount
    for (let cy = 0; cy < fyCount; cy += 1) {
      fyTable[base + cy] = Math.cos((Math.PI / height) * (y + 0.5) * cy)
    }
  }

  for (let y = 0, offset = 0; y < height; y += 1) {
    const fyBase = y * fyCount
    for (let x = 0; x < width; x += 1, offset += 4) {
      const fxBase = x * fxCount
      let l = lDc
      let p = pDc
      let q = qDc
      let a = aDc

      // Luminance
      for (let cy = 0, j = 0; cy < ly; cy += 1) {
        const fy2 = fyTable[fyBase + cy]! * 2
        for (let cx = cy ? 0 : 1; cx * ly < lx * (ly - cy); cx += 1, j += 1) {
          l += lAc[j]! * fxTable[fxBase + cx]! * fy2
        }
      }

      // Chroma (P and Q)
      for (let cy = 0, j = 0; cy < 3; cy += 1) {
        const fy2 = fyTable[fyBase + cy]! * 2
        for (let cx = cy ? 0 : 1; cx < 3 - cy; cx += 1, j += 1) {
          const factor = fxTable[fxBase + cx]! * fy2
          p += pAc[j]! * factor
          q += qAc[j]! * factor
        }
      }

      // Alpha
      if (hasAlpha) {
        for (let cy = 0, j = 0; cy < 5; cy += 1) {
          const fy2 = fyTable[fyBase + cy]! * 2
          for (let cx = cy ? 0 : 1; cx < 5 - cy; cx += 1, j += 1) {
            a += aAc[j]! * fxTable[fxBase + cx]! * fy2
          }
        }
      }

      // LPQA to RGBA
      const b = l - (2 / 3) * p
      const r = (3 * l - b + q) / 2
      const g = r - q
      rgba[offset] = Math.max(0, Math.min(1, r)) * 255
      rgba[offset + 1] = Math.max(0, Math.min(1, g)) * 255
      rgba[offset + 2] = Math.max(0, Math.min(1, b)) * 255
      rgba[offset + 3] = Math.max(0, Math.min(1, a)) * 255
    }
  }

  return { width, height, rgba }
}

const MAX_CACHE_ENTRIES = 256
const dataUrlCache = new Map<string, string>()

/**
 * Decodes a base64 ThumbHash into a `data:image/png;base64,...` URL using a
 * browser canvas, caching the result so repeated renders stay synchronous.
 */
export function thumbhashToDataUrl(base64: string): string | null {
  if (typeof document === 'undefined') return null
  const cached = dataUrlCache.get(base64)
  if (cached !== undefined) return cached

  const decoded = decodeThumbHash(base64)
  if (decoded === null) return null

  const canvas = document.createElement('canvas')
  canvas.width = decoded.width
  canvas.height = decoded.height
  const context = canvas.getContext('2d')
  if (context === null) return null

  const imageData = context.createImageData(decoded.width, decoded.height)
  imageData.data.set(decoded.rgba)
  context.putImageData(imageData, 0, 0)
  const url = canvas.toDataURL('image/png')

  if (dataUrlCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = dataUrlCache.keys().next().value
    if (oldest !== undefined) dataUrlCache.delete(oldest)
  }
  dataUrlCache.set(base64, url)
  return url
}
