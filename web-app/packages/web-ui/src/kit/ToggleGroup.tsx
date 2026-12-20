/**
 * A row of toggles on Radix's toggle group: one tab stop, arrow keys between
 * the items. `type="single"` is a radio group (one item or none);
 * `type="multiple"` is a toolbar of `aria-pressed` buttons.
 *
 *   <ToggleGroup type="single" aria-label="Alignment" value={align} onValueChange={setAlign}>
 *     <ToggleGroupItem value="left">Left</ToggleGroupItem>
 *     <ToggleGroupItem value="right">Right</ToggleGroupItem>
 *   </ToggleGroup>
 *
 * `variant="chip"` is a wrapping row of separate filter chips; `count` draws a
 * number after an item's label in tabular figures, so a changing count does
 * not shift the label. In single mode, pressing the selected item clears the
 * selection (`''`), as in the Expo kit.
 */
import { ToggleGroup as Primitive } from 'radix-ui'
import { createContext, use, type ReactNode, type Ref } from 'react'

import { cx } from './cx'
import { Icon, type IconProps } from './Icon'
import styles from './ToggleGroup.module.css'

export type ToggleGroupVariant = 'default' | 'outline' | 'chip'
export type ToggleGroupSize = 'sm' | 'default' | 'lg'

const ICON_SIZE: Record<ToggleGroupSize, number> = { sm: 16, default: 18, lg: 20 }
const VARIANT_CLASS: Record<ToggleGroupVariant, string | undefined> = {
  default: styles.plain,
  outline: styles.outline,
  chip: styles.chip,
}
const SIZE_CLASS: Record<ToggleGroupSize, string | undefined> = { sm: styles.sm, default: styles.md, lg: styles.lg }

const ToggleGroupContext = createContext<{ variant: ToggleGroupVariant; size: ToggleGroupSize }>({
  variant: 'default',
  size: 'default',
})

interface ToggleGroupCommonProps {
  /** `default` tints the pressed items; `outline` fills them; `chip` is separate wrapping chips. @default "default" */
  variant?: ToggleGroupVariant
  /** 32, 36 or 40px tall. @default "default" */
  size?: ToggleGroupSize
  /** Disables every item. */
  disabled?: boolean
  'aria-label'?: string
  'aria-labelledby'?: string
  id?: string
  className?: string
  children?: ReactNode
  ref?: Ref<HTMLDivElement>
}

export interface ToggleGroupSingleProps extends ToggleGroupCommonProps {
  type: 'single'
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
}

export interface ToggleGroupMultipleProps extends ToggleGroupCommonProps {
  type: 'multiple'
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (value: string[]) => void
}

export type ToggleGroupProps = ToggleGroupSingleProps | ToggleGroupMultipleProps

export function ToggleGroup({ variant = 'default', size = 'default', className, children, ...rest }: ToggleGroupProps) {
  return (
    <ToggleGroupContext value={{ variant, size }}>
      <Primitive.Root className={cx(styles.group, variant === 'chip' ? styles.chipRow : styles.joined, className)} {...rest}>
        {children}
      </Primitive.Root>
    </ToggleGroupContext>
  )
}

export interface ToggleGroupItemProps {
  value: string
  /** A number after the label, such as how many results a filter has. `0` is shown; leave it unset for none. */
  count?: number
  disabled?: boolean
  /** Names an item whose content is only an icon. */
  'aria-label'?: string
  className?: string
  children?: ReactNode
  ref?: Ref<HTMLButtonElement>
}

export function ToggleGroupItem({ count, className, children, ...rest }: ToggleGroupItemProps) {
  const { variant, size } = use(ToggleGroupContext)
  return (
    <Primitive.Item className={cx(styles.item, VARIANT_CLASS[variant], SIZE_CLASS[size], className)} {...rest}>
      {children}
      {count !== undefined && <span className={styles.count}>{count}</span>}
    </Primitive.Item>
  )
}

/** An icon inside a `ToggleGroupItem`, sized for the group and drawn in the item's text color. */
export function ToggleGroupIcon({ size, ...rest }: IconProps) {
  const { size: groupSize } = use(ToggleGroupContext)
  return <Icon size={size ?? ICON_SIZE[groupSize]} {...rest} />
}
