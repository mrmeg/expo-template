/** A hairline between sections or rows. Decorative by default: structure comes from headings and lists. */
import { cx } from './cx'
import styles from './Separator.module.css'

export interface SeparatorProps {
  /** @default "horizontal" */
  orientation?: 'horizontal' | 'vertical'
  /** Exposes it to assistive tech as a separator. @default false */
  semantic?: boolean
  className?: string
}

export function Separator({ orientation = 'horizontal', semantic = false, className }: SeparatorProps) {
  return (
    <div
      className={cx(styles.separator, styles[orientation], className)}
      {...(semantic ? { 'role': 'separator', 'aria-orientation': orientation } : { 'aria-hidden': true })}
    />
  )
}
