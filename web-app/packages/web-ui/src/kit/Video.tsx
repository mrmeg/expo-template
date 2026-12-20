/**
 * A video that sizes from its own aspect ratio: the Expo kit's `Video`
 * (`packages/ui/src/components/Video.tsx`) on a native `<video>`.
 *
 *   <Video source={clip.url} controls="custom" aspectRatio={{ width: 640, height: 360 }} poster={clip.poster} title="Color bars" />
 *   <Video source={loop} controls="none" aspectRatio="16:9" autoPlay muted loop />
 *
 * Pick who draws the controls with `controls`:
 *
 * - `"native"` (default): the browser's. Picture in Picture and captions
 *   menus are the browser's too.
 * - `"custom"`: the kit's, the same in every browser: a center play button,
 *   and a bar with play, a scrubber, the time, mute, captions (when the video
 *   has a subtitle or captions track) and full screen. They fade 3s after the
 *   last interaction while playing, and a tap on the video hides or shows
 *   them. Hover, focus inside the player, a pause and the end bring them back.
 *   While the player has focus: Space or K plays, ←/→ seek 5s, ↑/↓ change the
 *   volume, M mutes, F goes full screen.
 * - `"none"`: bare playback, for a muted loop or your own controls (`videoRef`).
 *
 * The frame is black and sized like `Image`: `aspectRatio` fills the parent's
 * width at that ratio, capped by `maxWidth` / `maxHeight` and centered;
 * `"auto"` (the default) starts at 16:9 and moves to the video's own ratio
 * once its metadata arrives; `fill` fills a positioned parent. The bar's
 * layout follows the frame's own size (container queries), so the server's
 * HTML is already laid out: under 420px wide the scrubber takes its own row,
 * under 240px the time drops, and a short frame shrinks or hides the center
 * button.
 *
 * Browsers allow `autoPlay` only with `muted`; a refused play leaves the video
 * paused with its play button showing. Each `<video>` holds a decoder, so a
 * page of many shows posters and mounts a `Video` on demand.
 */
import { useCallback, useEffect, useEffectEvent, useRef, useState, type HTMLAttributes, type ReactNode, type Ref, type SyntheticEvent } from 'react'

import { useMediaKeyboard } from '@mrmeg/expo-ui/hooks/useMediaKeyboard'

import { translateText } from '@/packages/ui/src/lib/i18n'
import { formatMediaTime } from '@/packages/ui/src/lib/mediaTime'
import {
  enterElementFullscreen,
  exitElementFullscreen,
  getFullscreenElement,
  subscribeFullscreenChange,
} from '@/packages/ui/src/lib/webFullscreen'

import { cx } from './cx'
import chrome from './mediaChrome.module.css'
import { MediaControlButton } from './MediaControlButton'
import { mediaFrameCss, useMediaAspectRatio, type MediaAspectRatio, type MediaRadius } from './mediaFrame'
import { MediaScrubber } from './MediaScrubber'
import { Spinner } from './Spinner'
import styles from './Video.module.css'

/** How the picture fills its frame (CSS `object-fit`). */
export type VideoFit = 'contain' | 'cover' | 'fill'

/** Who draws the controls: the browser's, the kit's, or none. */
export type VideoControls = 'native' | 'custom' | 'none'

/** A URL, or `{ uri, contentType }`. */
export type VideoSource = string | { uri: string; contentType?: string }

/** Translatable labels for `Video`'s custom controls and error state. */
export interface VideoLabels {
  video?: string
  play?: string
  pause?: string
  replay?: string
  mute?: string
  unmute?: string
  seek?: string
  loading?: string
  retry?: string
  captionsOn?: string
  captionsOff?: string
  enterFullscreen?: string
  exitFullscreen?: string
  videoError?: string
}

