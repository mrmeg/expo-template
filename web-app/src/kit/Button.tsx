/**
 * The kit's button: the Expo kit's presets and sizes on a real `<button>`.
 *
 * A link that looks like a button is `asChild` around the link, so the anchor
 * stays an anchor:
 *
 *   <Button asChild preset="outline"><Link to="/tasks">Open tasks</Link></Button>
 *
 * `disabled` removes the button from the tab order and blocks the press.
 * `aria-disabled` draws it disabled but keeps it focusable and pressable, for
 * a press that explains why (a form that names what is missing). `loading`
 * blocks the press and keeps the button focusable, so focus stays where the
 * person left it while their request is out.
 */
import { Slot } from 'radix-ui'
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'

import styles from './Button.module.css'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { Spinner } from './Spinner'

export type ButtonPreset = 'default' | 'secondary' | 'outline' | 'ghost' | 'link' | 'destructive'
export type ButtonSize = 'sm' | 'md' | 'lg'

const ICON_SIZE: Record<ButtonSize, number> = { sm: 14, md: 16, lg: 18 }

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** @default "default" */
  preset?: ButtonPreset
  /** @default "md" */
  size?: ButtonSize
  /** Fills its container's width. */
  fullWidth?: boolean
  /** Shows a spinner over the label and blocks the press. The width does not change. */
  loading?: boolean
  leftIcon?: IconName
  rightIcon?: IconName
  /** Draws the single child element (a link) as the button. */
  asChild?: boolean
  ref?: Ref<HTMLButtonElement>
  children?: ReactNode
}

export function Button({
  preset = 'default',
  size = 'md',
  fullWidth = false,
  loading = false,
  leftIcon,
  rightIcon,
  asChild = false,
  disabled,
  className,
  children,
  type,
  onClick,
  ...rest
}: ButtonProps) {
  const classes = cx(
    styles.button,
    styles[preset],
    styles[size],
    fullWidth && styles.fullWidth,
    loading && styles.loading,
    className,
  )

  if (asChild) {
    return (
      <Slot.Root className={classes} onClick={onClick} {...rest}>
        {children}
      </Slot.Root>
    )
  }

  return (
    <button
      type={type ?? 'button'}
      className={classes}
      disabled={disabled === true}
      aria-busy={loading || undefined}
      {...rest}
      aria-disabled={loading ? true : rest['aria-disabled']}
      // A blocked press, not a disabled button: disabling it would drop focus to the page.
      onClick={loading ? event => event.preventDefault() : onClick}
    >
      {leftIcon !== undefined && <Icon name={leftIcon} size={ICON_SIZE[size]} />}
      <span className={styles.label}>{children}</span>
      {rightIcon !== undefined && <Icon name={rightIcon} size={ICON_SIZE[size]} />}
      {loading && (
        <span className={styles.loader}>
          <Spinner size={ICON_SIZE[size]} />
        </span>
      )}
    </button>
  )
}
