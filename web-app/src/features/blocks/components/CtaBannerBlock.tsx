import type { CSSProperties } from 'react'

import { Button, cx, Text } from '@mrmeg/web-ui'

import styles from './CtaBannerBlock.module.css'

export interface CtaBannerBlockProps {
  title?: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  className?: string
  style?: CSSProperties
}

export function CtaBannerBlock({
  title = 'Ready when you are',
  description = 'Start from a template or compose your own from blocks.',
  actionLabel = 'Create a screen',
  onAction,
  className,
  style,
}: CtaBannerBlockProps) {
  return (
    <div className={cx(styles.container, className)} style={style}>
      <div className={styles.body}>
        <div className={styles.copy}>
          <Text as="h3" size="lg" weight="bold">
            {title}
          </Text>
          {description && (
            <Text size="sm" tone="dim">
              {description}
            </Text>
          )}
        </div>
        {actionLabel && <Button onClick={onAction}>{actionLabel}</Button>}
      </div>
    </div>
  )
}
