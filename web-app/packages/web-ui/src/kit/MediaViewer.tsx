/**
 * A full-window viewer for a list of images and videos: the Expo kit's
 * `MediaViewer` (`packages/ui/src/components/MediaViewer.tsx`) on Radix's
 * `Dialog`, so focus stays inside while it is open, the page under it holds
 * still, and focus goes back to what opened it on close.
 *
 *   const [open, setOpen] = useState<number | null>(null)
 *   const items = media.map(m => m.kind === 'video'
 *     ? { type: 'video', key: m.id, source: m.url, poster: m.thumbnail, title: m.name }
 *     : { type: 'image', key: m.id, source: m.url, alt: m.description, title: m.name })
 *   <MediaViewer items={items} visible={open !== null} initialIndex={open ?? 0} onClose={() => setOpen(null)} />
 *
 * - **Position.** Uncontrolled by default (`initialIndex`, read once per
 *   open); pass `index` and `onIndexChange` to control it. When `items`
 *   changes while open, the viewer stays on the same `key` if it is still
 *   there, else it clamps, and `onIndexChange` reports the move.
 * - **Paging.** Swipe or scroll sideways, the arrow keys, or the edge buttons.
 *   Only the shown page and its neighbors mount, and only the shown page
 *   mounts a `Video`; the others show their poster, so paging away stops
 *   playback.
 * - **Zoom** (images). Double-click or double-tap, `Ctrl`/`Cmd` + wheel (a
 *   trackpad pinch) around the cursor, a two-finger pinch, and `+` `-` `0`,
 *   up to `maxZoom`. Dragging pans a zoomed image, never past its edge.
 *   Paging is off while zoomed, and a page change resets zoom. A tap toggles
 *   the chrome.
 * - **Video.** The top bar follows the video's own controls: both fade 3s
 *   into playback, and a pause or the end brings them back.
 * - **Close.** The close button, Esc (it leaves zoom first), or a swipe down
 *   on a touch screen.
 * - **Keys.** ←/→ page, `+`/`=`/`-`/`0` zoom, `F` full screen. A video that
 *   has focus keeps ←/→ for seeking.
 */
import { Dialog } from 'radix-ui'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'

import { useMediaKeyboard } from '@mrmeg/expo-ui/hooks/useMediaKeyboard'

import { translateText } from '@/packages/ui/src/lib/i18n'
import {
  BACKDROP_FLOOR,
  BACKDROP_FADE_FRACTION,
  DOUBLE_TAP_MS,
  IDENTITY_TRANSFORM,
  clampScale,
  clampTransform,
  dismissDecision,
  distanceBetween,
  doubleTapTransform,
  dragIntent,
  isDoubleTap,
  isTap,
  isZoomed,
  midpointOf,
  pinchTransform,
  settleTransform,
  stepScale,
  wheelZoomFactor,
  zoomAround,
  type PinchStart,
  type Point,
  type Size,
  type TapSample,
  type ZoomTransform,
} from '@/packages/ui/src/lib/mediaZoom'
import { enterElementFullscreen, exitElementFullscreen, getFullscreenElement } from '@/packages/ui/src/lib/webFullscreen'

import { cx } from './cx'
import { Icon } from './Icon'
import chrome from './mediaChrome.module.css'
import { MediaControlButton } from './MediaControlButton'
import styles from './MediaViewer.module.css'
import { Video, type VideoLabels, type VideoSource } from './Video'

/** One thing the viewer shows. `key` must be unique and stable: it identifies the item across re-renders and deletions. */
export type MediaViewerItem =
  | {
      type: 'image'
      key: string
      source: string | { uri: string }
      /** Describes the picture to assistive technology. Pass `""` for a decorative one. */
      alt: string
      title?: string
      /** A low-resolution URL shown while the picture loads. */
      placeholder?: string
    }
  | {
      type: 'video'
      key: string
      source: VideoSource
      title?: string
      /** Shown until the video plays, and on the page while it is not the shown one. */
      poster?: string
    }

