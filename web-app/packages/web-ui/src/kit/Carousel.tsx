/**
 * A row of slides that snaps, with previous and next buttons and the Expo
 * kit's dots. For a small, known set of slides: every child is drawn (no
 * virtualization), so the slides are in the server's HTML.
 *
 *   <Carousel label="Trips" itemWidth={0.8}>
 *     {trips.map(trip => <Card key={trip.id}>…</Card>)}
 *   </Carousel>
 *
 * The browser scrolls and snaps the row (CSS scroll snap); slides are sized
 * in CSS, so nothing is measured before the first frame. `itemWidth` is a
 * share of the carousel's width (`0.85` leaves the next slide peeking) or, when
 * over 1, a width in px.
 *
 * Inside a `Page` the row reaches the column's edges and its slides start on
 * the page's inset, so the first slide lines up with the text above it.
 * `contentPadding` sets a fixed inset instead, with no bleed.
 *
 * For assistive tech it is a carousel named by `label`, each slide a group
 * named "2 of 5", and the slide in view is announced as it changes. The
 * keyboard reaches the row (the arrow keys, Home and End move between slides)
 * and the two buttons; the dots are for the pointer.
 */
import { Children, isValidElement, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'

import styles from './Carousel.module.css'
import { cx } from './cx'
import { IconButton } from './IconButton'

export interface CarouselProps {
  /** Slides: each child is one, at `itemWidth`. */
  children?: ReactNode
  /** The carousel's accessible name: what the slides are. */
  label: string
  /** A share of the carousel's width (`<= 1`) or px (`> 1`). @default 0.85 */
  itemWidth?: number
  /** Space between slides, in px. @default 16 */
  gap?: number
  /** A fixed inset before the first slide and after the last, in px, instead of the page's inset. */
  contentPadding?: number
  /** The dots under the row. Hidden for one slide. @default true */
  showDots?: boolean
  /** The previous and next buttons. Hidden for one slide. @default true */
  showControls?: boolean
  /** The slide shown first. @default 0 */
  initialIndex?: number
  /** Called with the new index when the slide in view changes. */
  onIndexChange?: (index: number) => void
  /** Snap to slide boundaries. @default true */
  snap?: boolean
  /** The previous button's name. @default "Previous slide" */
  previousLabel?: string
  /** The next button's name. @default "Next slide" */
  nextLabel?: string
  /** A slide's name and the announcement. @default `${n} of ${total}` */
  slideLabel?: (n: number, total: number) => string
  className?: string
}

const defaultSlideLabel = (n: number, total: number) => `${n} of ${total}`

/** Scroll offsets within this many px count as the same place (subpixel layout, rounding). */
const SLOP = 2

function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0
  return Math.min(count - 1, Math.max(0, Math.trunc(index)))
}

