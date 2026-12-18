/**
 * A flat audio player with the same controls in every browser: the Expo kit's
 * `AudioPlayer` (`packages/ui/src/components/AudioPlayer.tsx`) on an
 * `<audio>` element. It draws no container; put it in a `Card` or an `Item`
 * row when you want one.
 *
 *   <AudioPlayer source={note.url} />
 *   <AudioPlayer variant="full" source={episode.url} title={episode.title} subtitle={show.name} artwork={show.cover} />
 *
 * `compact` (the default) is one row: play, a scrubber, the time and an
 * optional mute button. Its time shows the length until playback starts, then
 * the position. `full` adds a 56px picture, a title and subtitle, the elapsed
 * and `-remaining` times and a speed button that cycles 1×, 1.25×, 1.5×, 2×,
 * 0.75×.
 *
 * The `<audio>` is in the server's HTML, so the browser reads the file's length
 * at once; the controls stay disabled until the page hydrates. A live stream
 * (no length) shows `Live` and disables the scrubber. A file that fails to
 * load, or no `source`, disables the controls and shows "Audio unavailable".
 * Focus the player for Space or K (play and pause), ←/→ (5s) and M (mute).
 */
import { useHydrated } from '@tanstack/react-router'
import { useCallback, useEffect, useEffectEvent, useRef, useState, type CSSProperties, type Ref } from 'react'

import { useMediaKeyboard } from '@mrmeg/expo-ui/hooks/useMediaKeyboard'

import { translateText } from '@/packages/ui/src/lib/i18n'
import { formatMediaTime } from '@/packages/ui/src/lib/mediaTime'

import styles from './AudioPlayer.module.css'
import { Button } from './Button'
import { cx } from './cx'
import { Icon } from './Icon'
import { IconButton } from './IconButton'
import { Image } from './Image'
import { MediaScrubber } from './MediaScrubber'
import { Spinner } from './Spinner'
import { Text } from './Text'

export interface AudioPlayerProps {
  /** What to play: a URL or `{ uri }`. A missing source (`null`, `undefined`, `""`) shows the unavailable state and calls `onError`. */
  source?: string | { uri: string } | null
  /** `compact` is one row (voice notes, attachments); `full` adds artwork, title, times and speed. @default "compact" */
  variant?: 'compact' | 'full'
  /** Shown in `full`; in both variants it names the controls ("Play {title}"). */
  title?: string
  /** `full` only, under the title. */
  subtitle?: string
  /** `full` only: a 56px picture beside the title, by URL. */
  artwork?: string
  /** `full` only. @default true */
  showSpeed?: boolean
  /** A mute button. The M key mutes either way. @default false */
  showMute?: boolean
  /** Start playing on mount. Browsers block it before a user gesture; the refusal goes to `onError`. @default false */
  autoPlay?: boolean
  loop?: boolean
  onPlayingChange?: (playing: boolean) => void
  /** Playback reached the end (not called while looping). */
  onEnd?: () => void
  /** The source failed to load, was missing, or a play request was refused. Called once per message. */
  onError?: (message: string) => void
  /** The `<audio>` itself. */
  audioRef?: Ref<HTMLAudioElement>
  className?: string
  style?: CSSProperties
}

const SPEEDS = [1, 1.25, 1.5, 2, 0.75] as const
const SEEK_STEP = 5
const HAVE_FUTURE_DATA = 3

const copy = (key: string, fallback: string, values?: Record<string, string>): string =>
  translateText(key, fallback, values) ?? fallback
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const speedText = (rate: number) => `${rate}×`

function sourceUri(source: AudioPlayerProps['source']): string | undefined {
  if (source === null || source === undefined) return undefined
  const uri = typeof source === 'string' ? source : source.uri
  return uri === '' ? undefined : uri
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value)
  else if (ref !== null && ref !== undefined) (ref as { current: T | null }).current = value
}

interface Snapshot {
  paused: boolean
  ended: boolean
  time: number
  duration: number
  muted: boolean
  rate: number
  failed: boolean
  readyState: number
}

const INITIAL: Snapshot = { paused: true, ended: false, time: 0, duration: Number.NaN, muted: false, rate: 1, failed: false, readyState: 0 }

function read(element: HTMLAudioElement): Snapshot {
  return {
    paused: element.paused,
    ended: element.ended,
    time: element.currentTime,
    duration: element.duration,
    muted: element.muted,
    rate: element.playbackRate,
    failed: element.error !== null,
    readyState: element.readyState,
  }
}