/** Translatable labels for `MediaViewer` and its embedded `Video` controls. */
export interface MediaViewerLabels extends VideoLabels {
  /** Fallback accessible title when an item has no `title`. @default "Media viewer" */
  viewer?: string
  /** Close button label. @default "Close" */
  close?: string
  /** Previous item button label. @default "Previous" */
  previous?: string
  /** Next item button label. @default "Next" */
  next?: string
  /** Counter formatter (`index` is 1-based). @default (n, total) => `${n} of ${total}` */
  counter?: (index: number, total: number) => string
  /** Error text when an image fails to load. @default "Image failed to load" */
  imageError?: string
}

export interface MediaViewerProps {
  /** What to page through. An empty list renders nothing. */
  items: readonly MediaViewerItem[]
  visible: boolean
  /** The close button, Esc, or a swipe down. */
  onClose: () => void
  /** The shown item, when you control it. Clamped to the list. Pair it with `onIndexChange`. */
  index?: number
  /** The item to open on, when the viewer keeps its own position. Read once per open. @default 0 */
  initialIndex?: number
  /** Called with the new index when the user pages, and when a change to `items` moves the shown item. */
  onIndexChange?: (index: number) => void
  /** Who draws a video page's controls. @default "custom" */
  videoControls?: 'custom' | 'native'
  /** Start a video page playing as soon as it is shown. Browsers allow it only for a muted video. @default false */
  autoPlay?: boolean
  /** Double-click, pinch, wheel and keyboard zoom on images. @default true */
  zoom?: boolean
  /** Largest zoom, as a multiple of the contain-fit size. @default 4 */
  maxZoom?: number
  /** The scale a double-click or double-tap zooms to. @default 2.5 */
  doubleTapZoom?: number
  /** Drag a page down (or up) to close, on a touch screen. @default true */
  swipeToDismiss?: boolean
  /** Translatable labels for viewer chrome, errors, and embedded video controls. */
  labels?: MediaViewerLabels
}

type ImageItem = Extract<MediaViewerItem, { type: 'image' }>
type VideoItem = Extract<MediaViewerItem, { type: 'video' }>

interface ZoomCommands {
  zoomIn: () => void
  zoomOut: () => void
  reset: () => void
}

/** How many pages each side of the shown one are mounted. */
const PAGE_WINDOW = 1
/** Wait for scrolling to go quiet this long (ms) before reading the page. */
const SETTLE_MS = 120
const DEFAULT_MAX_ZOOM = 4
const DEFAULT_DOUBLE_TAP_ZOOM = 2.5

