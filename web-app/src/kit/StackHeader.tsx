/**
 * Sticky stack header (`< Title`) for screens that render their own header
 * bar (e.g. mobile headers or routes outside the shell's automatic stack header).
 */
import { useRouter } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { cx } from './cx'
import { Icon } from './Icon'
import styles from './StackHeader.module.css'
import { Text } from './Text'

export interface StackHeaderProps {
  title: ReactNode
  /** Fallback route when there is no in-app history entry to pop back to. @default "/" */
  backTo?: string
  /** Accessible label for the back button. @default "Back" */
  backLabel?: string
  /** Optional trailing actions on the right side of the header. */
  actions?: ReactNode
  className?: string
}

export function StackHeader({
  title,
  backTo = '/',
  backLabel = 'Back',
  actions,
  className,
}: StackHeaderProps) {
  const router = useRouter()

  function handleBack() {
    if (typeof window !== 'undefined' && window.history.length > 1 && router.history.canGoBack()) {
      router.history.back()
      return
    }
    void router.navigate({ to: backTo })
  }

  return (
    <header className={cx(styles.header, className)} data-stack-header="sticky">
      <button
        type="button"
        className={styles.back}
        aria-label={backLabel}
        onClick={handleBack}
      >
        <Icon name="chevron-left" size={24} />
      </button>
      <Text as="h1" size="lg" weight="semibold" truncate className={styles.title}>
        {title}
      </Text>
      {actions !== undefined && <div className={styles.actions}>{actions}</div>}
    </header>
  )
}
