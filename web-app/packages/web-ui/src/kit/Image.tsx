/**
 * A picture that sizes itself from an aspect ratio instead of fixed pixels:
 * the Expo kit's `Image` (`packages/ui/src/components/Image.tsx`) on a real
 * `<img>`.
 *
 *   <Image source={photo.url} alt={photo.title} aspectRatio={{ width: photo.width, height: photo.height }} radius="2xl" />
 *   <Image source={thumb} alt="" style={{ width: 96, height: 96 }} radius="sm" />
 *
 * The frame clips and carries the radius. It paints `muted` while the picture
 * loads and when it failed, then goes transparent, so a transparent PNG shows
 * the surface behind it in both themes. A failed load shows `fallback`, or an
 * `image-off` icon (24px, 16px in a frame under 48px). A new `source` starts
 * again from loading.
 *
 * Pick how the frame is sized:
 *
 * - `aspectRatio` (`16 / 9`, `"16:9"`, `{ width, height }`): the parent's full
 *   width at that ratio, capped by `maxWidth` / `maxHeight` and centered. Pass
 *   it whenever the size is known: the box is pure style, so the server's HTML
 *   already has the final layout and nothing shifts.
 * - `aspectRatio="auto"`: draws at `fallbackAspectRatio`, then moves to the
 *   picture's own ratio once, when it loads.
 * - `fill`: fills a positioned parent that you size.
 * - none of these: size the frame with `style` or `className`.
 *
 * Unlike the Expo kit on web (where `expo-image` adds its `<img>` after mount),
 * the `<img>` is in the server's HTML, so the picture starts loading before
 * the page hydrates. A load or a failure that lands before hydration is read
 * back from the element on mount.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'

import { cx } from './cx'
import { Icon } from './Icon'
import styles from './Image.module.css'
import { mediaFrameCss, useMediaAspectRatio, type MediaAspectRatio, type MediaRadius } from './mediaFrame'

/** How the picture fills its frame (CSS `object-fit`). */
export type ImageFit = 'cover' | 'contain' | 'fill' | 'none' | 'scale-down'

/** Corner radius, from the `spacing.radius*` scale. */
export type ImageRadius = MediaRadius

/** A URL, `{ uri, cacheKey }`, or an array of responsive `{ uri, width, height }` candidates. `cacheKey` names the picture when its URL changes (re-signed URLs), so a new signature is not a new picture. */
export type ImageSource =
  | string
  | { uri: string; cacheKey?: string; width?: number; height?: number }
  | readonly { uri: string; width?: number; height?: number }[]

export interface ImageProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onLoad' | 'onError' | 'children' | 'placeholder'> {
  /** What to draw. `null` leaves the frame in its loading look. */
  source: ImageSource | null | undefined
  /**
   * Required. Describe the image; pass `""` for a decorative one, which
   * assistive technology then skips.
   */
  alt: string
  /** @default "cover" */
  fit?: ImageFit
  /** The focal point of a `cover` or `none` crop (CSS `object-position`), for example `"top"`. @default "center" */
  position?: string
  /** The frame's shape. Leave it out to size the frame with `style` or `className`. */
  aspectRatio?: MediaAspectRatio | 'auto'
  /** The ratio `"auto"` draws at until the picture loads, and for an `aspectRatio` that does not parse. @default 1 */
  fallbackAspectRatio?: number
  /** Largest frame width, in px. Centers the frame when it is narrower than its parent. */
  maxWidth?: number
  /** Largest frame height, in px. With an `aspectRatio` it is enforced through the width, so the frame stays centered. */
  maxHeight?: number
  /** Absolutely fill the positioned parent. Wins over `aspectRatio`. */
  fill?: boolean
  /** @default "none" */
  radius?: ImageRadius
  /**
   * Shown while the picture loads: a low-resolution picture URL, a BlurHash
   * string (bare, or with a `blurhash:/` prefix), or a ThumbHash string (with
   * a `thumbhash:/` prefix). Both decoders load lazily so pages without hashes
   * never pull them.
   */
  placeholder?: string
  /** How the placeholder fills the frame. Defaults to `fit`, so it does not jump when the picture arrives. */
  placeholderFit?: ImageFit
  /** Fade-in length, in ms, for a picture that arrives after the page is interactive. The global reduced-motion rule makes it instant. @default 200 */
  transition?: number
  /** Replaces the default error state (a centered `image-off` icon). Drawn over the muted frame. */
  fallback?: ReactNode
  /** Load order hint, the `<img>`'s `fetchpriority`. `high` also loads eagerly. @default "normal" */
  priority?: 'low' | 'normal' | 'high'
  /** @default "lazy", or "eager" with `priority="high"` */
  loading?: 'lazy' | 'eager'
  /** Responsive candidates, passed to the `<img>`. */
  srcSet?: string
  sizes?: string
  crossOrigin?: '' | 'anonymous' | 'use-credentials'
  /** The picture decoded: its natural size in px. */
  onLoad?: (size: { width: number; height: number }) => void
  /** The picture failed to load. */
  onError?: () => void
}

