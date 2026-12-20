/**
 * Minimal, zero-dependency BlurHash decoder for `kit/Image`.
 *
 * Loaded lazily via `import('./blurhash')` only when an `<Image>` actually
 * receives a blurhash `placeholder`, so pages without blurhashes never fetch
 * or execute it.
 */

const DIGIT_CHARS =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~'

const DIGIT_LOOKUP = new Map<string, number>()
for (let i = 0; i < DIGIT_CHARS.length; i += 1) {
  DIGIT_LOOKUP.set(DIGIT_CHARS[i] as string, i)
}

function decode83(str: string): number {
  let value = 0
  for (let i = 0; i < str.length; i += 1) {
    const digit = DIGIT_LOOKUP.get(str[i] as string)
    if (digit === undefined) return -1
    value = value * 83 + digit
  }
  return value
}

function srgbToLinear(value: number): number {
  const v = value / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function linearToSrgb(value: number): number {
  const v = Math.max(0, Math.min(1, value))
  return v <= 0.0031308
    ? Math.trunc(v * 12.92 * 255 + 0.5)
    : Math.trunc((1.055 * v ** (1 / 2.4) - 0.055) * 255 + 0.5)
}

function signPow(value: number, exp: number): number {
  return Math.sign(value) * Math.abs(value) ** exp
}

function decodeDC(value: number): [number, number, number] {
  const r = value >> 16
  const g = (value >> 8) & 255
  const b = value & 255
  return [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)]
}

function decodeAC(value: number, maximumValue: number): [number, number, number] {
  const quantR = Math.floor(value / (19 * 19))
  const quantG = Math.floor(value / 19) % 19
  const quantB = value % 19
  return [
    signPow((quantR - 9) / 9, 2) * maximumValue,
    signPow((quantG - 9) / 9, 2) * maximumValue,
    signPow((quantB - 9) / 9, 2) * maximumValue,
  ]
}

/**
 * Decodes a BlurHash string into an RGBA `Uint8ClampedArray` of `width * height * 4` bytes,
 * or returns `null` if the string is not a valid BlurHash.
 */
export function decodeBlurHash(
  blurhash: string,
  width = 32,
  height = 32,
  punch = 1,
): Uint8ClampedArray | null {
  if (!blurhash || blurhash.length < 6 || width <= 0 || height <= 0) return null

  const sizeFlag = decode83(blurhash[0] as string)
  if (sizeFlag < 0) return null
  const numY = Math.floor(sizeFlag / 9) + 1
  const numX = (sizeFlag % 9) + 1

  if (blurhash.length !== 4 + 2 * numX * numY) return null

  const quantisedMaximumValue = decode83(blurhash[1] as string)
  if (quantisedMaximumValue < 0) return null
  const maximumValue = ((quantisedMaximumValue + 1) / 166) * punch

  const dcValue = decode83(blurhash.slice(2, 6))
  if (dcValue < 0) return null

  const colors: [number, number, number][] = new Array(numX * numY)
  colors[0] = decodeDC(dcValue)

  for (let i = 1; i < colors.length; i += 1) {
    const value = decode83(blurhash.slice(4 + i * 2, 6 + i * 2))
    if (value < 0) return null
    colors[i] = decodeAC(value, maximumValue)
  }

  const pixels = new Uint8ClampedArray(width * height * 4)
  const cosX = new Float64Array(width * numX)
  for (let x = 0; x < width; x += 1) {
    for (let i = 0; i < numX; i += 1) {
      cosX[x * numX + i] = Math.cos((Math.PI * x * i) / width)
    }
  }

  for (let y = 0; y < height; y += 1) {
    const cosY = new Float64Array(numY)
    for (let j = 0; j < numY; j += 1) {
      cosY[j] = Math.cos((Math.PI * y * j) / height)
    }

    for (let x = 0; x < width; x += 1) {
      let r = 0
      let g = 0
      let b = 0

      for (let j = 0; j < numY; j += 1) {
        const cy = cosY[j] as number
        const rowOffset = j * numX
        for (let i = 0; i < numX; i += 1) {
          const basis = (cosX[x * numX + i] as number) * cy
          const color = colors[rowOffset + i] as [number, number, number]
          r += color[0] * basis
          g += color[1] * basis
          b += color[2] * basis
        }
      }

      const offset = 4 * (y * width + x)
      pixels[offset] = linearToSrgb(r)
      pixels[offset + 1] = linearToSrgb(g)
      pixels[offset + 2] = linearToSrgb(b)
      pixels[offset + 3] = 255
    }
  }

  return pixels
}

const MAX_CACHE_ENTRIES = 256
const dataUrlCache = new Map<string, string>()

/**
 * Decodes a BlurHash into a `data:image/png;base64,...` URL using a browser
 * canvas, caching the result so repeated renders stay synchronous.
 */
export function blurhashToDataUrl(blurhash: string, width = 32, height = 32): string | null {
  if (typeof document === 'undefined') return null
  const cacheKey = `${blurhash}@${width}x${height}`
  const cached = dataUrlCache.get(cacheKey)
  if (cached !== undefined) return cached

  const pixels = decodeBlurHash(blurhash, width, height)
  if (pixels === null) return null

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (context === null) return null

  const imageData = context.createImageData(width, height)
  imageData.data.set(pixels)
  context.putImageData(imageData, 0, 0)
  const url = canvas.toDataURL('image/png')

  if (dataUrlCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = dataUrlCache.keys().next().value
    if (oldest !== undefined) dataUrlCache.delete(oldest)
  }
  dataUrlCache.set(cacheKey, url)
  return url
}
