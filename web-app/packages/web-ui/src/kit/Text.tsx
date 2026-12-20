/**
 * Text in the kit's type roles. The roles, sizes and weights are the Expo
 * kit's (`StyledText`): `semantic` names a role and picks the element, and
 * `size`, `weight` and `as` override it.
 */
import type { ElementType, HTMLAttributes, ReactNode } from 'react'

import { cx } from './cx'
import styles from './Text.module.css'

export type TextSize = 'xs' | 'sm' | 'base' | 'body' | 'lg' | 'xl' | 'xxl' | 'display'
export type TextSemantic = 'title' | 'heading' | 'subheading' | 'body' | 'caption' | 'label' | 'eyebrow'
export type TextWeight = 'light' | 'regular' | 'medium' | 'semibold' | 'bold'
export type TextTone = 'default' | 'dim' | 'link' | 'destructive' | 'success' | 'inherit'
export type TextFamily = 'sans' | 'serif' | 'mono'

const SEMANTIC: Record<TextSemantic, { size: TextSize; weight: TextWeight; element: ElementType }> = {
  title: { size: 'xxl', weight: 'semibold', element: 'h1' },
  heading: { size: 'xl', weight: 'semibold', element: 'h2' },
  subheading: { size: 'lg', weight: 'medium', element: 'h3' },
  body: { size: 'body', weight: 'regular', element: 'p' },
  caption: { size: 'sm', weight: 'regular', element: 'p' },
  label: { size: 'base', weight: 'medium', element: 'span' },
  // A label on data (a stat, a form section), never a kicker above a title.
  eyebrow: { size: 'sm', weight: 'medium', element: 'p' },
}

export interface TextProps extends HTMLAttributes<HTMLElement> {
  /** The element to draw. Defaults to the role's own (`title` is an `h1`, `body` a `p`). */
  as?: ElementType
  /** A type role: sets the size, the weight and the element. @default "body" */
  semantic?: TextSemantic
  size?: TextSize
  weight?: TextWeight
  /** @default "default" (the theme's text color); `eyebrow` and `caption` default to "dim". */
  tone?: TextTone
  family?: TextFamily
  align?: 'left' | 'center' | 'right'
  /** One line, cut with an ellipsis. */
  truncate?: boolean
  /** For a `label` element drawn with `as="label"`. */
  htmlFor?: string
  children?: ReactNode
}

export function Text({
  as,
  semantic = 'body',
  size,
  weight,
  tone,
  family,
  align,
  truncate = false,
  className,
  ...rest
}: TextProps) {
  const role = SEMANTIC[semantic]
  const Element = as ?? role.element
  const resolvedTone = tone ?? (semantic === 'eyebrow' || semantic === 'caption' ? 'dim' : 'default')
  return (
    <Element
      className={cx(
        styles.text,
        semantic === 'eyebrow' && size === undefined ? styles.eyebrow : styles[size ?? role.size],
        !(semantic === 'eyebrow' && weight === undefined) && styles[weight ?? role.weight],
        styles[`tone-${resolvedTone}`],
        family !== undefined && styles[family],
        align !== undefined && styles[align],
        truncate && styles.truncate,
        className,
      )}
      {...rest}
    />
  )
}
