/**
 * React Native's `Image`. A bundled image is what an import of a `.png`,
 * `.jpg` or `.svg` file gives; a `{ uri }` source is fetched and decoded.
 */
import { useMemo, type Ref } from 'react'
import { Image as HostImage } from 'nitro-ui-renderer'
import { ImageLoader } from 'nitro-ui-renderer/hybrids'
import { hostStyle, flattenStyle } from './style'

type Source = ImageLoader | { uri?: string | null; headers?: Record<string, string> } | number | null | undefined

const remote = new Map<string, ImageLoader>()

/** One loader per URL, so a list of the same image fetches it once. */
export function loaderFor(uri: string, headers?: Record<string, string>): ImageLoader {
  let loader = remote.get(uri)
  if (loader === undefined) {
    loader = new ImageLoader(async () => {
      const response = await fetch(uri, headers === undefined ? undefined : { headers: headers })
      if (!response.ok) throw new Error(`Image ${uri} answered ${response.status}.`)
      return response.arrayBuffer()
    })
    if (remote.size > 200) remote.clear()
    remote.set(uri, loader)
  }
  return loader
}

export function resolveSource(source: unknown): ImageLoader | undefined {
  if (source === null || source === undefined || typeof source === 'number') return undefined
  if (Array.isArray(source)) return resolveSource(source[0])
  if (typeof source === 'string') return source === '' ? undefined : loaderFor(source)
  const candidate = source as { uri?: string | null; headers?: Record<string, string> }
  if (typeof candidate.uri === 'string') return candidate.uri === '' ? undefined : loaderFor(candidate.uri, candidate.headers)
  if ('uri' in candidate) return undefined
  return source as ImageLoader
}

export interface ImageProps {
  source?: Source
  style?: unknown
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center' | 'repeat'
  tintColor?: string
  ref?: Ref<unknown>
  [prop: string]: unknown
}

export function Image(props: ImageProps) {
  const host = hostStyle(props.style)
  const flat = flattenStyle(props.style)
  const source = props.source
  const image = useMemo(() => resolveSource(source), [source])
  const tint = props.tintColor ?? (flat?.tintColor as string | undefined)
  const mode = props.resizeMode ?? (flat?.resizeMode as ImageProps['resizeMode']) ?? 'cover'
  return (
    <HostImage
      layout={{ overflow: 'hidden', ...host.layout }}
      style={tint === undefined ? (host.style as never) : ({ ...host.style, tintColor: tint } as never)}
      rn={host.extras}
      image={image}
      resizeMode={mode === 'repeat' ? 'cover' : mode}
    />
  )
}

Image.resolveAssetSource = (source: unknown) => ({ uri: typeof source === 'string' ? source : '', width: 0, height: 0, scale: 1 })
Image.prefetch = async (uri: string) => {
  await loaderFor(uri).loadImage()
  return true
}
Image.getSize = (_uri: string, _success: (width: number, height: number) => void, failure?: (error: unknown) => void) => {
  failure?.(new Error('Image.getSize is not available on NitroUI.'))
}

export const ImageBackground = Image
