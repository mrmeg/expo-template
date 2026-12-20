/** A field's label. `required` adds the mark; the field itself carries `required` for assistive tech. */
import type { LabelHTMLAttributes } from 'react'

import { cx } from './cx'
import styles from './Label.module.css'

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean
  disabled?: boolean
}

export function Label({ required = false, disabled = false, className, children, ...rest }: LabelProps) {
  return (
    <label className={cx(styles.label, disabled && styles.disabled, className)} {...rest}>
      {children}
      {required && (
        <span aria-hidden className={styles.required}>
          *
        </span>
      )}
    </label>
  )
}
