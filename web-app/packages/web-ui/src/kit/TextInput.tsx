/**
 * A text field with its label, helper text and error. The label, the helper
 * and the error are wired to the input (`htmlFor`, `aria-describedby`,
 * `aria-invalid`), so callers pass strings and nothing else.
 *
 * The font is at least 16px on a touch screen, so iOS Safari does not zoom the
 * page when the field takes focus.
 */
import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'

import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { Label } from './Label'
import styles from './TextInput.module.css'

export type TextInputSize = 'sm' | 'md' | 'lg'
export type TextInputVariant = 'outline' | 'filled' | 'underlined'

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: ReactNode
  /** Shown under the field. An error replaces it. */
  helperText?: ReactNode
  /** Shown under the field, and marks it invalid. */
  errorText?: ReactNode
  /** @default "outline" */
  variant?: TextInputVariant
  /** @default "md" */
  size?: TextInputSize
  leftIcon?: IconName
  /** A password field with a show and hide button. */
  secure?: boolean
  /** The names of the show and hide buttons. */
  showLabel?: string
  hideLabel?: string
  /** Trailing content inside the field: a unit, a button. */
  trailing?: ReactNode
  ref?: Ref<HTMLInputElement>
  /** On the wrapper, for layout. `className` stays on the wrapper too. */
  wrapperClassName?: string
}

export function TextInput({
  label,
  helperText,
  errorText,
  variant = 'outline',
  size = 'md',
  leftIcon,
  secure = false,
  showLabel = 'Show password',
  hideLabel = 'Hide password',
  trailing,
  id,
  className,
  wrapperClassName,
  disabled,
  required,
  type,
  'aria-describedby': describedByMore,
  ...rest
}: TextInputProps) {
  const generated = useId()
  const inputId = id ?? generated
  const helperId = `${inputId}-helper`
  const errorId = `${inputId}-error`
  const [revealed, setRevealed] = useState(false)
  const hasError = errorText !== undefined && errorText !== null && errorText !== false && errorText !== ''
  const ownDescription = hasError ? errorId : helperText !== undefined ? helperId : undefined
  // A caller's own description (a strength meter, a counter) is read with the field's, not instead of it.
  const describedBy = [ownDescription, describedByMore].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx(styles.wrapper, wrapperClassName, className)}>
      {label !== undefined && (
        <Label htmlFor={inputId} required={required} disabled={disabled}>
          {label}
        </Label>
      )}
      <div className={cx(styles.field, styles[variant], styles[size], hasError && styles.invalid, disabled && styles.disabled)}>
        {leftIcon !== undefined && <Icon name={leftIcon} size={16} className={styles.leftIcon} />}
        <input
          id={inputId}
          className={styles.input}
          type={secure ? (revealed ? 'text' : 'password') : type}
          disabled={disabled}
          required={required}
          aria-invalid={hasError || undefined}
          aria-describedby={describedBy}
          {...rest}
        />
        {secure && (
          <button
            type="button"
            className={styles.reveal}
            aria-label={revealed ? hideLabel : showLabel}
            aria-pressed={revealed}
            onClick={() => setRevealed(value => !value)}
          >
            <Icon name={revealed ? 'eye-off' : 'eye'} size={16} />
          </button>
        )}
        {trailing}
      </div>
      {hasError ? (
        // Read as the field's description when focus reaches it. Not an alert: a failed submit
        // would fire one per field at once, and the form moves focus to the first of them.
        <p id={errorId} className={styles.error}>
          {errorText}
        </p>
      ) : (
        helperText !== undefined && (
          <p id={helperId} className={styles.helper}>
            {helperText}
          </p>
        )
      )}
    </div>
  )
}
