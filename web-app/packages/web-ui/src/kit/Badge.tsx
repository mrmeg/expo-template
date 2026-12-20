/**
 * A short status label on a pill. The variants are the Expo kit's:
 *
 *   <Badge>New</Badge>
 *   <Badge variant="secondary">Draft</Badge>
 *   <Badge variant="tinted" tone="success">Paid</Badge>
 *
 * `tinted` with a `tone` is for status that sits in content, such as an
 * order's state in a row: a soft fill of the tone's color with ink of the
 * same hue. Keep the solid variants for the loud cases.
 *
 * It is a `span`, so it sits in a line of text as well as in a row.
 */
import type { HTMLAttributes, ReactNode } from 'react'

import styles from './Badge.module.css'
import { cx } from './cx'

export type BadgeVariant = 'default' | 'secondary' | 'outline' | 'destructive' | 'tinted'

/** The status a `tinted` badge shows. */
export type BadgeTone = 'success' | 'warning' | 'info' | 'destructive' | 'neutral'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  /** @default "default" */
  variant?: BadgeVariant
  /**
   * The status of a `tinted` badge. `success`, `warning` and `destructive` use
   * those tokens, `info` the `link` token, `neutral` `mutedForeground`. The
   * other variants ignore it.
   * @default "neutral"
   */
  tone?: BadgeTone
  /** The label, as the Expo kit's `text`. `children` work too. */
  text?: string
  children?: ReactNode
}

export function Badge({ variant = 'default', tone = 'neutral', text, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cx(styles.badge, styles[variant], variant === 'tinted' && styles[`tone-${tone}`], className)} {...rest}>
      {text ?? children}
    </span>
  )
}
