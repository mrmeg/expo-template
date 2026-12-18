/** The loading mark: the kit's `loader` glyph, turning. A loop is right here: it is live state. */
import { cx } from './cx'
import { Icon } from './Icon'
import styles from './Spinner.module.css'

export interface SpinnerProps {
  /** @default 16 */
  size?: number
  /** Announced to assistive tech. Omit it when text beside the spinner already says what is loading. */
  label?: string
  className?: string
}

export function Spinner({ size = 16, label, className }: SpinnerProps) {
  return <Icon name="loader" size={size} label={label} className={cx(styles.spinner, className)} />
}
