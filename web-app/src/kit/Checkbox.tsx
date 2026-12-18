/**
 * A checkbox on Radix's primitive: a real checkbox to assistive tech and the
 * keyboard, drawn with the kit's tokens. With `label` it is one row whose text
 * toggles it too.
 */
import { Checkbox as Primitive } from 'radix-ui'
import { useId, type ReactNode } from 'react'

import styles from './Checkbox.module.css'
import { cx } from './cx'
import { Icon } from './Icon'

export type CheckboxSize = 'sm' | 'md' | 'lg'

const ICON_SIZE: Record<CheckboxSize, number> = { sm: 12, md: 16, lg: 20 }

export interface CheckboxProps {
  checked?: boolean | 'indeterminate'
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  required?: boolean
  /** Marks it invalid. */
  error?: boolean
  /** @default "md" */
  size?: CheckboxSize
  /** Text beside the box. Without it, pass `aria-label`. */
  label?: ReactNode
  description?: ReactNode
  name?: string
  value?: string
  id?: string
  'aria-label'?: string
  className?: string
}

export function Checkbox({
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  required,
  error = false,
  size = 'md',
  label,
  description,
  id,
  className,
  ...rest
}: CheckboxProps) {
  const generated = useId()
  const boxId = id ?? generated
  const descriptionId = `${boxId}-description`

  const box = (
    <Primitive.Root
      id={boxId}
      className={cx(styles.box, styles[size], error && styles.error, label === undefined && className)}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={value => onCheckedChange?.(value === true)}
      disabled={disabled}
      required={required}
      aria-invalid={error || undefined}
      aria-describedby={description !== undefined ? descriptionId : undefined}
      {...rest}
    >
      <Primitive.Indicator className={styles.indicator}>
        <Icon name={checked === 'indeterminate' ? 'minus' : 'check'} size={ICON_SIZE[size]} strokeWidth={3} />
      </Primitive.Indicator>
    </Primitive.Root>
  )

  if (label === undefined) return box

  return (
    <div className={cx(styles.row, disabled && styles.disabled, className)}>
      {box}
      <div className={styles.text}>
        <label htmlFor={boxId} className={styles.label}>
          {label}
        </label>
        {description !== undefined && (
          <span id={descriptionId} className={styles.description}>
            {description}
          </span>
        )}
      </div>
    </div>
  )
}
