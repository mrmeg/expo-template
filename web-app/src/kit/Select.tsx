/**
 * An option menu on Radix's select: the field (label, trigger, helper and
 * error, wired like `TextInput`) and the popover list it opens. Typeahead,
 * arrow keys, Home and End, and Escape come from the primitive.
 *
 *   <Select label="Plan" placeholder="Pick a plan" value={plan} onValueChange={setPlan}>
 *     <SelectItem value="starter" label="Starter" />
 *     <SelectItem value="pro" label="Pro" />
 *   </Select>
 *
 * Items group under `SelectGroup` with a `SelectLabel`, and `SelectSeparator`
 * draws a line between groups. The parts are also `Select.Item`,
 * `Select.Group`, `Select.Label` and `Select.Separator`, as in the Expo kit.
 *
 * The trigger shows the chosen item's `label` from the first render, server
 * included: the field finds it among its children, so nothing waits for the
 * list to mount.
 */
import { Select as Primitive } from 'radix-ui'
import { Children, isValidElement, useId, useState, type ReactNode, type Ref } from 'react'

import { cx } from './cx'
import { Icon } from './Icon'
import { Label } from './Label'
import styles from './Select.module.css'

export type SelectSize = 'sm' | 'md' | 'lg'

export interface SelectProps {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  label?: ReactNode
  /** Shown in the trigger while nothing is chosen. */
  placeholder?: ReactNode
  /** Shown under the field. An error replaces it. */
  helperText?: ReactNode
  /** Shown under the field, and marks it invalid. */
  errorText?: ReactNode
  /** Marks the field invalid without a message. */
  error?: boolean
  /** @default "md" */
  size?: SelectSize
  disabled?: boolean
  required?: boolean
  /** Submits the value with a form under this name. */
  name?: string
  /** The trigger's id; the label points at it. */
  id?: string
  /** Names the field when there is no visible `label`. */
  'aria-label'?: string
  'aria-labelledby'?: string
  /** On the wrapper, for layout. */
  className?: string
  triggerClassName?: string
  ref?: Ref<HTMLButtonElement>
  /** `SelectItem`s, and `SelectGroup`s and `SelectSeparator`s around them. */
  children?: ReactNode
}

function SelectRoot({
  value,
  defaultValue,
  onValueChange,
  open,
  defaultOpen,
  onOpenChange,
  label,
  placeholder,
  helperText,
  errorText,
  error = false,
  size = 'md',
  disabled,
  required,
  name,
  id,
  className,
  triggerClassName,
  ref,
  children,
  ...rest
}: SelectProps) {
  const generated = useId()
  const triggerId = id ?? generated
  const helperId = `${triggerId}-helper`
  const errorId = `${triggerId}-error`
  const [ownValue, setOwnValue] = useState(defaultValue)
  const current = value !== undefined ? value : ownValue
  const chosenLabel = current === undefined || current === '' ? undefined : findItemLabel(children, current)

  const hasErrorText = errorText !== undefined && errorText !== null && errorText !== false && errorText !== ''
  const invalid = error || hasErrorText
  const describedBy = hasErrorText ? errorId : helperText !== undefined ? helperId : undefined

  return (
    <div className={cx(styles.wrapper, className)}>
      {label !== undefined && (
        <Label htmlFor={triggerId} required={required} disabled={disabled}>
          {label}
        </Label>
      )}
      <Primitive.Root
        // '' is the primitive's "nothing chosen", which keeps it controlled from the first render.
        value={current ?? ''}
        onValueChange={(next) => {
          if (value === undefined) setOwnValue(next)
          onValueChange?.(next)
        }}
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={onOpenChange}
        disabled={disabled}
        name={name}
      >
        <Primitive.Trigger
          ref={ref}
          id={triggerId}
          className={cx(styles.trigger, styles[size], invalid && styles.invalid, triggerClassName)}
          aria-invalid={invalid || undefined}
          // Announced, not enforced: see the note in `Checkbox.tsx`.
          aria-required={required || undefined}
          aria-describedby={describedBy}
          {...rest}
        >
          <span className={styles.value}>
            <Primitive.Value placeholder={placeholder}>{chosenLabel}</Primitive.Value>
          </span>
          <Primitive.Icon asChild>
            <Icon name="chevron-down" size={16} className={styles.chevron} />
          </Primitive.Icon>
        </Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content position="popper" side="bottom" align="start" sideOffset={4} className={styles.content}>
            <Primitive.ScrollUpButton className={styles.scrollButton}>
              <Icon name="chevron-up" size={16} />
            </Primitive.ScrollUpButton>
            <Primitive.Viewport className={styles.viewport}>{children}</Primitive.Viewport>
            <Primitive.ScrollDownButton className={styles.scrollButton}>
              <Icon name="chevron-down" size={16} />
            </Primitive.ScrollDownButton>
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
      {hasErrorText ? (
        <p id={errorId} className={styles.error} role="alert">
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

export interface SelectItemProps {
  value: string
  /** The item's text: drawn in the list and the trigger, and matched by typeahead. */
  label: string
  disabled?: boolean
  /** Custom content in the list in place of `label`. The trigger still shows `label`. */
  children?: ReactNode
  className?: string
}

export function SelectItem({ value, label, disabled, children, className }: SelectItemProps) {
  return (
    <Primitive.Item value={value} textValue={label} disabled={disabled} className={cx(styles.item, className)}>
      <span className={styles.indicator}>
        <Primitive.ItemIndicator>
          <Icon name="check" size={16} />
        </Primitive.ItemIndicator>
      </span>
      {children ?? <Primitive.ItemText>{label}</Primitive.ItemText>}
    </Primitive.Item>
  )
}

export interface SelectGroupProps {
  className?: string
  children?: ReactNode
}

export function SelectGroup({ className, children }: SelectGroupProps) {
  return <Primitive.Group className={className}>{children}</Primitive.Group>
}

export function SelectLabel({ className, children }: { className?: string; children?: ReactNode }) {
  return <Primitive.Label className={cx(styles.groupLabel, className)}>{children}</Primitive.Label>
}

export function SelectSeparator({ className }: { className?: string }) {
  return <Primitive.Separator className={cx(styles.separator, className)} />
}

/** The `label` of the `SelectItem` with this value, searched through groups and fragments. */
function findItemLabel(children: ReactNode, value: string): string | undefined {
  for (const child of Children.toArray(children)) {
    if (!isValidElement(child)) continue
    const props = child.props as { value?: unknown; label?: unknown; children?: ReactNode }
    if (child.type === SelectItem && props.value === value && typeof props.label === 'string') return props.label
    if (props.children !== undefined) {
      const nested = findItemLabel(props.children, value)
      if (nested !== undefined) return nested
    }
  }
  return undefined
}

type SelectComponent = typeof SelectRoot & {
  Item: typeof SelectItem
  Group: typeof SelectGroup
  Label: typeof SelectLabel
  Separator: typeof SelectSeparator
}

export const Select: SelectComponent = Object.assign(SelectRoot, {
  Item: SelectItem,
  Group: SelectGroup,
  Label: SelectLabel,
  Separator: SelectSeparator,
})