type Status = 'loading' | 'loaded' | 'error'

function sourceKey(source: ImageProps['source']): string | null {
  if (source === null || source === undefined) return null
  if (typeof source === 'string') return source === '' ? null : source
  if (Array.isArray(source)) {
    const valid = source.filter(item => item.uri !== '')
    return valid.length === 0 ? null : valid.map(item => `${item.uri}@${item.width ?? ''}`).join('|')
  }
  const single = source as { uri: string; cacheKey?: string }
  if (single.uri === '') return null
  return single.cacheKey === undefined ? single.uri : `${single.uri}#${single.cacheKey}`
}

function sourceUri(source: ImageProps['source']): string | undefined {
  if (source === null || source === undefined) return undefined
  if (typeof source === 'string') return source === '' ? undefined : source
  if (Array.isArray(source)) {
    const valid = source.filter(item => item.uri !== '')
    if (valid.length === 0) return undefined
    // Fallback src: largest candidate if widths are present, otherwise the first.
    const sorted = [...valid].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))
    return sorted[0]?.uri
  }
  const single = source as { uri: string }
  return single.uri === '' ? undefined : single.uri
}

function sourceSrcSet(source: ImageProps['source']): string | undefined {
  if (!Array.isArray(source)) return undefined
  const entries = source.filter(item => item.uri !== '' && item.width !== undefined && item.width > 0)
  if (entries.length === 0) return undefined
  return entries.map(item => `${item.uri} ${item.width}w`).join(', ')
}

/** A string that is a location, not a hash: drawn directly in an `<img>`. */
const LOCATION_LIKE = /^(?:[a-z][a-z0-9+.-]*:\/\/|data:|blob:|\/|\.{1,2}\/)/i

interface BlurhashSpec {
  hash: string
  width: number
  height: number
}

function clampBlurhashDim(raw: string | undefined): number {
  if (raw === undefined) return 32
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) && n >= 1 ? Math.min(128, n) : 32
}

/**
 * Classifies a `placeholder` string, matching `packages/ui/src/components/Image.tsx`:
 * URLs draw directly, `thumbhash:/<base64>` decodes lazily as ThumbHash, and
 * `blurhash:/<hash>[/<w>/<h>]` and bare strings decode lazily as BlurHash.
 */
function parsePlaceholder(placeholder: string | undefined): { url?: string; blurhash?: BlurhashSpec; thumbhash?: string } {
  if (placeholder === undefined || placeholder === '') return {}
  if (placeholder.startsWith('thumbhash:/')) {
    const hash = placeholder.slice('thumbhash:/'.length)
    return hash === '' ? {} : { thumbhash: hash }
  }
  if (placeholder.startsWith('blurhash:/')) {
    const parts = placeholder.slice('blurhash:/'.length).split('/')
    const hash = parts[0] ?? ''
    if (hash === '') return {}
    return {
      blurhash: {
        hash,
        width: clampBlurhashDim(parts[1]),
        height: clampBlurhashDim(parts[2]),
      },
    }
  }
  if (LOCATION_LIKE.test(placeholder)) return { url: placeholder }
  return { blurhash: { hash: placeholder, width: 32, height: 32 } }
}

