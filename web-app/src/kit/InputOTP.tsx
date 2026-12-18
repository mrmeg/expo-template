/**
 * A verification code, one cell per character, on Radix's one-time password
 * field (exported as `unstable_OneTimePasswordField`; its API may still
 * change). What the primitive brings:
 *
 *  - a paste anywhere in the field, or a code the browser or password manager
 *    autofills, fills every cell at once;
 *  - the first cell carries `autocomplete="one-time-code"`, so iOS and Android
 *    offer the code from Messages or Mail;
 *  - typing moves to the next cell, Backspace clears and moves back, the arrow
 *    keys move between filled cells, and Enter submits the surrounding form;
 *  - `name` submits the whole code from one hidden input.
 *
 *   <InputOTP value={code} onValueChange={setCode} onComplete={verify} errorText={error} />
 *
 * `inputMode="numeric"` (the default) takes digits only and opens the number
 * pad; `"text"` takes letters and digits.
 */
import { unstable_OneTimePasswordField as Primitive } from 'radix-ui'
import { useId, type ReactNode } from 'react'

import { cx } from './cx'
import styles from './InputOTP.module.css'

export interface InputOTPProps {
  /** How many cells. @default 6 */
  length?: number
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  /** Called once every cell is filled, with the whole code. */
  onComplete?: (value: string) => void
  /** Marks the cells invalid. */
  error?: boolean
  /** Shown under the cells, and marks them invalid. */
  errorText?: ReactNode
  disabled?: boolean
  autoFocus?: boolean
  /** Draws each character as a dot. */
  secure?: boolean
  /** @default "numeric" */
  inputMode?: 'numeric' | 'text'
  /** Submits the code with a form under this name. */
  name?: string
  /** Submits the surrounding form once every cell is filled. */
  autoSubmit?: boolean
  /** Names the field. @default "Verification code" */
  'aria-label'?: string
  'aria-labelledby'?: string
  id?: string
  className?: string
}

export function InputOTP({
  length = 6,
  value,
  defaultValue,
  onValueChange,
  onComplete,
  error = false,
  errorText,
  disabled = false,
  autoFocus = false,
  secure = false,
  inputMode = 'numeric',
  name,
  autoSubmit,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  id,
  className,
}: InputOTPProps) {
  const generated = useId()
  const errorId = `${id ?? generated}-error`
  const hasErrorText = errorText !== undefined && errorText !== null && errorText !== false && errorText !== ''
  const invalid = error || hasErrorText

  return (
    <div className={cx(styles.wrapper, className)}>
      <Primitive.Root
        id={id}
        className={styles.cells}
        value={value}
        defaultValue={defaultValue}
        onValueChange={(next) => {
          onValueChange?.(next)
          if (next.length === length) onComplete?.(next)
        }}
        disabled={disabled}
        autoFocus={autoFocus}
        autoSubmit={autoSubmit}
        name={name}
        type={secure ? 'password' : 'text'}
        validationType={inputMode === 'numeric' ? 'numeric' : 'alphanumeric'}
        aria-label={ariaLabelledBy === undefined ? (ariaLabel ?? 'Verification code') : ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={hasErrorText ? errorId : undefined}
        aria-invalid={invalid || undefined}
      >
        {Array.from({ length }, (_, index) => (
          <Primitive.Input
            key={index}
            // The index on the first render keeps the server's markup whole:
            // the first cell's autocomplete, and every cell's place.
            index={index}
            className={cx(styles.cell, invalid && styles.invalid)}
            aria-label={`Digit ${index + 1} of ${length}`}
            aria-invalid={invalid || undefined}
          />
        ))}
        <Primitive.HiddenInput />
      </Primitive.Root>
      {hasErrorText && (
        <p id={errorId} className={styles.error} role="alert">
          {errorText}
        </p>
      )}
    </div>
  )
}
