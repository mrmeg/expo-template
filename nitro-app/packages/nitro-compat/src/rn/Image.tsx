/**
 * React Native's `Image`. A bundled image is the number a `require` of a
 * `.png`, `.jpg` or `.svg` file gives (`assets.ts`) or the `ImageLoader` an
 * import of it gives; a `{ uri }` source is fetched, or read from the URI itself
 * when it is a `data:` one, and decoded.
 */
import { useMemo, type Ref } from 'react'
import { FileSystem, MediaProcessing } from '@mrmeg/nitro-host'
import { Image as HostImage } from 'nitro-ui-renderer'
import { ImageLoader } from 'nitro-ui-renderer/hybrids'
import { ASSET_SCHEME, assetFor } from './assets'
import { decodeDataUri, isDataUri } from './dataUri'
import { hostStyle, flattenStyle } from './style'

type Source = ImageLoader | { uri?: string | null; headers?: Record<string, string> } | number | null | undefined

const remote = new Map<string, ImageLoader>()

function isLocalFileUri(uri: string): boolean {
  return uri.startsWith('file://') || uri.startsWith('/')
}

/** One loader per URL, so a list of the same image fetches it once. */
export function loaderFor(uri: string, headers?: Record<string, string>): ImageLoader {
  let loader = remote.get(uri)
  if (loader === undefined) {
    loader = new ImageLoader(async () => {
      // NitroUI's fetch reads http and https only; local files and data URIs bypass it.
      if (isDataUri(uri)) return decodeDataUri(uri)
      if (isLocalFileUri(uri)) return FileSystem.readBytes(uri)
      const response = await fetch(uri, headers === undefined ? undefined : { headers: headers })
      if (!response.ok) throw new Error(`Image ${uri} answered ${response.status}.`)
      return response.arrayBuffer()
    })
    if (remote.size > 200) remote.clear()
    remote.set(uri, loader)
  }
  return loader
}

function bundled(id: number): ImageLoader | undefined {
  const asset = assetFor(id)
  return asset instanceof ImageLoader ? asset : undefined
}

function fromUri(uri: string, headers?: Record<string, string>): ImageLoader | undefined {
  if (uri === '') return undefined
  if (uri.startsWith(ASSET_SCHEME)) return bundled(Number(uri.slice(ASSET_SCHEME.length)))
  return loaderFor(uri, headers)
}

export function resolveSource(source: unknown): ImageLoader | undefined {
  if (source === null || source === undefined) return undefined
  if (typeof source === 'number') return bundled(source)
  if (Array.isArray(source)) return resolveSource(source[0])
  if (typeof source === 'string') return fromUri(source)
  const candidate = source as { uri?: string | null; headers?: Record<string, string> }
  if (typeof candidate.uri === 'string') return fromUri(candidate.uri, candidate.headers)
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

Image.resolveAssetSource = (source: unknown) => {
  const uri = typeof source === 'number' ? `${ASSET_SCHEME}${source}` : typeof source === 'string' ? source : ''
  return { uri: uri, width: 0, height: 0, scale: 1 }
}
Image.prefetch = async (uri: string) => {
  await loaderFor(uri).loadImage()
  return true
}
Image.getSize = (uri: string, success: (width: number, height: number) => void, failure?: (error: unknown) => void) => {
  if (isLocalFileUri(uri)) {
    MediaProcessing.probeImageDimensions(uri).then(
      dims => success(dims.width, dims.height),
      error => failure?.(error),
    )
    return
  }
  loaderFor(uri).loadImage().then(
    image => success(image.width, image.height),
    error => failure?.(error),
  )
}

export const ImageBackground = Image