export function Image({
  source,
  alt,
  fit = 'cover',
  position = 'center',
  aspectRatio,
  fallbackAspectRatio = 1,
  maxWidth,
  maxHeight,
  fill = false,
  radius = 'none',
  placeholder,
  placeholderFit,
  transition = 200,
  fallback,
  priority = 'normal',
  loading,
  srcSet,
  sizes,
  crossOrigin,
  onLoad,
  onError,
  className,
  style,
  ...rest
}: ImageProps) {
  const { ratio, reportNaturalSize } = useMediaAspectRatio(aspectRatio, fallbackAspectRatio)
  const key = sourceKey(source)
  const uri = sourceUri(source)
  const derivedSrcSet = srcSet ?? sourceSrcSet(source)
  const derivedSizes = sizes ?? (derivedSrcSet !== undefined ? '100vw' : undefined)

  // Keyed by the source's content, so a new source starts from "loading" without an effect,
  // and an inline `{ uri }` does not reset itself on every render.
  const [load, setLoad] = useState<{ key: string | null; status: Status }>({ key, status: 'loading' })
  const status: Status = load.key === key ? load.status : 'loading'
  // Set when the picture was still on its way at mount: it fades in when it lands.
  const [entering, setEntering] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)

  const latest = useRef({ onLoad, onError, reportNaturalSize })
  latest.current = { onLoad, onError, reportNaturalSize }

  const settleLoaded = useCallback((element: HTMLImageElement) => {
    setLoad({ key, status: 'loaded' })
    latest.current.reportNaturalSize(element.naturalWidth, element.naturalHeight)
    latest.current.onLoad?.({ width: element.naturalWidth, height: element.naturalHeight })
  }, [key])

  const settleError = useCallback(() => {
    setLoad({ key, status: 'error' })
    latest.current.onError?.()
  }, [key])

  // A picture can load or fail before hydration, when React is not yet listening: read the element.
  useEffect(() => {
    const element = imgRef.current
    if (element === null) return
    if (!element.complete) {
      setEntering(true)
      return
    }
    if (element.naturalWidth > 0) {
      settleLoaded(element)
      return
    }
    // Complete with no width: broken, or an SVG with no intrinsic size. Decoding tells them apart.
    element.decode().then(() => settleLoaded(element), settleError)
  }, [key, settleLoaded, settleError])

  const parsedPlaceholder = parsePlaceholder(placeholder)
  const hashPlaceholderKey = parsedPlaceholder.blurhash !== undefined
    ? `bh:${parsedPlaceholder.blurhash.hash}@${parsedPlaceholder.blurhash.width}x${parsedPlaceholder.blurhash.height}`
    : parsedPlaceholder.thumbhash !== undefined
      ? `th:${parsedPlaceholder.thumbhash}`
      : null

  const [decodedPlaceholder, setDecodedPlaceholder] = useState<{ key: string; url: string } | null>(null)
  const [fadingPlaceholder, setFadingPlaceholder] = useState(false)

  useEffect(() => {
    if (hashPlaceholderKey === null || status === 'error') return
    let cancelled = false
    if (parsedPlaceholder.blurhash !== undefined) {
      const { hash, width, height } = parsedPlaceholder.blurhash
      void import('./blurhash').then(({ blurhashToDataUrl }) => {
        if (cancelled) return
        const url = blurhashToDataUrl(hash, width, height)
        if (url !== null) setDecodedPlaceholder({ key: hashPlaceholderKey, url })
      })
    } else if (parsedPlaceholder.thumbhash !== undefined) {
      const hash = parsedPlaceholder.thumbhash
      void import('./thumbhash').then(({ thumbhashToDataUrl }) => {
        if (cancelled) return
        const url = thumbhashToDataUrl(hash)
        if (url !== null) setDecodedPlaceholder({ key: hashPlaceholderKey, url })
      })
    }
    return () => {
      cancelled = true
    }
  }, [hashPlaceholderKey, status])

  // Keep the placeholder visible behind the image while a post-mount fade-in runs
  // so it cross-dissolves cleanly into the loaded image instead of flashing muted.
  useEffect(() => {
    if (status === 'loaded' && entering && transition > 0) {
      setFadingPlaceholder(true)
      const timer = setTimeout(() => setFadingPlaceholder(false), transition)
      return () => clearTimeout(timer)
    }
    setFadingPlaceholder(false)
    return undefined
  }, [status, entering, transition])

  const described = alt.trim() !== ''
  const failed = status === 'error'
  const drawnPlaceholder = parsedPlaceholder.url
    ?? (hashPlaceholderKey !== null && decodedPlaceholder?.key === hashPlaceholderKey ? decodedPlaceholder.url : undefined)
  const showPlaceholder = drawnPlaceholder !== undefined && (status === 'loading' || fadingPlaceholder)

  const frameStyle: CSSProperties = {
    ...(fill || ratio !== undefined || maxWidth !== undefined || maxHeight !== undefined
      ? mediaFrameCss({ ratio, maxWidth, maxHeight, fill, radius })
      : { borderRadius: `var(--radius-${radius})` }),
    ['--image-transition' as string]: `${Math.max(0, transition)}ms`,
    ...style,
  }

  // The `<img>` carries the description; once it is gone (a failure), the frame does.
  const frameA11y = !described
    ? { 'aria-hidden': true as const }
    : failed
      ? { 'role': 'img', 'aria-label': alt }
      : null

  return (
    <div
      {...rest}
      {...frameA11y}
      data-status={status}
      className={cx(styles.frame, status !== 'loaded' && styles.surface, entering && styles.entering, className)}
      style={frameStyle}
    >
      {showPlaceholder
        ? (
            <img
              src={drawnPlaceholder}
              alt=""
              aria-hidden
              className={styles.placeholder}
              style={{ objectFit: placeholderFit ?? fit, objectPosition: position }}
            />
          )
        : null}
      {uri === undefined || failed
        ? null
        : (
            <img
              key={key}
              ref={imgRef}
              src={uri}
              srcSet={derivedSrcSet}
              sizes={derivedSizes}
              alt={described ? alt : ''}
              crossOrigin={crossOrigin}
              loading={loading ?? (priority === 'high' ? 'eager' : 'lazy')}
              decoding="async"
              fetchPriority={priority === 'normal' ? undefined : priority}
              draggable={false}
              className={cx(styles.image, status === 'loaded' && styles.loaded)}
              style={{ objectFit: fit, objectPosition: position }}
              onLoad={event => settleLoaded(event.currentTarget)}
              onError={settleError}
            />
          )}
      {failed
        ? (
            <div className={cx(styles.layer, fallback === undefined && styles.errorLayer)}>
              {fallback ?? <Icon name="image-off" size={24} className={styles.errorIcon} />}
            </div>
          )
        : null}
    </div>
  )
}
