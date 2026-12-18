/**
 * One entrance, in CSS: a fade, a fade with an 8px slide, or a scale from 95%.
 *
 * A page is static by default. Use this for the one moment that earns an
 * entrance, such as a result arriving or a first-run reveal, never on every
 * section and never per row: a staggered list delays content and reads as
 * decoration. `delay` orders the pieces of that one reveal.
 *
 * What the server drew, and what is in the tree while the page hydrates,
 * starts and stays at its final state, so server markup never ships hidden.
 * A view mounted after that (a result arriving) animates in. Nothing animates
 * under reduced motion.
 *
 *   {result !== undefined && <AnimatedView type="fadeSlideUp"><ResultCard result={result} /></AnimatedView>}
 */
import { useHydrated } from '@tanstack/react-router'
import { useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'

import styles from './AnimatedView.module.css'
import { cx } from './cx'

export type AnimationType = 'fade' | 'fadeSlideUp' | 'fadeSlideDown' | 'scale'

export interface AnimatedViewProps extends HTMLAttributes<HTMLDivElement> {
  /** @default "fade" */
  type?: AnimationType
  /** In ms. @default 200 (the `normal` duration) */
  enterDuration?: number
  /** In ms, before the entrance starts. @default 0 */
  delay?: number
  children?: ReactNode
}

export function AnimatedView({ type = 'fade', enterDuration, delay, className, style, children, ...rest }: AnimatedViewProps) {
  // Read once, at mount: false on the server and through hydration, so what they drew never animates.
  const hydrated = useHydrated()
  const [mountedLive] = useState(hydrated)

  const timing: Record<string, string> = {}
  if (enterDuration !== undefined) timing['--enter-duration'] = `${enterDuration}ms`
  if (delay !== undefined && delay > 0) timing['--enter-delay'] = `${delay}ms`

  return (
    <div
      className={cx(mountedLive && styles.enter, mountedLive && styles[type], className)}
      style={mountedLive ? ({ ...timing, ...style } as CSSProperties) : style}
      {...rest}
    >
      {children}
    </div>
  )
}