export function AudioPlayer({
  source,
  variant = 'compact',
  title,
  subtitle,
  artwork,
  showSpeed = true,
  showMute = false,
  autoPlay = false,
  loop,
  onPlayingChange,
  onEnd,
  onError,
  audioRef,
  className,
  style,
}: AudioPlayerProps) {
  const hydrated = useHydrated()
  const uri = sourceUri(source)
  const elementRef = useRef<HTMLAudioElement | null>(null)
  const [snapshot, setSnapshot] = useState<Snapshot>(INITIAL)
  const [wantsPlay, setWantsPlay] = useState(false)
  // Where a scrub is, and whether its end resumes what its start paused.
  const [scrub, setScrub] = useState<{ seconds: number; resume: boolean } | null>(null)
  const full = variant === 'full'
  const unavailableText = copy('media.audioError', 'Audio unavailable')

  // Each message goes to `onError` once, until playback works again.
  const lastError = useRef<string | null>(null)
  const report = useEffectEvent((message: string) => {
    if (lastError.current === message) return
    lastError.current = message
    onError?.(message)
  })

  const sync = useCallback(() => {
    const element = elementRef.current
    if (element === null) return
    const next = read(element)
    setSnapshot(next)
    if (next.failed) report(unavailableText)
    else if (Number.isFinite(next.duration) && next.duration > 0) lastError.current = null
  }, [unavailableText])

  // What happened before hydration (the length, an error) is read back from the element.
  useEffect(() => {
    if (uri === undefined) {
      report(unavailableText)
      return
    }
    sync()
  }, [uri, sync, unavailableText])

  const play = () => {
    const element = elementRef.current
    if (element === null || snapshot.failed) return
    setWantsPlay(true)
    element.play().catch((error: unknown) => {
      setWantsPlay(false)
      // A load failure arrives as the element's own error; this is a refusal (autoplay, a gesture rule).
      if (error instanceof DOMException && error.name === 'NotAllowedError') report(error.message)
    })
  }

  const pause = () => {
    setWantsPlay(false)
    elementRef.current?.pause()
  }

  const autoPlayed = useRef(false)
  useEffect(() => {
    if (!autoPlay || autoPlayed.current || !hydrated) return
    autoPlayed.current = true
    play()
    // Once, when the player can first play.
  }, [autoPlay, hydrated])

  // --- Derived -------------------------------------------------------------------
  const missing = uri === undefined
  const failed = missing || snapshot.failed
  const disabled = !hydrated || failed
  const duration = snapshot.duration
  const live = duration === Number.POSITIVE_INFINITY
  const known = !live && Number.isFinite(duration) && duration > 0
  const playing = scrub !== null ? scrub.resume : !snapshot.paused && !snapshot.ended
  const loading = !failed && wantsPlay && !snapshot.paused && snapshot.readyState < HAVE_FUTURE_DATA
  const position = scrub?.seconds ?? snapshot.time
  const idle = !playing && position <= 0

  const reportPlaying = useEffectEvent((value: boolean) => onPlayingChange?.(value))
  const lastPlaying = useRef(playing)
  useEffect(() => {
    if (lastPlaying.current === playing) return
    lastPlaying.current = playing
    reportPlaying(playing)
  }, [playing])

  const togglePlay = () => (playing || loading ? pause() : play())

  const seekTo = (seconds: number) => {
    const element = elementRef.current
    if (element === null || !known) return
    element.currentTime = clamp(seconds, 0, duration)
    sync()
  }

  const toggleMute = () => {
    const element = elementRef.current
    if (element !== null) element.muted = !element.muted
  }

  const cycleSpeed = () => {
    const element = elementRef.current
    if (element === null) return
    const current = SPEEDS.indexOf(element.playbackRate as (typeof SPEEDS)[number])
    element.playbackRate = SPEEDS[(current === -1 ? 0 : current + 1) % SPEEDS.length]
  }

  const keyboard = useMediaKeyboard({
    togglePlay: disabled ? undefined : togglePlay,
    seekBack: disabled || !known ? undefined : () => seekTo(snapshot.time - SEEK_STEP),
    seekForward: disabled || !known ? undefined : () => seekTo(snapshot.time + SEEK_STEP),
    toggleMute: disabled ? undefined : toggleMute,
  })

  // --- Readout -------------------------------------------------------------------
  const unknown = formatMediaTime(Number.NaN)
  const elapsed = live ? formatMediaTime(Number.POSITIVE_INFINITY) : !known && position <= 0 ? unknown : formatMediaTime(position, known ? duration : undefined)
  const compactTime = live ? elapsed : known && idle ? formatMediaTime(duration, duration) : elapsed
  // Counted down from the whole seconds already played, so elapsed + remaining is the total.
  const remaining = live ? '' : known ? `-${formatMediaTime(Math.max(0, duration - Math.floor(position)), duration)}` : unknown

  const playLabel = title === undefined ? copy('media.play', 'Play') : copy('media.playTitle', `Play ${title}`, { title })
  const pauseLabel = title === undefined ? copy('media.pause', 'Pause') : copy('media.pauseTitle', `Pause ${title}`, { title })
  const loadingLabel = copy('media.loading', 'Loading')

  // A spinner in place of the glyph, never `loading`: a stalled load needs the press that cancels it.
  const playButton = (
    <Button
      preset="ghost"
      size={full ? 'lg' : 'md'}
      className={cx(styles.play, full ? styles.playLg : styles.playMd)}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-label={loading ? loadingLabel : playing ? pauseLabel : playLabel}
      onClick={togglePlay}
    >
      {loading
        ? <Spinner size={full ? 22 : 18} />
        : <Icon name={playing ? 'pause' : 'play'} size={full ? 22 : 18} />}
    </Button>
  )

  const scrubber = (
    <MediaScrubber
      tone="default"
      className={full ? styles.scrubberFull : styles.scrubber}
      value={position}
      duration={live ? Number.POSITIVE_INFINITY : known ? duration : 0}
      disabled={disabled || live}
      step={SEEK_STEP}
      label={copy('media.seek', 'Seek')}
      onScrubStart={() => {
        const element = elementRef.current
        const resume = element !== null && !element.paused
        setScrub({ seconds: snapshot.time, resume })
        if (resume) element?.pause()
      }}
      onScrubChange={seconds => setScrub(current => (current === null ? null : { ...current, seconds }))}
      onScrubEnd={(seconds) => {
        // A keyboard step has no start, so nothing was paused.
        const resume = scrub?.resume ?? false
        setScrub(null)
        seekTo(seconds)
        if (resume) play()
      }}
    />
  )

  const mute = showMute
    ? (
        <IconButton
          icon={snapshot.muted ? 'volume-x' : 'volume-2'}
          size="sm"
          className={styles.round}
          disabled={disabled}
          aria-pressed={snapshot.muted}
          label={snapshot.muted ? copy('media.unmute', 'Unmute') : copy('media.mute', 'Mute')}
          onClick={toggleMute}
        />
      )
    : null

  // The numbers are hidden from assistive tech: the scrubber says the position in words.
  const time = (text: string, extra?: string) => (
    <Text as="span" semantic="caption" aria-hidden className={cx(styles.time, extra)}>{text}</Text>
  )
  const message = (extra?: string) => (
    <Text as="span" semantic="caption" tone="destructive" role="alert" className={extra}>{unavailableText}</Text>
  )

  return (
    <div
      role="group"
      aria-label={title ?? copy('media.audioPlayer', 'Audio player')}
      tabIndex={disabled ? undefined : 0}
      onKeyDown={event => keyboard.onKeyDown?.(event)}
      className={cx(styles.root, full ? styles.full : styles.compact, className)}
      style={style}
    >
      <audio
        ref={(node) => {
          elementRef.current = node
          assignRef(audioRef, node)
        }}
        src={uri}
        preload="metadata"
        loop={loop}
        onPlay={sync}
        onPause={sync}
        onPlaying={sync}
        onWaiting={sync}
        onCanPlay={sync}
        onTimeUpdate={sync}
        onDurationChange={sync}
        onLoadedMetadata={sync}
        onSeeked={sync}
        onVolumeChange={sync}
        onRateChange={sync}
        onEnded={() => {
          setWantsPlay(false)
          sync()
          if (!loop) onEnd?.()
        }}
        onError={sync}
      />

      {full
        ? (
            <>
              <div className={styles.header}>
                {artwork === undefined ? null : <Image source={artwork} alt="" radius="md" className={styles.artwork} />}
                <div className={styles.headerText}>
                  {title === undefined ? null : <Text weight="semibold" truncate>{title}</Text>}
                  {subtitle === undefined ? null : <Text semantic="caption" truncate>{subtitle}</Text>}
                </div>
                {playButton}
              </div>
              {scrubber}
              <div className={styles.timeRow}>
                {failed ? message(styles.timeSide) : time(elapsed, styles.timeSide)}
                {failed
                  ? null
                  : (
                      <div className={styles.timeControls}>
                        {showSpeed
                          ? (
                              <Button
                                preset="ghost"
                                size="sm"
                                className={styles.speed}
                                disabled={disabled}
                                aria-label={copy('media.playbackSpeed', `Playback speed ${speedText(snapshot.rate)}`, { rate: speedText(snapshot.rate) })}
                                onClick={cycleSpeed}
                              >
                                {speedText(snapshot.rate)}
                              </Button>
                            )
                          : null}
                        {mute}
                      </div>
                    )}
                {failed ? null : time(remaining, cx(styles.timeSide, styles.timeEnd))}
              </div>
            </>
          )
        : (
            <>
              {playButton}
              {scrubber}
              {failed ? message(styles.compactMessage) : time(compactTime, styles.compactTime)}
              {mute}
            </>
          )}
    </div>
  )
}