export interface VideoProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onError' | 'title' | 'children'> {
  /** What to play. A new value replaces the source in place. */
  source?: VideoSource | null
  /** @default "native" */
  controls?: VideoControls
  /** @default "contain" */
  fit?: VideoFit
  /** The frame's shape. `"auto"` draws at 16:9 until the video reports its size. @default "auto" */
  aspectRatio?: MediaAspectRatio | 'auto'
  /** Largest frame width, in px. */
  maxWidth?: number
  /** Largest frame height, in px, enforced through the width so the frame stays centered. */
  maxHeight?: number
  /** Absolutely fill the positioned parent. Wins over `aspectRatio`. */
  fill?: boolean
  /** @default "none" */
  radius?: MediaRadius
  /** A picture shown until playback first starts. */
  poster?: string
  /** Start playing on mount. Browsers allow it only with `muted`. @default false */
  autoPlay?: boolean
  loop?: boolean
  /** Start muted. */
  muted?: boolean
  /** A full-screen control (`"custom"`), or the browser's own (`"native"`). @default true */
  allowsFullscreen?: boolean
  /** @default true */
  allowsPictureInPicture?: boolean
  /** @default "metadata" */
  preload?: 'none' | 'metadata' | 'auto'
  /** Names the video for assistive technology, and the error state. @default "Video" */
  title?: string
  /** Translatable labels for custom controls and error states. Defaults to `translateText` / English. */
  labels?: VideoLabels
  onPlayingChange?: (playing: boolean) => void
  /** Playback reached the end (on every pass when looping). */
  onEnd?: () => void
  /** Loading or playback failed. */
  onError?: (message: string) => void
  /** `controls="custom"` only: the controls faded in or out. Called once on mount with the first state. */
  onControlsVisibilityChange?: (visible: boolean) => void
  /** The `<video>` itself, for your own controls (the Expo kit's `player`). */
  videoRef?: Ref<HTMLVideoElement>
  /** `<track>` elements: a `subtitles` or `captions` track adds the captions button. */
  children?: ReactNode
}

const FALLBACK_RATIO = 16 / 9
const HIDE_DELAY_MS = 3000
const KEY_SEEK_SECONDS = 5
const VOLUME_STEP = 0.1
const HAVE_FUTURE_DATA = 3

const copy = (key: string, fallback: string): string => translateText(key, fallback) ?? fallback
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

interface Snapshot {
  paused: boolean
  ended: boolean
  time: number
  duration: number
  buffered: number
  muted: boolean
  failed: boolean
  readyState: number
  captions: number
  captionsOn: boolean
}

const INITIAL: Snapshot = {
  paused: true,
  ended: false,
  time: 0,
  duration: Number.NaN,
  buffered: 0,
  muted: false,
  failed: false,
  readyState: 0,
  captions: 0,
  captionsOn: false,
}

function captionTracks(element: HTMLVideoElement): TextTrack[] {
  return Array.from(element.textTracks).filter(track => track.kind === 'subtitles' || track.kind === 'captions')
}

/** The end of the buffered range the playhead is in, or the last one. */
function bufferedEnd(element: HTMLVideoElement): number {
  const ranges = element.buffered
  for (let index = 0; index < ranges.length; index += 1) {
    if (ranges.start(index) <= element.currentTime && element.currentTime <= ranges.end(index)) return ranges.end(index)
  }
  return ranges.length > 0 ? ranges.end(ranges.length - 1) : 0
}

function read(element: HTMLVideoElement): Snapshot {
  const tracks = captionTracks(element)
  return {
    paused: element.paused,
    ended: element.ended,
    time: element.currentTime,
    duration: element.duration,
    buffered: bufferedEnd(element),
    muted: element.muted,
    failed: element.error !== null,
    readyState: element.readyState,
    captions: tracks.length,
    captionsOn: tracks.some(track => track.mode === 'showing'),
  }
}

function sourceUri(source: VideoProps['source']): string | undefined {
  if (source === null || source === undefined) return undefined
  const uri = typeof source === 'string' ? source : source.uri
  return uri === '' ? undefined : uri
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value)
  else if (ref !== null && ref !== undefined) (ref as { current: T | null }).current = value
}

/** iPhone Safari cannot put an element in full screen, only its `<video>`. */
type WebkitVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitDisplayingFullscreen?: boolean }

