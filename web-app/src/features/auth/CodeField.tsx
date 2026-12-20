/**
 * An emailed code as the kit's `InputOTP`, one cell per digit, held by
 * react-hook-form: its label, its error under the cells, and focus when it is
 * the first invalid field on submit.
 *
 * `InputOTP` forwards `ref` and handles `autoFocus`, `slotLabel`, and
 * `autocomplete="one-time-code"` directly.
 */
import { useCallback, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { focusInputOTP, InputOTP, Label } from '@mrmeg/web-ui'

import styles from './CodeField.module.css'

/** Focus the cell that takes the next digit: the first empty one, else the last. */
export const focusCode = focusInputOTP

/** What `useController(…).field` gives, as far as this field reads it. */
export interface CodeFieldBinding {
  value: unknown
  onChange: (value: string) => void
  ref: (instance: { focus: () => void }) => void
}

export interface CodeFieldProps {
  field: CodeFieldBinding
  error?: string
  length: number
  label: ReactNode
  required?: boolean
  disabled?: boolean
  /** Focus the cell that takes the next digit on mount: set when the code is what the visitor does next. */
  autoFocus?: boolean
  /** Called when the last cell fills (typed, pasted or autofilled), once per fill. */
  onFilled?: () => void
  /** Runs before the cells see a key; `preventDefault()` and `stopPropagation()` keep Enter from submitting. */
  onKeyDownCapture?: (event: KeyboardEvent<HTMLDivElement>) => void
  'data-testid'?: string
}

export function CodeField({
  field,
  error,
  length,
  label,
  required = false,
  disabled = false,
  autoFocus = false,
  onFilled,
  onKeyDownCapture,
  ...rest
}: CodeFieldProps) {
  const { t } = useTranslation()
  const labelId = useId()
  const otpRef = useRef<HTMLDivElement | null>(null)
  const value = typeof field.value === 'string' ? field.value : ''
  const filled = useRef(value.length >= length)

  const { ref: registerRef } = field
  const setOtpRef = useCallback(
    (node: HTMLDivElement | null) => {
      otpRef.current = node
      if (node !== null) registerRef({ focus: () => focusInputOTP(node) })
    },
    [registerRef],
  )

  const onValueChange = (next: string) => {
    field.onChange(next)
    const complete = next.length >= length
    if (complete && !filled.current && onFilled !== undefined) {
      // After the cells have moved focus themselves: a paste focuses the last cell once the value is set.
      requestAnimationFrame(onFilled)
    }
    filled.current = complete
  }

  return (
    <div className={styles.field} onKeyDownCapture={onKeyDownCapture} data-testid={rest['data-testid']}>
      <Label id={labelId} required={required} disabled={disabled} onClick={() => focusInputOTP(otpRef.current)}>
        {label}
      </Label>
      <InputOTP
        ref={setOtpRef}
        className={styles.cells}
        length={length}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-labelledby={labelId}
        slotLabel={(position, total) => t('web.auth.codeDigit', { n: position, total })}
        errorText={error}
      />
    </div>
  )
}
