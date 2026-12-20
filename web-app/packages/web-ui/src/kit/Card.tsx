/**
 * One item in a collection (a feed entry, a grid tile, a carousel slide) or a
 * single pressable object, with the Expo kit's parts: `CardHeader` (`CardTitle`,
 * `CardDescription`), `CardContent` and `CardFooter`.
 *
 * Not a layout box: never around a section, a form or a group of rows (that is
 * `Section` and `ItemGroup`), and never inside another card.
 *
 * A card that navigates is `asChild` around a link; one that acts takes
 * `onClick` and is a button. A pressable card is one control, so it holds no
 * other control (no button in its footer):
 *
 *   <Card asChild><Link to="/reports/weekly"><CardHeader><CardTitle>Weekly report</CardTitle></CardHeader></Link></Card>
 *
 * The edge is one thing, never two: `default` is the card fill with a hairline,
 * `outline` the hairline alone, `ghost` neither.
 */
import { Slot } from 'radix-ui'
import { createContext, use, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode, type Ref } from 'react'

import styles from './Card.module.css'
import { cx } from './cx'
import { Text } from './Text'

export type CardVariant = 'default' | 'outline' | 'ghost'

/** Whether the parts sit inside a button, where headings and paragraphs may not go. */
const PressableContext = createContext(false)

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** @default "default" */
  variant?: CardVariant
  /** Draws the single child element (a link) as the card. */
  asChild?: boolean
  /** Only for a card with `onClick`. */
  disabled?: boolean
  ref?: Ref<HTMLElement>
  children?: ReactNode
}

export function Card({ variant = 'default', asChild = false, disabled = false, onClick, className, children, ref, ...rest }: CardProps) {
  const pressable = asChild || onClick !== undefined
  const classes = cx(styles.card, styles[variant], pressable && styles.pressable, className)

  if (asChild) {
    return (
      <PressableContext value>
        <Slot.Root className={classes} ref={ref} {...rest}>
          {children}
        </Slot.Root>
      </PressableContext>
    )
  }

  if (onClick !== undefined) {
    return (
      <PressableContext value>
        <button
          type="button"
          className={classes}
          disabled={disabled}
          onClick={onClick}
          ref={ref as Ref<HTMLButtonElement>}
          {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)}
        >
          {children}
        </button>
      </PressableContext>
    )
  }

  return (
    <div className={classes} ref={ref as Ref<HTMLDivElement>} {...rest}>
      {children}
    </div>
  )
}

/** Holds the title and the description. */
export function CardHeader({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  const pressable = use(PressableContext)
  const Element = pressable ? 'span' : 'div'
  return <Element className={cx(styles.header, className)} {...rest} />
}

export function CardContent({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  const pressable = use(PressableContext)
  const Element = pressable ? 'span' : 'div'
  return <Element className={cx(styles.content, className)} {...rest} />
}

/** A row under the content: the card's actions, or a line of metadata on a pressable card. */
export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  const pressable = use(PressableContext)
  const Element = pressable ? 'span' : 'div'
  return <Element className={cx(styles.footer, className)} {...rest} />
}

export interface CardTitleProps extends HTMLAttributes<HTMLElement> {
  /** The heading level. A pressable card draws a `span`, since a button holds no heading. @default "h3" */
  as?: 'h2' | 'h3' | 'h4' | 'span'
}

export function CardTitle({ as, className, ...rest }: CardTitleProps) {
  const pressable = use(PressableContext)
  const Element = pressable ? 'span' : (as ?? 'h3')
  return <Element className={cx(styles.title, className)} {...rest} />
}

export function CardDescription({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  const pressable = use(PressableContext)
  return <Text as={pressable ? 'span' : 'p'} size="base" tone="dim" className={cx(styles.description, className)} {...rest} />
}
