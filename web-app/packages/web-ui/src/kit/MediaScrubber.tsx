/**
 * A seek bar: the Expo kit's `MediaScrubber`, on Radix's slider (the DOM
 * counterpart of its gesture handling). Used by `Video`'s custom controls and
 * `AudioPlayer`; not `Slider`, which reports no drag start or end, and a seek
 * bar needs both to pause and resume playback.
 *
 *   <MediaScrubber value={time} duration={duration} buffered={buffered}
 *     onScrubStart={pause} onScrubEnd={seconds => { seek(seconds); resume() }} />
 *
 * While a drag is in flight the thumb follows the pointer, not `value`. An
 * arrow key moves `step` seconds and reports it as an `onScrubEnd` with no
 * start, so a player seeks without pausing. The position is read out in
 * words ("1 minute 2 seconds of 3 minutes"), as `1:02` is not.
 */
import { Slider } from 'radix-ui'
import { useRef, useState, type KeyboardEvent } from 'react'

import { mediaTimeA11y } from '@/packages/ui/src/lib/mediaTime'

import { cx } from './cx'
import chrome from './mediaChrome.module.css'
import styles from './MediaScrubber.module.css'

export type MediaScrubberTone = 'overlay' | 'default'

export interface MediaScrubberProps {
  /** Current position in seconds. */
  value: number
  /** Total length in seconds. `0`, `NaN` or `Infinity` (live) draws the track disabled. */
  duration: number
  /** How far the media is buffered, in seconds. Drawn under the progress fill. */
  buffered?: number
  /** A drag began. Hold position updates from the player until `onScrubEnd`. */
  onScrubStart?: () => void
  /** The thumb moved to `seconds` during a drag. */
  onScrubChange?: (seconds: number) => void
  /** The scrub finished at `seconds`: seek there. Also the result of a key press, which has no start. */
  onScrubEnd?: (seconds: number) => void
  /** Seconds an arrow key moves. @default 5 */
  step?: number
  /** `overlay` draws white over video; `default` follows the theme, for a themed surface. @default "default" */
  tone?: MediaScrubberTone
  disabled?: boolean
  /** @default "Seek" */
  label?: string
  className?: string
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const usable = (duration: number) => Number.isFinite(duration) && duration > 0
const percent = (seconds: number, duration: number) => `${clamp(usable(duration) ? seconds / duration : 0, 0, 1) * 100}%`

export function MediaScrubber({
  value,
  duration,
  buffered = 0,
  onScrubStart,
  onScrubChange,
  onScrubEnd,
  step = 5,
  tone = 'default',
  disabled = false,
  label = 'Seek',
  className,
}: MediaScrubberProps) {
  const known = usable(duration)
  const off = disabled || !known
  const max = known ? duration : 1
  // Where the thumb is while a drag runs; `null` follows `value`. The ref decides, because a press's
  // start, moves and end can all run before a render between them.
  const [dragged, setDragged] = useState<number | null>(null)
  const scrub = useRef<number | null>(null)
  const shown = clamp(dragged ?? (Number.isFinite(value) ? value : 0), 0, max)

  const start = () => {
    if (off || scrub.current !== null) return
    scrub.current = shown
    setDragged(shown)
    onScrubStart?.()
  }

  const move = (next: number) => {
    if (scrub.current === null) start()
    scrub.current = next
    setDragged(next)
    onScrubChange?.(next)
  }

  // On release, whether or not the thumb moved: Radix commits only a change, and a press that started a scrub must end it.
  const end = () => {
    const at = scrub.current
    if (at === null) return
    scrub.current = null
    setDragged(null)
    onScrubEnd?.(at)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (off) return
    let next: number | undefined
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = shown + step
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = shown - step
    else if (event.key === 'PageUp') next = shown + step * 2
    else if (event.key === 'PageDown') next = shown - step * 2
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = duration
    if (next === undefined) return
    // Claims the key, so Radix does not move the thumb by its own step and the player's own keys do not seek again.
    event.preventDefault()
    onScrubEnd?.(clamp(next, 0, duration))
  }

  return (
    <Slider.Root
      className={cx(chrome.chrome, styles.root, styles[tone], off && styles.disabled, className)}
      min={0}
      max={max}
      // Fine enough that a drag lands where the pointer is.
      step={known ? Math.min(0.1, duration / 1000) : 1}
      value={[shown]}
      disabled={off}
      onPointerDown={start}
      onValueChange={([next]) => {
        if (next !== undefined) move(next)
      }}
      onPointerUp={end}
      // A drag the browser took away (a cancelled touch) ends where it was.
      onLostPointerCapture={end}
      onKeyDown={handleKeyDown}
    >
      <Slider.Track className={styles.track}>
        <span className={styles.buffered} style={{ width: percent(buffered, duration) }} />
        <Slider.Range className={styles.progress} />
      </Slider.Track>
      <Slider.Thumb
        className={styles.thumb}
        aria-label={label}
        aria-valuetext={mediaTimeA11y(shown, duration)}
      />
    </Slider.Root>
  )
}
