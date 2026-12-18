/**
 * A button that is only an icon. `label` is required: it is the button's name
 * for assistive tech and its tooltip.
 */
import type { ButtonHTMLAttributes, Ref } from 'react'

import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import styles from './IconButton.module.css'

export type IconButtonPreset = 'ghost' | 'outline' | 'secondary' | 'default' | 'destructive'
export type IconButtonSize = 'sm' | 'md' | 'lg'

const ICON_SIZE: Record<IconButtonSize, number> = { sm: 16, md: 18, lg: 20 }

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  icon: IconName
  /** The button's accessible name, also shown as its tooltip. */
  label: string
  /** @default "ghost" */
  preset?: IconButtonPreset
  /** @default "md" */
  size?: IconButtonSize
  ref?: Ref<HTMLButtonElement>
}

export function IconButton({ icon, label, preset = 'ghost', size = 'md', className, type, ...rest }: IconButtonProps) {
  return (
    <button
      type={type ?? 'button'}
      className={cx(styles.button, styles[preset], styles[size], className)}
      aria-label={label}
      title={label}
      {...rest}
    >
      <Icon name={icon} size={ICON_SIZE[size]} />
    </button>
  )
}
