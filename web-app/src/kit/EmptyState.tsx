/**
 * What a list or a page shows when it has nothing: what is missing, and the
 * way forward. Also the shape of an error with a way out (`tone="error"`).
 */
import type { ReactNode } from 'react'

import { cx } from './cx'
import styles from './EmptyState.module.css'
import { Icon, type IconName } from './Icon'
import { Text } from './Text'

export interface EmptyStateProps {
  /** Only when it adds meaning: what kind of thing is missing. */
  icon?: IconName
  title: ReactNode
  description?: ReactNode
  /** The way forward: a button or a link. */
  action?: ReactNode
  /** @default "default" */
  tone?: 'default' | 'error'
  className?: string
}

export function EmptyState({ icon, title, description, action, tone = 'default', className }: EmptyStateProps) {
  return (
    <div className={cx(styles.empty, className)} role={tone === 'error' ? 'alert' : undefined}>
      {icon !== undefined && <Icon name={icon} size={24} className={tone === 'error' ? styles.errorIcon : styles.icon} />}
      <div className={styles.text}>
        <Text as="h2" semantic="subheading" align="center">
          {title}
        </Text>
        {description !== undefined && (
          <Text tone="dim" align="center">
            {description}
          </Text>
        )}
      </div>
      {action !== undefined && <div className={styles.action}>{action}</div>}
    </div>
  )
}
