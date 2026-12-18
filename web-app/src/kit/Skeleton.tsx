/**
 * A placeholder in the shape of what is loading. Lay skeletons out like the
 * content they stand for, so nothing moves when it arrives.
 */
import type { CSSProperties } from 'react'

import { cx } from './cx'
import styles from './Skeleton.module.css'

export interface SkeletonProps {
  /** A CSS length. @default "100%" */
  width?: number | string
  /** A CSS length. @default "1em" */
  height?: number | string
  /** @default "sm" */
  radius?: 'xs' | 'sm' | 'lg' | 'full'
  className?: string
  style?: CSSProperties
}

export function Skeleton({ width = '100%', height = '1em', radius = 'sm', className, style }: SkeletonProps) {
  return <div aria-hidden className={cx(styles.skeleton, styles[radius], className)} style={{ width, height, ...style }} />
}
