/**
 * A pressed or unpressed control on Radix's toggle: a `button` with
 * `aria-pressed`. `Button` is for commands and `Switch` for a setting.
 *
 *   <Toggle pressed={archived} onPressedChange={setArchived}>Show archived</Toggle>
 *   <Toggle iconOnly aria-label="Bold" pressed={bold} onPressedChange={setBold}><ToggleIcon name="letter-b" /></Toggle>
 *
 * An icon-only toggle needs `aria-label`: what it turns on.
 */
import { Toggle as Primitive } from 'radix-ui'
import { createContext, use, type ButtonHTMLAttributes, type Ref } from 'react'

import { cx } from './cx'
import { Icon, type IconProps } from './Icon'
import { Spinner } from './Spinner'
import styles from './Toggle.module.css'

export type ToggleVariant = 'default' | 'outline'
export type ToggleSize = 'sm' | 'default' | 'lg'
export type ToggleShape = 'default' | 'square' | 'circle'

const ICON_SIZE: Record<ToggleSize, number> = { sm: 16, default: 18, lg: 20 }
const VARIANT_CLASS: Record<ToggleVariant, string | undefined> = { default: styles.plain, outline: styles.outline }
const SIZE_CLASS: Record<ToggleSize, string | undefined> = { sm: styles.sm, default: styles.md, lg: styles.lg }

const ToggleSizeContext = createContext<ToggleSize>('default')

export interface ToggleProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value' | 'defaultValue'> {
  pressed?: boolean
  defaultPressed?: boolean
  onPressedChange?: (pressed: boolean) => void
  /** `default` tints when pressed; `outline` fills with `primary`. @default "default" */
  variant?: ToggleVariant
  /** 32, 36 or 40px tall. @default "default" */
  size?: ToggleSize
  /** Rounded, square-cornered, or a pill. @default "default" */
  shape?: ToggleShape
  /** Shows a spinner in place of the content and blocks the press. */
  loading?: boolean
  /** As wide as it is tall, for one icon. */
  iconOnly?: boolean
  ref?: Ref<HTMLButtonElement>
}

export function Toggle({
  variant = 'default',
  size = 'default',
  shape = 'default',
  loading = false,
  iconOnly = false,
  disabled,
  className,
  children,
  ...rest
}: ToggleProps) {
  return (
    <ToggleSizeContext value={size}>
      <Primitive.Root
        className={cx(
          styles.toggle,
          VARIANT_CLASS[variant],
          SIZE_CLASS[size],
          shape !== 'default' && styles[shape],
          iconOnly && styles.iconOnly,
          className,
        )}
        disabled={disabled === true || loading}
        aria-busy={loading || undefined}
        {...rest}
      >
        {loading ? <Spinner size={ICON_SIZE[size]} /> : children}
      </Primitive.Root>
    </ToggleSizeContext>
  )
}

/** An icon inside a `Toggle`, sized for it and drawn in its text color. The toggle's label names it. */
export function ToggleIcon({ size, ...rest }: IconProps) {
  const toggleSize = use(ToggleSizeContext)
  return <Icon size={size ?? ICON_SIZE[toggleSize]} {...rest} />
}
