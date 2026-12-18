/**
 * Mutually exclusive choices on Radix's radio group: one tab stop, arrow keys
 * move and select, and each item is a `role="radio"` named by its label.
 *
 *   <RadioGroup aria-label="Delivery" value={speed} onValueChange={setSpeed}>
 *     <RadioGroupItem value="standard" label="Standard" />
 *     <RadioGroupItem value="express" label="Express" />
 *   </RadioGroup>
 *
 * `RadioGroup.Item` is the same component, as in the Expo kit. For a long
 * list of options, `Select` takes less room.
 */
import { RadioGroup as Primitive } from 'radix-ui'
import { createContext, use, useId, type HTMLAttributes, type ReactNode } from 'react'

import { cx } from './cx'
import styles from './RadioGroup.module.css'

export type RadioGroupSize = 'sm' | 'md' | 'lg'

interface RadioGroupContextValue {
  size: RadioGroupSize
  error: boolean
  disabled: boolean
}

const RadioGroupContext = createContext<RadioGroupContextValue>({ size: 'md', error: false, disabled: false })

export interface RadioGroupProps extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'dir' | 'onChange'> {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  /** Disables every item. */
  disabled?: boolean
  required?: boolean
  name?: string
  /** @default "vertical" */
  orientation?: 'horizontal' | 'vertical'
  /** @default "md" */
  size?: RadioGroupSize
  /** Marks every item invalid. */
  error?: boolean
  children?: ReactNode
}

function RadioGroupRoot({
  size = 'md',
  error = false,
  disabled = false,
  orientation = 'vertical',
  required,
  className,
  children,
  ...rest
}: RadioGroupProps) {
  return (
    <RadioGroupContext value={{ size, error, disabled }}>
      <Primitive.Root
        className={cx(styles.group, orientation === 'horizontal' && styles.horizontal, className)}
        disabled={disabled}
        orientation={orientation}
        aria-invalid={error || undefined}
        // Announced, not enforced: see the note in `Checkbox.tsx`.
        aria-required={required || undefined}
        {...rest}
      >
        {children}
      </Primitive.Root>
    </RadioGroupContext>
  )
}

export interface RadioGroupItemProps {
  value: string
  /** Text beside the circle; it names the item. Without it, pass `aria-label`. */
  label?: ReactNode
  /** Adds the required mark to the label. */
  required?: boolean
  disabled?: boolean
  id?: string
  'aria-label'?: string
  /** On the row (or on the circle when there is no label). */
  className?: string
}

export function RadioGroupItem({ value, label, required = false, disabled, id, className, ...rest }: RadioGroupItemProps) {
  const { size, error, disabled: groupDisabled } = use(RadioGroupContext)
  const generated = useId()
  const itemId = id ?? generated
  const isDisabled = groupDisabled || disabled === true

  const radio = (
    <Primitive.Item
      id={itemId}
      value={value}
      disabled={disabled}
      className={cx(styles.control, styles[size], error && styles.error, label === undefined && className)}
      {...rest}
    >
      <span className={styles.circle}>
        <Primitive.Indicator forceMount className={styles.dot} />
      </span>
    </Primitive.Item>
  )

  if (label === undefined) return radio

  return (
    <div className={cx(styles.row, isDisabled && styles.disabled, className)}>
      {radio}
      <label htmlFor={itemId} className={cx(styles.label, error && styles.labelError)}>
        {label}
        {required && (
          <span aria-hidden className={styles.required}>
            {' *'}
          </span>
        )}
      </label>
    </div>
  )
}

type RadioGroupComponent = typeof RadioGroupRoot & { Item: typeof RadioGroupItem }

export const RadioGroup: RadioGroupComponent = Object.assign(RadioGroupRoot, { Item: RadioGroupItem })
