/**
 * A metric tile: a small label, a large value with an optional unit, and an
 * optional change line. It is a `Card`, so the same rule applies: one tile in
 * a collection (a row of metrics) or one pressable metric, not a box around
 * every number on a summary page.
 *
 *   <StatCard label="Open orders" value="14" unit="to ship" />
 *   <StatCard asChild label="Open orders" value="14"><Link to="/orders" /></StatCard>
 *
 * - `change` only for a real, measured comparison. An invented delta tells
 *   the reader something false; without one, a tile is a label and a value.
 * - `icon` only when it encodes a category (a currency, a channel). On every
 *   tile it is decoration.
 */
import { cloneElement, isValidElement, type MouseEventHandler, type ReactElement, type ReactNode } from 'react'

import { Card } from './Card'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import styles from './StatCard.module.css'
import { Text, type TextTone } from './Text'

export type StatChangeDirection = 'up' | 'down' | 'neutral'

export interface StatCardChange {
  /** The signed change, as text: "+12.5%", "-3 orders". */
  value: string
  /** Sets the color, and for `up` and `down` a trend icon. */
  direction: StatChangeDirection
}

export interface StatCardProps {
  /** What the value counts, in the `eyebrow` role. */
  label: string
  value: string | number
  /** Drawn smaller and dim after the value. */
  unit?: string
  change?: StatCardChange
  /** Beside the label, only when it encodes a category. */
  icon?: IconName
  /** Makes the tile a button. */
  onClick?: MouseEventHandler<HTMLElement>
  /** Draws the single child element (a link, with no children of its own) as the tile. */
  asChild?: boolean
  children?: ReactNode
  className?: string
}

const CHANGE_TONE: Record<StatChangeDirection, TextTone> = { up: 'success', down: 'destructive', neutral: 'dim' }
const CHANGE_ICON: Record<'up' | 'down', IconName> = { up: 'trending-up', down: 'trending-down' }

export function StatCard({ label, value, unit, change, icon, onClick, asChild = false, children, className }: StatCardProps) {
  // Spans only: a pressable tile is a button or a link, which holds no block elements.
  const body = (
    <span className={styles.body}>
      <span className={styles.labelRow}>
        <Text as="span" semantic="eyebrow">
          {label}
        </Text>
        {icon !== undefined && <Icon name={icon} size={16} className={styles.icon} />}
      </span>
      <span className={styles.valueRow}>
        <Text as="span" size="xxl" weight="bold" className={styles.value}>
          {value}
        </Text>
        {unit !== undefined && unit !== '' && (
          <Text as="span" size="base" tone="dim">
            {unit}
          </Text>
        )}
      </span>
      {change !== undefined && (
        <Text as="span" size="sm" tone={CHANGE_TONE[change.direction]} className={styles.change}>
          {change.direction !== 'neutral' && <Icon name={CHANGE_ICON[change.direction]} size={12} />}
          {change.value}
        </Text>
      )}
    </span>
  )

  if (asChild && isValidElement(children)) {
    return (
      <Card asChild className={cx(styles.card, className)}>
        {cloneElement(children as ReactElement<{ children?: ReactNode }>, undefined, body)}
      </Card>
    )
  }

  return (
    <Card onClick={onClick} className={cx(styles.card, className)}>
      {body}
    </Card>
  )
}
