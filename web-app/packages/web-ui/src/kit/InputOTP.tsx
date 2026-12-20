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
import { useCallback, useEffect, useId, useRef, type HTMLAttributes, type ReactNode, type Ref } from 'react'

import { cx } from './cx'
import styles from './InputOTP.module.css'

export interface InputOTPProps extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue'> {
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
  /** Prevents user edits while keeping cells focusable and copyable. */
  readOnly?: boolean
  /** Focuses the next empty cell (or the last cell when filled) on mount. */
  autoFocus?: boolean
  /** Draws each character as a dot. */
  secure?: boolean
  /** @default "numeric" */
  inputMode?: 'numeric' | 'text'
  /** Submits the code with a form under this name. */
  name?: string
  /** Submits the surrounding form once every cell is filled. */
  autoSubmit?: boolean
  /** Accessible name for the code group when `aria-label` and `aria-labelledby` are omitted. @default "Verification code" */
  label?: string
  /** Accessible label for each cell (`position` is 1-based). @default (pos, total) => `Digit ${pos} of ${total}` */
  slotLabel?: (position: number, length: number) => string
  /** Ref forwarded to the wrapper element. */
  ref?: Ref<HTMLDivElement>
}

const defaultSlotLabel = (position: number, total: number) => `Digit ${position} of ${total}`

/** Focuses the first empty cell inside `root`, or the last cell if all are filled. */
export function focusInputOTP(root: HTMLElement | null): void {
  if (root === null) return
  const cells = Array.from(root.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])'))
  const target = cells.find(cell => cell.value === '') ?? cells.at(-1)
  target?.focus()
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
  readOnly = false,
  autoFocus = false,
  secure = false,
  inputMode = 'numeric',
  name,
  autoSubmit,
  label = 'Verification code',
  slotLabel = defaultSlotLabel,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  id,
  className,
  ref,
  ...rest
}: InputOTPProps) {
  const generated = useId()
  const errorId = `${id ?? generated}-error`
  const hasErrorText = errorText !== undefined && errorText !== null && errorText !== false && errorText !== ''
  const invalid = error || hasErrorText
  const wrapperRef = useRef<HTMLDivElement | null>(null)

  const setWrapperRef = useCallback(
    (node: HTMLDivElement | null) => {
      wrapperRef.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref !== undefined && ref !== null) ref.current = node
    },
    [ref],
  )

  // Radix's `OneTimePasswordField` accepts `autoFocus` on Root but does not
  // apply it to its input cells, so focus the next fillable cell on mount here.
  useEffect(() => {
    if (!autoFocus || disabled) return
    focusInputOTP(wrapperRef.current)
  }, [autoFocus, disabled])

  const groupAriaLabel = ariaLabelledBy === undefined ? (ariaLabel ?? label) : ariaLabel

  return (
    <div ref={setWrapperRef} className={cx(styles.wrapper, className)} {...rest}>
      <Primitive.Root
        id={id}
        className={styles.cells}
        value={value}
        defaultValue={defaultValue}
        onValueChange={(next) => {
          if (readOnly) return
          onValueChange?.(next)
          if (next.length === length) onComplete?.(next)
        }}
        disabled={disabled}
        readOnly={readOnly}
        autoFocus={autoFocus}
        autoSubmit={autoSubmit}
        name={name}
        type={secure ? 'password' : 'text'}
        validationType={inputMode === 'numeric' ? 'numeric' : 'alphanumeric'}
        aria-label={groupAriaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={hasErrorText ? errorId : undefined}
        aria-invalid={invalid || undefined}
        aria-readonly={readOnly || undefined}
      >
        {Array.from({ length }, (_, index) => (
          <Primitive.Input
            key={index}
            // The index on the first render keeps the server's markup whole:
            // the first cell's autocomplete, and every cell's place.
            index={index}
            className={cx(styles.cell, invalid && styles.invalid, readOnly && styles.readOnly)}
            aria-label={slotLabel(index + 1, length)}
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