export function Carousel({
  children,
  label,
  itemWidth = 0.85,
  gap,
  contentPadding,
  showDots = true,
  showControls = true,
  initialIndex = 0,
  onIndexChange,
  snap = true,
  previousLabel = 'Previous slide',
  nextLabel = 'Next slide',
  slideLabel = defaultSlideLabel,
  className,
}: CarouselProps) {
  const items = Children.toArray(children)
  const count = items.length
  const [active, setActive] = useState(() => clampIndex(initialIndex, count))
  const activeRef = useRef(active)
  const scrollerRef = useRef<HTMLDivElement>(null)
  // The slide a button, a key or a dot asked for, while the browser scrolls to it: the pages passed on the way are not reported.
  const pendingRef = useRef<{ index: number; timer: ReturnType<typeof setTimeout> } | null>(null)
  const frameRef = useRef(0)

  const commit = useCallback(
    (next: number) => {
      if (next === activeRef.current) return
      activeRef.current = next
      setActive(next)
      onIndexChange?.(next)
    },
    [onIndexChange],
  )

  /** The scroll offset that puts slide `index` at the start of the row. */
  const offsetOf = useCallback((index: number): number | null => {
    const slides = scrollerRef.current?.children
    const first = slides?.[0] as HTMLElement | undefined
    const slide = slides?.[index] as HTMLElement | undefined
    if (first === undefined || slide === undefined) return null
    return slide.offsetLeft - first.offsetLeft
  }, [])

  /** How far the row scrolls. With several slides in view, the last few start past it and all show the row's end. */
  const maxScroll = useCallback((): number => {
    const scroller = scrollerRef.current
    return scroller === null ? 0 : scroller.scrollWidth - scroller.clientWidth
  }, [])

  /** Where slide `index` puts the row: at its start, or at the row's end for a slide that cannot reach the start. */
  const positionOf = useCallback(
    (index: number): number | null => {
      const offset = offsetOf(index)
      return offset === null ? null : Math.min(offset, maxScroll())
    },
    [maxScroll, offsetOf],
  )

  /** The slide in view: the one whose start is nearest the scroll offset, or the last at the end of the row. */
  const indexInView = useCallback((): number => {
    const scroller = scrollerRef.current
    if (scroller === null || count === 0) return 0
    const max = maxScroll()
    if (max > SLOP && scroller.scrollLeft >= max - SLOP) return count - 1
    let nearest = 0
    let distance = Number.POSITIVE_INFINITY
    for (let index = 0; index < count; index += 1) {
      const offset = offsetOf(index)
      if (offset === null) break
      const next = Math.abs(offset - scroller.scrollLeft)
      if (next < distance) {
        distance = next
        nearest = index
      }
    }
    return nearest
  }, [count, maxScroll, offsetOf])

  const goTo = useCallback(
    (index: number) => {
      const scroller = scrollerRef.current
      let target = clampIndex(index, count)
      const offset = offsetOf(target)
      if (offset === null || scroller === null) return
      // A slide that starts past the row's end shows the end, where the slide in view is the last.
      const max = maxScroll()
      const atRowEnd = max > SLOP && offset >= max - SLOP
      if (atRowEnd) target = count - 1
      const left = atRowEnd ? max : offset
      if (pendingRef.current !== null) clearTimeout(pendingRef.current.timer)
      pendingRef.current = null
      commit(target)
      // Already there: no scroll follows, so there is nothing to wait for.
      if (Math.abs(left - scroller.scrollLeft) <= SLOP) return
      pendingRef.current = { index: target, timer: setTimeout(() => (pendingRef.current = null), 1000) }
      // No `behavior`: the row's CSS says smooth, and the reduced-motion rule makes it instant.
      scroller.scrollTo({ left })
    },
    [commit, count, maxScroll, offsetOf],
  )

  /** The slide before `index` that moves the row: from the end, the last one that starts before it. */
  const previousOf = useCallback(
    (index: number): number => {
      const here = positionOf(index)
      let previous = index - 1
      while (here !== null && previous > 0) {
        const position = positionOf(previous)
        if (position === null || position < here - SLOP) break
        previous -= 1
      }
      return Math.max(0, previous)
    },
    [positionOf],
  )

  const handleScroll = useCallback(() => {
    cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(() => {
      const index = indexInView()
      const pending = pendingRef.current
      if (pending !== null) {
        if (index !== pending.index) return
        clearTimeout(pending.timer)
        pendingRef.current = null
      }
      commit(index)
    })
  }, [commit, indexInView])

  // The first slide shown, once the row is laid out. The server drew the row at its start.
  const initialTarget = clampIndex(initialIndex, count)
  const scrolledToInitial = useRef(false)
  useEffect(() => {
    if (scrolledToInitial.current) return
    scrolledToInitial.current = true
    const offset = offsetOf(initialTarget)
    if (initialTarget > 0 && offset !== null) scrollerRef.current?.scrollTo({ left: offset, behavior: 'instant' })
  }, [initialTarget, offsetOf])

  // Fewer children than the index in view: back to the last one.
  useEffect(() => {
    if (count > 0 && activeRef.current >= count) goTo(count - 1)
  }, [count, goTo])

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current)
      if (pendingRef.current !== null) clearTimeout(pendingRef.current.timer)
    },
    [],
  )

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    const next = { ArrowRight: active + 1, ArrowLeft: previousOf(active), Home: 0, End: count - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    goTo(next)
  }

  const multiple = count > 1
  const atStart = active === 0
  const atEnd = active === count - 1
  const vars = {
    '--carousel-item': itemWidth > 1 ? `${Math.round(itemWidth)}px` : `${Math.max(0, itemWidth) * 100}cqw`,
    ...(gap !== undefined ? { '--carousel-gap': `${gap}px` } : {}),
    ...(contentPadding !== undefined ? { '--carousel-padding': `${contentPadding}px` } : {}),
  } as CSSProperties

  return (
    <section
      className={cx(styles.carousel, contentPadding === undefined && styles.bleed, className)}
      style={vars}
      aria-roledescription="carousel"
      aria-label={label}
    >
      <div className={styles.viewport}>
        <div
          ref={scrollerRef}
          className={cx(styles.scroller, snap && styles.snap)}
          tabIndex={multiple ? 0 : undefined}
          onScroll={handleScroll}
          onKeyDown={multiple ? handleKeyDown : undefined}
        >
          {items.map((child, index) => (
            <div
              key={isValidElement(child) && child.key !== null ? child.key : index}
              className={styles.slide}
              role="group"
              aria-roledescription="slide"
              aria-label={slideLabel(index + 1, count)}
              data-active={index === active || undefined}
            >
              {child}
            </div>
          ))}
        </div>
      </div>

      {multiple && (
        <div className="visually-hidden" aria-live="polite" aria-atomic>
          {slideLabel(active + 1, count)}
        </div>
      )}

      {multiple && (showControls || showDots) && (
        <div className={styles.controls}>
          {showControls && (
            <IconButton
              icon="chevron-left"
              label={previousLabel}
              preset="outline"
              aria-disabled={atStart || undefined}
              onClick={() => !atStart && goTo(previousOf(active))}
            />
          )}
          {showDots
            ? (
                // For the pointer: the keyboard has the row and the buttons, and assistive tech the slides' names.
                <div className={styles.dots} aria-hidden>
                  {items.map((_, index) => (
                    <button
                      key={index}
                      type="button"
                      tabIndex={-1}
                      className={styles.dot}
                      data-active={index === active || undefined}
                      onClick={() => goTo(index)}
                    >
                      <span className={styles.dotMark} />
                    </button>
                  ))}
                </div>
              )
            : <span className={styles.spacer} />}
          {showControls && (
            <IconButton
              icon="chevron-right"
              label={nextLabel}
              preset="outline"
              aria-disabled={atEnd || undefined}
              onClick={() => !atEnd && goTo(active + 1)}
            />
          )}
        </div>
      )}
    </section>
  )
}
