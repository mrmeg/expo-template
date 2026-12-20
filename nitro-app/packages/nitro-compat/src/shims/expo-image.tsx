/**
 * `expo-image` on NitroUI's image view. A URL is fetched and decoded by
 * NitroUI's loader, which keeps the picture for later views of the same URL.
 * Hash placeholders (`blurhash`, `thumbhash`) and cross-fades are not drawn.
 */
import { useEffect, useMemo, type Ref } from 'react'
import { Image as HostImage } from 'nitro-ui-renderer'
import { loaderFor, resolveSource } from '~/rn/Image'
import { flattenStyle, hostStyle } from '~/rn/style'

export type ImageSource = { uri?: string; cacheKey?: string; headers?: Record<string, string>; width?: number; height?: number; blurhash?: string; thumbhash?: string }
export type ImageContentFit = 'cover' | 'contain' | 'fill' | 'none' | 'scale-down'

export interface ImageProps {
  source?: ImageSource | ImageSource[] | string | number | null | object
  placeholder?: unknown
  placeholderContentFit?: ImageContentFit
  contentFit?: ImageContentFit
  transition?: number | object | null
  cachePolicy?: 'none' | 'disk' | 'memory' | 'memory-disk' | null
  recyclingKey?: string | null
  tintColor?: string | null
  style?: unknown
  onLoad?: (event: { source: { width: number; height: number; url: string }; cacheType: 'none' | 'disk' | 'memory' }) => void
  onError?: (event: { error: string }) => void
  onLoadEnd?: () => void
  ref?: Ref<unknown>
  [prop: string]: unknown
}

const RESIZE = { cover: 'cover', contain: 'contain', fill: 'stretch', none: 'center', 'scale-down': 'contain' } as const

export function Image({ source, contentFit = 'cover', tintColor, style, onLoad, onError, onLoadEnd, recyclingKey }: ImageProps) {
  const host = hostStyle(style)
  const flat = flattenStyle(style)
  const loader = useMemo(() => resolveSource(source), [source])
  const reports = onLoad !== undefined || onError !== undefined || onLoadEnd !== undefined

  useEffect(() => {
    if (loader === undefined || !reports) return undefined
    let live = true
    loader.loadImage().then(
      image => {
        if (!live) return
        onLoad?.({ source: { width: image.width, height: image.height, url: '' }, cacheType: 'none' })
        onLoadEnd?.()
      },
      error => {
        if (!live) return
        onError?.({ error: error instanceof Error ? error.message : String(error) })
        onLoadEnd?.()
      },
    )
    return () => {
      live = false
    }
    // The handlers are read when the load settles; a new loader is what starts another load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loader, reports])

  const tint = tintColor ?? (flat?.tintColor as string | undefined)
  return (
    <HostImage
      layout={{ overflow: 'hidden', ...host.layout }}
      style={tint == null ? (host.style as never) : ({ ...host.style, tintColor: tint } as never)}
      rn={host.extras}
      image={loader}
      recyclingKey={recyclingKey ?? undefined}
      resizeMode={RESIZE[contentFit]}
    />
  )
}

Image.prefetch = async (urls: string | string[]): Promise<boolean> => {
  const list = Array.isArray(urls) ? urls : [urls]
  await Promise.all(list.map(url => loaderFor(url).loadImage()))
  return true
}
Image.clearMemoryCache = async (): Promise<boolean> => true
Image.clearDiskCache = async (): Promise<boolean> => true

export const ImageBackground = Image
