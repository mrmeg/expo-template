/**
 * List and settings rows, with the Expo kit's parts: `ItemGroup` holds rows
 * under an optional title and draws the inset hairlines between them; a row is
 * `Item` with `ItemMedia`, `ItemContent` (`ItemTitle`, `ItemDescription`) and
 * `ItemActions`.
 *
 * A row that navigates is `asChild` around a link; one that acts takes
 * `onClick` and is a button; otherwise it is static:
 *
 *   <ItemGroup title="Account">
 *     <Item asChild><Link to="/profile"><ItemContent><ItemTitle>Edit profile</ItemTitle></ItemContent><ItemChevron /></Link></Item>
 *     <Item><ItemContent><ItemTitle>Email</ItemTitle></ItemContent><ItemActions><Switch /></ItemActions></Item>
 *   </ItemGroup>
 *
 * Rows carry the page's 16px inset themselves: `ItemGroup` bleeds to the edges
 * of the page column, so a hovered row is lit across its whole width. Give a
 * row an icon only when it adds information.
 */
import { Slot } from 'radix-ui'
import type { HTMLAttributes, ReactNode } from 'react'

import { cx } from './cx'
import { Icon } from './Icon'
import styles from './Item.module.css'
import { Text } from './Text'

export interface ItemGroupProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** A label above the rows. */
  title?: ReactNode
  /** A supporting line under the title. */
  description?: ReactNode
  /** A sentence under the rows. */
  footer?: ReactNode
  children?: ReactNode
}

export function ItemGroup({ title, description, footer, className, children, ...rest }: ItemGroupProps) {
  return (
    <section className={cx(styles.group, className)} {...rest}>
      {(title !== undefined || description !== undefined) && (
        <div className={styles.groupHeader}>
          {title !== undefined && (
            <Text as="h2" semantic="eyebrow" className={styles.groupTitle}>
              {title}
            </Text>
          )}
          {description !== undefined && (
            <Text semantic="caption" className={styles.groupDescription}>
              {description}
            </Text>
          )}
        </div>
      )}
      <div role="list" className={styles.rows}>
        {children}
      </div>
      {footer !== undefined && (
        <Text semantic="caption" className={styles.groupFooter}>
          {footer}
        </Text>
      )}
    </section>
  )
}

export interface ItemProps extends HTMLAttributes<HTMLElement> {
  /** Draws the single child element (a link) as the row. */
  asChild?: boolean
  disabled?: boolean
  children?: ReactNode
}

export function Item({ asChild = false, disabled = false, className, onClick, children, ...rest }: ItemProps) {
  const classes = cx(styles.item, (asChild || onClick !== undefined) && styles.interactive, className)
  if (asChild) {
    return (
      <div role="listitem" className={styles.cell}>
        <Slot.Root className={classes} {...rest}>
          {children}
        </Slot.Root>
      </div>
    )
  }
  if (onClick !== undefined) {
    return (
      <div role="listitem" className={styles.cell}>
        <button type="button" className={classes} disabled={disabled} onClick={onClick} {...(rest as HTMLAttributes<HTMLButtonElement>)}>
          {children}
        </button>
      </div>
    )
  }
  return (
    <div role="listitem" className={cx(styles.cell, classes)} {...rest}>
      {children}
    </div>
  )
}

/** The leading slot: an icon, an avatar, a thumbnail. */
export function ItemMedia({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx(styles.media, className)} {...rest} />
}

export function ItemContent({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx(styles.content, className)} {...rest} />
}

export function ItemTitle({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <Text as="span" semantic="label" weight="medium" size="body" className={cx(styles.title, className)} {...rest} />
}

export function ItemDescription({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <Text as="span" semantic="caption" size="sm" className={cx(styles.description, className)} {...rest} />
}

/** The trailing slot: a value, a switch, a button. */
export function ItemActions({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx(styles.actions, className)} {...rest} />
}

/** The mark of a row that navigates. */
export function ItemChevron() {
  return <Icon name="chevron-right" size={18} className={styles.chevron} />
}