export function Video({
  source,
  controls = 'native',
  fit = 'contain',
  aspectRatio = 'auto',
  maxWidth,
  maxHeight,
  fill = false,
  radius = 'none',
  poster,
  autoPlay = false,
  loop = false,
  muted = false,
  allowsFullscreen = true,
  allowsPictureInPicture = true,
  preload,
  title,
  labels,
  onPlayingChange,
  onEnd,
  onError,
  onControlsVisibilityChange,
  videoRef,
  children,
  className,
  style,
  onFocus,
  ...rest
}: VideoProps) {
  const custom = controls === 'custom'
  const uri = sourceUri(source)
  const { ratio, reportNaturalSize } = useMediaAspectRatio(aspectRatio, FALLBACK_RATIO)
  const frameRef = useRef<HTMLDivElement>(null)
  const elementRef = useRef<HTMLVideoElement | null>(null)
  const [snapshot, setSnapshot] = useState<Snapshot>(() => ({ ...INITIAL, muted }))

  const errorText = labels?.videoError ?? copy('media.videoError', 'Video failed to load')
  const label = title ?? labels?.video ?? copy('media.video', 'Video')

  const sync = useCallback(() => {
    const element = elementRef.current
    if (element !== null) setSnapshot(read(element))
  }, [])

  const reportError = useEffectEvent(() => onError?.(errorText))

  // What happened before hydration (metadata, an error) is read back from the element.
  useEffect(() => {
    const element = elementRef.current
    if (element === null) return
    sync()
    if (element.videoWidth > 0) reportNaturalSize(element.videoWidth, element.videoHeight)
    if (element.error !== null) reportError()
  }, [uri, sync, reportNaturalSize])

  useEffect(() => {
    const element = elementRef.current
    if (!autoPlay || element === null) return
    element.play().catch(() => {})
  }, [autoPlay, uri])

  const playing = !snapshot.paused && !snapshot.ended
  const reportPlaying = useEffectEvent((value: boolean) => onPlayingChange?.(value))
  const firstPlaying = useRef(true)
  useEffect(() => {
    if (firstPlaying.current) {
      firstPlaying.current = false
      return
    }
    reportPlaying(playing)
  }, [playing])

  // --- Chrome visibility (custom controls) ------------------------------------
  const [visible, setVisible] = useState(true)
  const [hovered, setHovered] = useState(false)
  const [focusWithin, setFocusWithin] = useState(false)
  const [bumps, setBumps] = useState(0)

  const bump = useCallback(() => {
    setVisible(true)
    setBumps(count => count + 1)
  }, [])

  // A pause or the end brings the controls back, so the way to resume is on screen.
  const [wasPlaying, setWasPlaying] = useState(playing)
  if (wasPlaying !== playing) {
    setWasPlaying(playing)
    if (!playing) setVisible(true)
  }

  useEffect(() => {
    if (!custom || !visible || !playing || hovered || focusWithin) return
    const timer = setTimeout(() => setVisible(false), HIDE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [custom, visible, playing, hovered, focusWithin, bumps])

  const chromeShown = custom && (visible || hovered || focusWithin)
  const reportChrome = useEffectEvent((shown: boolean) => onControlsVisibilityChange?.(shown))
  useEffect(() => {
    if (custom) reportChrome(chromeShown)
  }, [custom, chromeShown])

  // A tap on the picture hides the controls when they are up and shows them when they are not.
  // Under a mouse they stay up while it hovers, so a click only resets the timer.
  const toggleChrome = () => {
    if (hovered || !visible) bump()
    else setVisible(false)
  }

  // --- Commands ------------------------------------------------------------------
  const element = () => elementRef.current

  const play = () => {
    element()?.play().catch(() => {})
  }

  const togglePlay = () => {
    bump()
    const video = element()
    if (video === null) return
    if (video.ended) {
      video.currentTime = 0
      play()
    } else if (video.paused) {
      play()
    } else {
      video.pause()
    }
  }

  const seekTo = (seconds: number) => {
    const video = element()
    if (video === null || !Number.isFinite(video.duration)) return
    video.currentTime = clamp(seconds, 0, video.duration)
    sync()
  }

  const toggleMute = () => {
    bump()
    const video = element()
    if (video !== null) video.muted = !video.muted
  }

  const changeVolume = (delta: number) => {
    bump()
    const video = element()
    if (video === null) return
    video.volume = clamp(video.volume + delta, 0, 1)
    if (delta > 0 && video.muted) video.muted = false
  }

  const toggleCaptions = () => {
    bump()
    const video = element()
    if (video === null) return
    const tracks = captionTracks(video)
    const on = tracks.some(track => track.mode === 'showing')
    tracks.forEach((track, index) => {
      track.mode = !on && index === 0 ? 'showing' : 'disabled'
    })
    sync()
  }

  const resumeAfterScrub = useRef(false)
  const scrubStart = () => {
    bump()
    const video = element()
    resumeAfterScrub.current = video !== null && !video.paused
    video?.pause()
  }
  const scrubEnd = (seconds: number) => {
    bump()
    seekTo(seconds)
    if (resumeAfterScrub.current) play()
    resumeAfterScrub.current = false
  }

  const retry = () => {
    const video = element()
    if (video === null) return
    video.load()
    sync()
  }

  // --- Full screen ---------------------------------------------------------------
  // The frame goes full screen, so the kit's controls stay. iPhone Safari can only do that to the `<video>`, with its own controls.
  const [frameFullscreen, setFrameFullscreen] = useState(false)
  const [videoFullscreen, setVideoFullscreen] = useState(false)
  useEffect(() => subscribeFullscreenChange(() => setFrameFullscreen(getFullscreenElement() === frameRef.current)), [])
  useEffect(() => {
    const video = elementRef.current
    if (video === null) return
    const begin = () => setVideoFullscreen(true)
    const end = () => setVideoFullscreen(false)
    video.addEventListener('webkitbeginfullscreen', begin)
    video.addEventListener('webkitendfullscreen', end)
    return () => {
      video.removeEventListener('webkitbeginfullscreen', begin)
      video.removeEventListener('webkitendfullscreen', end)
    }
  }, [])
  const fullscreen = frameFullscreen || videoFullscreen

  const toggleFullscreen = () => {
    bump()
    if (fullscreen) {
      void exitElementFullscreen()
      return
    }
    void enterElementFullscreen(frameRef.current).then((entered) => {
      if (!entered) (element() as WebkitVideo | null)?.webkitEnterFullscreen?.()
    })
  }

  const keyboard = useMediaKeyboard(
    custom
      ? {
          togglePlay,
          seekBack: () => {
            bump()
            seekTo(snapshot.time - KEY_SEEK_SECONDS)
          },
          seekForward: () => {
            bump()
            seekTo(snapshot.time + KEY_SEEK_SECONDS)
          },
          volumeUp: () => changeVolume(VOLUME_STEP),
          volumeDown: () => changeVolume(-VOLUME_STEP),
          toggleMute,
          toggleFullscreen: allowsFullscreen ? toggleFullscreen : undefined,
        }
      : {},
  )

  // --- Derived ---------------------------------------------------------------------
  const failed = snapshot.failed
  const waiting = !failed && uri !== undefined && !snapshot.paused && snapshot.readyState < HAVE_FUTURE_DATA
  const ended = snapshot.ended
  const live = snapshot.duration === Number.POSITIVE_INFINITY
  const playIcon = ended ? 'rotate-ccw' : playing ? 'pause' : 'play'
  const playLabel = ended
    ? (labels?.replay ?? copy('media.replay', 'Replay'))
    : playing
      ? (labels?.pause ?? copy('media.pause', 'Pause'))
      : (labels?.play ?? copy('media.play', 'Play'))
  const timeText = live
    ? formatMediaTime(Number.POSITIVE_INFINITY)
    : `${formatMediaTime(snapshot.time, snapshot.duration)} / ${formatMediaTime(snapshot.duration > 0 ? snapshot.duration : Number.NaN)}`

  const mediaEvents = {
    onPlay: sync,
    onPause: sync,
    onEnded: () => {
      sync()
      onEnd?.()
    },
    onTimeUpdate: sync,
    onDurationChange: sync,
    onProgress: sync,
    onWaiting: sync,
    onCanPlay: sync,
    onSeeked: sync,
    onVolumeChange: sync,
    onPlaying: sync,
    onLoadedMetadata: (event: SyntheticEvent<HTMLVideoElement>) => {
      reportNaturalSize(event.currentTarget.videoWidth, event.currentTarget.videoHeight)
      sync()
    },
    onError: () => {
      sync()
      onError?.(errorText)
    },
  }

  return (
    <div
      {...rest}
      ref={frameRef}
      role={controls === 'native' ? undefined : 'group'}
      aria-label={controls === 'native' ? undefined : label}
      tabIndex={custom ? 0 : undefined}
      onKeyDown={custom ? event => keyboard.onKeyDown?.(event) : undefined}
      onFocus={(event) => {
        if (custom) {
          // A control reached by keyboard keeps the controls up; a clicked button, or the frame itself, does not.
          const target = event.target as Element
          setFocusWithin(target !== event.currentTarget && target.matches(':focus-visible'))
          bump()
        }
        onFocus?.(event)
      }}
      onBlur={(event) => {
        if (custom && !event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusWithin(false)
      }}
      className={cx(chrome.chrome, styles.frame, fullscreen && styles.fullscreen, className)}
      style={{ ...mediaFrameCss({ ratio, maxWidth, maxHeight, fill, radius }), ...style }}
    >
      <video
        ref={(node) => {
          elementRef.current = node
          assignRef(videoRef, node)
        }}
        className={cx(styles.video, controls !== 'native' && styles.passive)}
        style={{ objectFit: fit }}
        src={uri}
        poster={poster}
        preload={preload ?? (poster === undefined ? 'auto' : 'metadata')}
        controls={controls === 'native'}
        controlsList={controls === 'native' && !allowsFullscreen ? 'nofullscreen' : undefined}
        disablePictureInPicture={!allowsPictureInPicture || undefined}
        autoPlay={autoPlay}
        loop={loop}
        muted={muted}
        playsInline
        aria-label={controls === 'native' ? label : undefined}
        {...mediaEvents}
        onLoadStart={sync}
      >
        {children}
      </video>

      <div
        className={cx(styles.surface, custom && styles.interactive)}
        onClick={custom ? toggleChrome : undefined}
        onPointerEnter={custom ? event => event.pointerType === 'mouse' && setHovered(true) : undefined}
        onPointerLeave={custom ? event => event.pointerType === 'mouse' && setHovered(false) : undefined}
        onPointerMove={custom ? event => event.pointerType === 'mouse' && bump() : undefined}
      >
        {waiting
          ? (
              <div className={cx(styles.layer, styles.centered, styles.passiveLayer)}>
                <Spinner size={32} label={labels?.loading ?? copy('media.loading', 'Loading')} className={styles.spinner} />
              </div>
            )
          : null}

        {custom && !failed
          ? (
              <div
                className={cx(styles.chrome, !chromeShown && styles.chromeHidden)}
                inert={!chromeShown}
                data-shown={chromeShown}
              >
                {waiting
                  ? null
                  : (
                      <div className={cx(styles.layer, styles.centered, styles.passiveLayer)}>
                        <MediaControlButton
                          size="lg"
                          icon={playIcon}
                          label={playLabel}
                          className={styles.center}
                          onClick={(event) => {
                            event.stopPropagation()
                            togglePlay()
                          }}
                        />
                      </div>
                    )}
                <div className={styles.bar} onClick={event => event.stopPropagation()}>
                  <MediaControlButton size="sm" icon={playIcon} label={playLabel} onClick={togglePlay} />
                  <MediaScrubber
                    tone="overlay"
                    className={styles.scrubber}
                    value={snapshot.time}
                    duration={live ? Number.POSITIVE_INFINITY : snapshot.duration}
                    buffered={snapshot.buffered}
                    disabled={live}
                    label={labels?.seek ?? copy('media.seek', 'Seek')}
                    onScrubStart={scrubStart}
                    onScrubEnd={scrubEnd}
                  />
                  <span className={styles.time}>{timeText}</span>
                  <span className={styles.spacer} />
                  <div className={styles.buttons}>
                    <MediaControlButton
                      size="sm"
                      icon={snapshot.muted ? 'volume-x' : 'volume-2'}
                      selected={snapshot.muted}
                      label={snapshot.muted
                        ? (labels?.unmute ?? copy('media.unmute', 'Unmute'))
                        : (labels?.mute ?? copy('media.mute', 'Mute'))}
                      onClick={toggleMute}
                    />
                    {snapshot.captions > 0
                      ? (
                          <MediaControlButton
                            size="sm"
                            icon="captions"
                            selected={snapshot.captionsOn}
                            label={snapshot.captionsOn
                              ? (labels?.captionsOff ?? copy('media.captionsOff', 'Turn captions off'))
                              : (labels?.captionsOn ?? copy('media.captionsOn', 'Turn captions on'))}
                            onClick={toggleCaptions}
                          />
                        )
                      : null}
                    {allowsFullscreen
                      ? (
                          <MediaControlButton
                            size="sm"
                            icon={fullscreen ? 'minimize' : 'maximize'}
                            label={fullscreen
                              ? (labels?.exitFullscreen ?? copy('media.exitFullscreen', 'Exit full screen'))
                              : (labels?.enterFullscreen ?? copy('media.enterFullscreen', 'Enter full screen'))}
                            onClick={toggleFullscreen}
                          />
                        )
                      : null}
                  </div>
                </div>
              </div>
            )
          : null}

        {failed
          ? (
              <div className={cx(styles.layer, styles.centered, styles.error)} role="alert" aria-label={title === undefined ? errorText : `${title}. ${errorText}`}>
                <span className={styles.errorText}>{errorText}</span>
                {uri === undefined
                  ? null
                  : <MediaControlButton icon="rotate-ccw" label={labels?.retry ?? copy('media.retry', 'Retry')} onClick={retry} />}
              </div>
            )
          : null}
      </div>
    </div>
  )
}
