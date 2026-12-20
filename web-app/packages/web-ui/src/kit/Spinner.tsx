/**
 * The loading ring, matching React Native Web's `ActivityIndicator`: a faint
 * circular track with a quarter-arc indicator turning in `currentColor`.
 */
import { cx } from './cx'
import styles from './Spinner.module.css'

export interface SpinnerProps {
  /** @default 16 */
  size?: number
  /** Announced to assistive tech. Omit it when text beside the spinner already says what is loading. */
  label?: string
  className?: string
}

export function Spinner({ size = 16, label, className }: SpinnerProps) {
  return (
    <span
      className={cx(styles.root, className)}
      style={{ width: size, height: size }}
      {...(label === undefined
        ? { 'aria-hidden': true }
        : { 'role': 'progressbar', 'aria-label': label })}
    >
      <svg className={styles.spinner} viewBox="0 0 32 32" width="100%" height="100%" aria-hidden="true">
        <circle className={styles.track} cx="16" cy="16" r="14" fill="none" strokeWidth="4" />
        <circle className={styles.arc} cx="16" cy="16" r="14" fill="none" strokeWidth="4" />
      </svg>
    </span>
  )
}
