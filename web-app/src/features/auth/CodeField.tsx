/**
 * An emailed code as the kit's `InputOTP`, one cell per digit, held by
 * react-hook-form: its label, its error under the cells, and focus when it is
 * the first invalid field on submit.
 *
 * `InputOTP` takes no `ref`, so RHF gets a stand-in whose `focus()` moves to
 * the cell that takes the next digit. The form calls `useController` itself,
 * before any `register`: RHF focuses the first invalid field in the order the
 * fields registered, and `register` runs in the form's own render, before
 * this child's.
 *
 * What the cells bring (`~/kit/InputOTP`): `autocomplete="one-time-code"` and
 * the number pad on the cell that takes the next digit, a paste or an
 * autofilled code fills every cell, Enter submits the form.
 */
import { useCallback, useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'

import { InputOTP, Label } from '~/kit'

import styles from './CodeField.module.css'

/** Focus the cell that takes the next digit: the first empty one, else the last. */
export function focusCode(root: HTMLElement | null): void {
  if (root === null) return
  const cells = Array.from(root.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])'))
  const target = cells.find(cell => cell.value === '') ?? cells.at(-1)
  target?.focus()
}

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
  const labelId = useId()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const value = typeof field.value === 'string' ? field.value : ''
  const filled = useRef(value.length >= length)

  const { ref: registerRef } = field
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      rootRef.current = node
      if (node !== null) registerRef({ focus: () => focusCode(node) })
    },
    [registerRef],
  )

  useEffect(() => {
    if (autoFocus) focusCode(rootRef.current)
  }, [autoFocus])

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
    <div ref={ref} className={styles.field} onKeyDownCapture={onKeyDownCapture} data-testid={rest['data-testid']}>
      <Label id={labelId} required={required} disabled={disabled} onClick={() => focusCode(rootRef.current)}>
        {label}
      </Label>
      <InputOTP
        className={styles.cells}
        length={length}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        aria-labelledby={labelId}
        errorText={error}
      />
    </div>
  )
}
