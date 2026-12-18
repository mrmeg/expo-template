/**
 * NitroUI renderer for a glyph. The web file emits `<svg>` and the native file
 * draws with `react-native-svg`; NitroUI 0.6.1 has no vector drawing, so the
 * glyph is drawn into pixels in JavaScript (`rn/raster.ts`) and shown as an
 * image the view tints with `color`. One picture is kept per glyph, pixel
 * size and stroke width, whatever its color.
 */
import { type ReactElement } from 'react'
import { Image as HostImage } from 'nitro-ui-renderer'
import { ImageFactory, type Image } from 'nitro-ui-renderer/hybrids'
import { rasterizeGlyph } from '~/rn/raster'
import { hostStyle } from '~/rn/style'
import { getWindowMetrics } from '~/rn/window'
import type { IconGlyph as Glyph, IconGlyphProps } from './iconTypes'

const pictures = new WeakMap<Glyph, Map<string, Image>>()

function pictureFor(glyph: Glyph, size: number, strokeWidth: number): Image {
  const scale = Math.max(1, getWindowMetrics().scale)
  const pixels = Math.max(1, Math.round(size * scale))
  const key = `${pixels}:${strokeWidth}`
  let sizes = pictures.get(glyph)
  if (sizes === undefined) {
    sizes = new Map()
    pictures.set(glyph, sizes)
  }
  let picture = sizes.get(key)
  if (picture === undefined) {
    const bytes = rasterizeGlyph(glyph, pixels, strokeWidth)
    picture = ImageFactory.loadFromRawPixelData({ buffer: bytes.buffer as ArrayBuffer, width: pixels, height: pixels, pixelFormat: 'RGBA' })
    sizes.set(key, picture)
  }
  return picture
}

export function IconGlyph({ glyph, size, color, strokeWidth = 2, style }: IconGlyphProps): ReactElement {
  const host = hostStyle(style)
  return (
    <HostImage
      layout={{ ...host.layout, width: size, height: size, flexShrink: 0 }}
      style={{ ...host.style, tintColor: color } as never}
      rn={host.extras}
      image={pictureFor(glyph, size, strokeWidth)}
      resizeMode="stretch"
      isUserInteractionEnabled={false}
    />
  )
}