const copy = (key: string, fallback: string, options?: object) => translateText(key, fallback, options) ?? fallback
const clampIndex = (value: number, count: number) => Math.min(Math.max(0, count - 1), Math.max(0, Math.round(value)))
const uriOf = (source: string | { uri: string }) => (typeof source === 'string' ? source : source.uri)

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function MediaViewer(props: MediaViewerProps) {
  const { items, visible, onClose } = props
  const open = visible && items.length > 0
  return (
    <Dialog.Root open={open} onOpenChange={next => !next && onClose()}>
      <Dialog.Portal>
        {/* Mounted only while open, so each open reads `initialIndex` afresh. */}
        {open ? <ViewerBody {...props} /> : null}
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function toggleKey(set: ReadonlySet<string>, key: string, on: boolean): ReadonlySet<string> {
  if (set.has(key) === on) return set
  const next = new Set(set)
  if (on) next.add(key)
  else next.delete(key)
  return next
}

function ViewerBody({
  items,
  onClose,
  index,
  initialIndex = 0,
  onIndexChange,
  videoControls = 'custom',
  autoPlay = false,
  zoom = true,
  maxZoom = DEFAULT_MAX_ZOOM,
  doubleTapZoom = DEFAULT_DOUBLE_TAP_ZOOM,
  swipeToDismiss = true,
  labels,
}: Omit<MediaViewerProps, 'visible'>) {
  const count = items.length
  const controlled = index !== undefined
  // What had focus when the viewer opened (the tile pressed), to hand it back on close. The viewer has no
  // Radix `Trigger`, whose focus Radix restores by default, so it keeps its own.
  const [returnFocus] = useState(() => (typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null))

  // --- Measurement -------------------------------------------------------------
  const trackRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  useLayoutEffect(() => {
    const track = trackRef.current
    if (track === null) return
    const measure = () => {
      const next = { width: track.clientWidth, height: track.clientHeight }
      if (next.width <= 0 || next.height <= 0) return
      setSize(current => (current !== null && current.width === next.width && current.height === next.height ? current : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(track)
    return () => observer.disconnect()
  }, [])
  const width = size?.width ?? 0

  // --- Position ----------------------------------------------------------------
  // Remembered by key as well as index, so an item deleted elsewhere does not move the viewer onto its neighbor.
  const [nav, setNav] = useState(() => {
    const first = clampIndex(index ?? initialIndex, count)
    return { index: first, key: items[first].key }
  })
  const keyedIndex = controlled ? -1 : items.findIndex(item => item.key === nav.key)
  const activeIndex = index !== undefined ? clampIndex(index, count) : keyedIndex >= 0 ? keyedIndex : clampIndex(nav.index, count)
  const activeItem = items[activeIndex]
  if (!controlled && (nav.index !== activeIndex || nav.key !== activeItem.key)) {
    setNav({ index: activeIndex, key: activeItem.key })
  }

  const latest = useRef({ items, count, controlled, onIndexChange, onClose, width })
  latest.current = { items, count, controlled, onIndexChange, onClose, width }
  const activeRef = useRef(activeIndex)
  activeRef.current = activeIndex
  // What the parent was last told, so a move it caused itself is not reported back to it.
  const reported = useRef(index ?? activeIndex)
  useEffect(() => {
    if (reported.current === activeIndex) return
    reported.current = activeIndex
    if (index === undefined || activeIndex !== index) onIndexChange?.(activeIndex)
  })

  const commitIndex = useCallback((next: number) => {
    const { count: total, items: list, controlled: isControlled, onIndexChange: notify } = latest.current
    const clamped = clampIndex(next, total)
    if (clamped === activeRef.current) return
    activeRef.current = clamped
    reported.current = clamped
    if (!isControlled) setNav({ index: clamped, key: list[clamped].key })
    notify?.(clamped)
  }, [])

  // --- Paging ------------------------------------------------------------------
  // A horizontal scroller with one snap point per item. A move the scroller did not make itself (a button, a key,
  // `index`, a changed `items`) scrolls it there; so does a new width, which keeps the page under the new size.
  const pagePosition = useRef(activeIndex)
  const lastWidth = useRef<number | null>(null)
  const animateNext = useRef(false)
  const goTo = useCallback((next: number) => {
    animateNext.current = true
    commitIndex(next)
  }, [commitIndex])

  useLayoutEffect(() => {
    const track = trackRef.current
    if (track === null || width <= 0) return
    const first = lastWidth.current === null
    const widthChanged = !first && lastWidth.current !== width
    lastWidth.current = width
    if (!first && !widthChanged && pagePosition.current === activeIndex) return
    const animated = !first && animateNext.current && !widthChanged && !prefersReducedMotion()
    animateNext.current = false
    pagePosition.current = activeIndex
    track.scrollTo({ left: activeIndex * width, behavior: animated ? 'smooth' : 'instant' })
  }, [activeIndex, width])

  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const handleScroll = () => {
    const track = trackRef.current
    if (track === null) return
    if (settleTimer.current !== null) clearTimeout(settleTimer.current)
    settleTimer.current = setTimeout(() => {
      settleTimer.current = null
      const pageWidth = latest.current.width
      if (!(pageWidth > 0)) return
      const next = clampIndex(track.scrollLeft / pageWidth, latest.current.count)
      pagePosition.current = next
      commitIndex(next)
    }, SETTLE_MS)
  }
  useEffect(() => () => {
    if (settleTimer.current !== null) clearTimeout(settleTimer.current)
  }, [])

  // --- Zoom and the swipe that closes --------------------------------------------
  const [zoomedKeys, setZoomedKeys] = useState<ReadonlySet<string>>(() => new Set())
  const handleZoomChange = useCallback((key: string, zoomed: boolean) => setZoomedKeys(current => toggleKey(current, key, zoomed)), [])
  const zoomed = zoomedKeys.has(activeItem.key)
  const commands = useRef<ZoomCommands | null>(null)
  const [dragY, setDragY] = useState(0)
  const height = size?.height ?? 0
  const fadeRange = Math.max(height * BACKDROP_FADE_FRACTION, 1)
  const backdropOpacity = 1 - (1 - BACKDROP_FLOOR) * Math.min(1, Math.abs(dragY) / fadeRange)

  // --- Chrome ------------------------------------------------------------------
  const [chromeVisible, setChromeVisible] = useState(true)
  const toggleChrome = useCallback(() => setChromeVisible(shown => !shown), [])
  // A video page's top bar follows the video's own controls, keyed by item so a page just paged to starts with its bar up.
  const [videoChrome, setVideoChrome] = useState<{ key: string; shown: boolean } | null>(null)
  const activeKey = activeItem.key
  const handleVideoChrome = useCallback((shown: boolean) => setVideoChrome({ key: activeKey, shown }), [activeKey])
  const videoChromeShown = videoControls !== 'custom' || videoChrome?.key !== activeKey || videoChrome.shown
  const chromeShown = activeItem.type === 'video' ? videoChromeShown : chromeVisible

  // --- Keyboard ------------------------------------------------------------------
  const contentRef = useRef<HTMLDivElement>(null)
  const toggleFullscreen = useCallback(() => {
    const node = contentRef.current
    if (getFullscreenElement() === node) void exitElementFullscreen()
    else void enterElementFullscreen(node)
  }, [])
  useEffect(() => {
    const node = contentRef.current
    // The viewer going away must not leave the browser in full screen on nothing.
    return () => {
      if (node !== null && getFullscreenElement() === node) void exitElementFullscreen()
    }
  }, [])

  const keyboard = useMediaKeyboard({
    previous: count > 1 ? () => goTo(activeRef.current - 1) : undefined,
    next: count > 1 ? () => goTo(activeRef.current + 1) : undefined,
    zoomIn: zoom ? () => commands.current?.zoomIn() : undefined,
    zoomOut: zoom ? () => commands.current?.zoomOut() : undefined,
    zoomReset: zoom ? () => commands.current?.reset() : undefined,
    toggleFullscreen,
  })

  // --- Accessibility -------------------------------------------------------------
  const closeRef = useRef<HTMLButtonElement>(null)
  const counter = labels?.counter
    ? labels.counter(activeIndex + 1, count)
    : copy('media.counter', `${activeIndex + 1} of ${count}`, { n: activeIndex + 1, total: count })
  const viewerTitle = labels?.viewer ?? copy('media.viewer', 'Media viewer')
  const closeLabel = labels?.close ?? copy('media.close', 'Close')
  const previousLabel = labels?.previous ?? copy('media.previous', 'Previous')
  const nextLabel = labels?.next ?? copy('media.next', 'Next')
  const imageErrorLabel = labels?.imageError ?? copy('media.imageError', 'Image failed to load')
  const announcement = activeItem.title === undefined ? counter : `${activeItem.title}, ${counter}`
  const [spoken, setSpoken] = useState('')
  const announced = useRef(activeIndex)
  useEffect(() => {
    if (announced.current === activeIndex) return
    announced.current = activeIndex
    setSpoken(announcement)
  }, [activeIndex, announcement])

  const showArrows = count > 1

  return (
    <>
      <Dialog.Overlay className={styles.overlay} style={{ opacity: backdropOpacity }} />
      <Dialog.Content
        ref={contentRef}
        className={cx(chrome.chrome, styles.viewer)}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          closeRef.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (returnFocus?.isConnected === true) returnFocus.focus()
        }}
        onEscapeKeyDown={(event) => {
          // Esc leaves zoom first and closes the second time.
          if (zoomed) {
            event.preventDefault()
            commands.current?.reset()
          }
        }}
        onKeyDown={event => keyboard.onKeyDown?.(event)}
      >
        <Dialog.Title className="visually-hidden">{activeItem.title ?? viewerTitle}</Dialog.Title>

        <div
          ref={trackRef}
          className={cx(styles.track, zoomed && styles.trackLocked)}
          style={dragY === 0 ? undefined : { transform: `translateY(${dragY}px)` }}
          onScroll={handleScroll}
        >
          {items.map((item, pageIndex) => (
            <div key={item.key} className={styles.slot}>
              {size !== null && Math.abs(pageIndex - activeIndex) <= PAGE_WINDOW
                ? item.type === 'image'
                  ? (
                      <ImagePage
                        item={item}
                        active={pageIndex === activeIndex}
                        size={size}
                        zoom={zoom}
                        maxZoom={maxZoom}
                        doubleTapZoom={doubleTapZoom}
                        swipeToDismiss={swipeToDismiss}
                        imageErrorLabel={imageErrorLabel}
                        commands={commands}
                        onZoomChange={handleZoomChange}
                        onTap={toggleChrome}
                        onDrag={setDragY}
                        onDismiss={onClose}
                      />
                    )
                  : (
                      <VideoPage
                        item={item}
                        active={pageIndex === activeIndex}
                        videoControls={videoControls}
                        autoPlay={autoPlay}
                        labels={labels}
                        onControlsVisibilityChange={videoControls === 'custom' ? handleVideoChrome : undefined}
                      />
                    )
                : null}
            </div>
          ))}
        </div>

        <div className={cx(styles.chrome, !chromeShown && styles.chromeHidden)}>
          <div className={styles.topBar}>
            <MediaControlButton ref={closeRef} icon="x" label={closeLabel} onClick={onClose} />
            <div className={styles.titleSlot}>
              {activeItem.title === undefined ? null : <span className={styles.title}>{activeItem.title}</span>}
            </div>
            {count > 1 ? <span className={styles.counter}>{counter}</span> : null}
          </div>

          {showArrows && activeIndex > 0
            ? (
                <div className={cx(styles.edge, styles.edgeStart)}>
                  <MediaControlButton icon="chevron-left" label={previousLabel} onClick={() => goTo(activeIndex - 1)} />
                </div>
              )
            : null}
          {showArrows && activeIndex < count - 1
            ? (
                <div className={cx(styles.edge, styles.edgeEnd)}>
                  <MediaControlButton icon="chevron-right" label={nextLabel} onClick={() => goTo(activeIndex + 1)} />
                </div>
              )
            : null}
        </div>

        <p className="visually-hidden" aria-live="polite">{spoken}</p>
      </Dialog.Content>
    </>
  )
}

// ============================================================================
// Pages
// ============================================================================

interface VideoPageProps {
  item: VideoItem
  active: boolean
  videoControls: 'custom' | 'native'
  autoPlay: boolean
  labels?: VideoLabels
  onControlsVisibilityChange?: (visible: boolean) => void
}

/** Only the shown page mounts a `Video`; leaving it unmounts the player, which stops playback. */
function VideoPage({ item, active, videoControls, autoPlay, labels, onControlsVisibilityChange }: VideoPageProps) {
  if (!active) {
    return (
      <div className={styles.page} aria-hidden>
        {item.poster === undefined || item.poster === '' ? null : <img src={item.poster} alt="" className={styles.poster} draggable={false} />}
        <span className={styles.playGlyph}>
          <Icon name="play" size={28} />
        </span>
      </div>
    )
  }
  return (
    <div className={styles.page}>
      <Video
        source={item.source}
        controls={videoControls}
        fill
        fit="contain"
        poster={item.poster}
        autoPlay={autoPlay}
        allowsFullscreen={false}
        title={item.title}
        labels={labels}
        onControlsVisibilityChange={onControlsVisibilityChange}
        className={styles.video}
      />
    </div>
  )
}

interface ImagePageProps {
  item: ImageItem
  active: boolean
  size: Size
  zoom: boolean
  maxZoom: number
  doubleTapZoom: number
  swipeToDismiss: boolean
  imageErrorLabel: string
  commands: { current: ZoomCommands | null }
  onZoomChange: (key: string, zoomed: boolean) => void
  onTap: () => void
  onDrag: (dy: number) => void
  onDismiss: () => void
}

interface Gesture {
  pointerId: number
  pointerType: string
  start: { x: number; y: number; time: number }
  transform: ZoomTransform
  mode: 'pending' | 'pan' | 'dismiss' | 'none'
  dy: number
}

function ImagePage({
  item,
  active,
  size,
  zoom,
  maxZoom,
  doubleTapZoom,
  swipeToDismiss,
  imageErrorLabel,
  commands,
  onZoomChange,
  onTap,
  onDrag,
  onDismiss,
}: ImagePageProps) {
  const pageRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading')
  const [natural, setNatural] = useState<Size | null>(null)
  const [transform, setTransform] = useState<ZoomTransform>(IDENTITY_TRANSFORM)
  const [panning, setPanning] = useState(false)
  const [pinching, setPinching] = useState(false)
  const geometry = { natural, viewport: size }
  const geometryRef = useRef(geometry)
  geometryRef.current = geometry
  const zoomed = isZoomed(transform.scale)

  useEffect(() => {
    onZoomChange(item.key, zoomed)
  }, [item.key, zoomed, onZoomChange])
  useEffect(() => () => onZoomChange(item.key, false), [item.key, onZoomChange])

  // A page change resets zoom.
  const [wasActive, setWasActive] = useState(active)
  if (wasActive !== active) {
    setWasActive(active)
    if (!active) setTransform(IDENTITY_TRANSFORM)
  }

  // The shown page answers the keyboard's zoom keys, about the center.
  useEffect(() => {
    if (!active || !zoom) return
    const mine: ZoomCommands = {
      zoomIn: () => setTransform(current => zoomAround(current, stepScale(current.scale, 1, maxZoom), { x: 0, y: 0 }, geometryRef.current)),
      zoomOut: () =>
        setTransform((current) => {
          const next = stepScale(current.scale, -1, maxZoom)
          return next <= 1 ? IDENTITY_TRANSFORM : zoomAround(current, next, { x: 0, y: 0 }, geometryRef.current)
        }),
      reset: () => setTransform(IDENTITY_TRANSFORM),
    }
    commands.current = mine
    return () => {
      if (commands.current === mine) commands.current = null
    }
  }, [active, zoom, maxZoom, commands])

  // Ctrl or Cmd + wheel (a trackpad pinch) zooms around the cursor. A plain wheel is left to the page scroller.
  useEffect(() => {
    const page = pageRef.current
    if (page === null || !zoom) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const focal = centered(page, event.clientX, event.clientY)
      const factor = wheelZoomFactor(event.deltaY, event.deltaMode)
      setTransform((current) => {
        const next = clampScale(current.scale * factor, maxZoom)
        return isZoomed(next) ? zoomAround(current, next, focal, geometryRef.current) : IDENTITY_TRANSFORM
      })
    }
    page.addEventListener('wheel', onWheel, { passive: false })
    return () => page.removeEventListener('wheel', onWheel)
  }, [zoom, maxZoom])

  // --- Pointer gestures: tap, double tap, pan, pinch, swipe to close ------------------
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<Gesture | null>(null)
  const pinch = useRef<PinchStart | null>(null)
  const lastTap = useRef<TapSample | null>(null)
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (tapTimer.current !== null) clearTimeout(tapTimer.current)
  }, [])

  const transformRef = useRef(transform)
  transformRef.current = transform

  const beginSingle = (event: ReactPointerEvent<HTMLDivElement>) => {
    gesture.current = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      start: { x: event.clientX, y: event.clientY, time: event.timeStamp },
      transform: transformRef.current,
      mode: 'pending',
      dy: 0,
    }
  }

  const pinchPoints = (): [Point, Point] | null => {
    const page = pageRef.current
    const values = [...pointers.current.values()]
    if (page === null || values.length < 2) return null
    return [centered(page, values[0].x, values[0].y), centered(page, values[1].x, values[1].y)]
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (event.pointerType === 'mouse') event.currentTarget.setPointerCapture(event.pointerId)
    if (pointers.current.size === 2 && zoom) {
      const points = pinchPoints()
      if (points !== null) {
        pinch.current = { transform: transformRef.current, distance: distanceBetween(...points), midpoint: midpointOf(...points) }
        setPinching(true)
      }
      gesture.current = null
      return
    }
    if (pointers.current.size === 1) beginSingle(event)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pinch.current !== null) {
      const points = pinchPoints()
      if (points === null) return
      setTransform(pinchTransform(pinch.current, { distance: distanceBetween(...points), midpoint: midpointOf(...points) }, { maxZoom, geometry: geometryRef.current }))
      return
    }
    const current = gesture.current
    if (current === null || current.pointerId !== event.pointerId) return
    const dx = event.clientX - current.start.x
    const dy = event.clientY - current.start.y
    if (current.mode === 'pending') {
      if (isZoomed(current.transform.scale)) {
        if (Math.hypot(dx, dy) > 3) {
          current.mode = 'pan'
          setPanning(true)
        }
      } else if (swipeToDismiss && current.pointerType === 'touch' && dragIntent(dx, dy) === 'vertical') {
        current.mode = 'dismiss'
      } else if (dragIntent(dx, dy) !== undefined) {
        current.mode = 'none'
      }
    }
    if (current.mode === 'pan') {
      setTransform(clampTransform({ scale: current.transform.scale, x: current.transform.x + dx, y: current.transform.y + dy }, geometryRef.current))
    } else if (current.mode === 'dismiss') {
      current.dy = dy
      onDrag(dy)
    }
  }

  const endPointer = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.delete(event.pointerId)

    if (pinch.current !== null) {
      if (pointers.current.size < 2) {
        pinch.current = null
        setPinching(false)
        setTransform(current => settleTransform(current, { maxZoom, geometry: geometryRef.current }))
        // The finger still down carries on as a pan from here.
        gesture.current = null
      }
      return
    }

    const current = gesture.current
    gesture.current = null
    setPanning(false)
    if (current === null || current.pointerId !== event.pointerId) return

    if (current.mode === 'dismiss') {
      const elapsed = Math.max(1, event.timeStamp - current.start.time)
      if (!cancelled && dismissDecision(current.dy, current.dy / elapsed) === 'close') onDismiss()
      else onDrag(0)
      return
    }
    if (cancelled || current.mode !== 'pending') return

    const dx = event.clientX - current.start.x
    const dy = event.clientY - current.start.y
    if (!isTap(dx, dy, event.timeStamp - current.start.time)) return
    const sample: TapSample = { time: event.timeStamp, x: event.clientX, y: event.clientY }
    if (zoom && isDoubleTap(lastTap.current, sample)) {
      lastTap.current = null
      if (tapTimer.current !== null) clearTimeout(tapTimer.current)
      tapTimer.current = null
      const page = pageRef.current
      if (page === null) return
      const point = centered(page, event.clientX, event.clientY)
      setTransform(currentTransform => doubleTapTransform(currentTransform, point, { doubleTapZoom, maxZoom, geometry: geometryRef.current }))
      return
    }
    lastTap.current = sample
    // A single tap toggles the chrome once it is clear no second tap is coming.
    if (tapTimer.current !== null) clearTimeout(tapTimer.current)
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null
      onTap()
    }, zoom ? DOUBLE_TAP_MS : 0)
  }

  const layer: CSSProperties = {
    transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
  }

  return (
    <div
      ref={pageRef}
      className={cx(
        styles.page,
        styles.imagePage,
        zoom && !zoomed && styles.zoomIn,
        zoomed && (panning ? styles.grabbing : styles.grab),
        zoomed && styles.touchZoomed,
      )}
      aria-hidden={active ? undefined : true}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={event => endPointer(event, false)}
      onPointerCancel={event => endPointer(event, true)}
    >
      <div className={cx(styles.zoomLayer, !pinching && !panning && styles.zoomEase)} style={layer}>
        {status !== 'loaded' && item.placeholder !== undefined && item.placeholder !== ''
          ? <img src={item.placeholder} alt="" className={styles.picture} draggable={false} />
          : null}
        {status === 'failed'
          ? null
          : (
              <img
                src={uriOf(item.source)}
                alt={item.alt}
                className={cx(styles.picture, status !== 'loaded' && styles.pictureLoading)}
                draggable={false}
                onLoad={(event) => {
                  const image = event.currentTarget
                  setNatural({ width: image.naturalWidth, height: image.naturalHeight })
                  setStatus('loaded')
                }}
                onError={() => setStatus('failed')}
              />
            )}
      </div>
      {status === 'failed'
        ? (
            <div className={styles.error} role="img" aria-label={item.alt === '' ? imageErrorLabel : `${item.alt}. ${imageErrorLabel}`}>
              <Icon name="image-off" size={24} />
              <span className={styles.errorText}>{imageErrorLabel}</span>
            </div>
          )
        : null}
    </div>
  )
}

/** A client point as the zoom math measures it: from the page's center, y down. */
function centered(page: HTMLElement, clientX: number, clientY: number): Point {
  const rect = page.getBoundingClientRect()
  return { x: clientX - (rect.left + rect.width / 2), y: clientY - (rect.top + rect.height / 2) }
}
