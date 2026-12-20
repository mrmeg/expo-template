/**
 * Sunken canvas for live component instances and variant groups
 * (`client/showcase/Stage.tsx`).
 */
import type { CSSProperties, ReactNode } from 'react'

import { cx } from '@mrmeg/web-ui'

import styles from './Stage.module.css'

export interface StageProps {
  children: ReactNode
  layout?: 'center' | 'fill' | 'start' | 'bleed'
  minHeight?: number
  className?: string
  style?: CSSProperties
  testID?: string
}

export function Stage({
  children,
  layout = 'center',
  minHeight = 176,
  className,
  style,
  testID,
}: StageProps) {
  return (
    <div
      className={cx(
        styles.stage,
        layout === 'bleed' ? styles.bleed : styles.padded,
        className,
      )}
      style={{ minHeight, ...style }}
      data-testid={testID}
    >
      {layout === 'fill' ? (
        <div className={styles.fill}>{children}</div>
      ) : layout === 'start' ? (
        <div className={styles.start}>{children}</div>
      ) : (
        children
      )}
    </div>
  )
}
