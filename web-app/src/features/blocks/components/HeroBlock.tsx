import type { CSSProperties } from 'react'

import { Button, cx, SectionHeader } from '@mrmeg/web-ui'

import styles from './HeroBlock.module.css'

export interface HeroBlockAction {
  label: string
  onClick?: () => void
}

export interface HeroBlockProps {
  title?: string
  description?: string
  primaryAction?: HeroBlockAction | null
  secondaryAction?: HeroBlockAction | null
  className?: string
  style?: CSSProperties
}

export function HeroBlock({
  title = 'A starting point for your app',
  description = 'A headline, supporting copy and one action. Replace this text with your own.',
  primaryAction = { label: 'Get started' },
  secondaryAction = null,
  className,
  style,
}: HeroBlockProps) {
  return (
    <div className={cx(styles.container, className)} style={style}>
      <SectionHeader
        align="center"
        as="h3"
        title={title}
        description={description}
        className={styles.header}
      />

      {(primaryAction || secondaryAction) && (
        <div className={styles.actions}>
          {primaryAction && (
            <Button size="lg" onClick={primaryAction.onClick}>
              {primaryAction.label}
            </Button>
          )}
          {secondaryAction && (
            <Button preset="outline" size="lg" onClick={secondaryAction.onClick}>
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
