/**
 * The title and description that introduce a section of a page, as the Expo
 * kit's: the `title` role over body text in the dim tone. Leading by default;
 * `align="center"` is for a single-message page, not for every section.
 *
 *   <SectionHeader title="Recent orders" description="Orders from the last 30 days." />
 *
 * There is no label slot above the title. A small label above a heading (a
 * kicker) repeats or decorates it; put a small label on the data it names
 * instead (`StatCard`'s `label`, `ItemGroup`'s `title`, a form `Label`).
 *
 * The page's own title is `PageHeader`'s `h1`, so this one is an `h2` unless
 * `as` says otherwise.
 */
import type { HTMLAttributes } from 'react'

import { cx } from './cx'
import styles from './SectionHeader.module.css'
import { Text } from './Text'

export interface SectionHeaderProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title: string
  description?: string
  /** @default "leading" */
  align?: 'leading' | 'center'
  /** The title's heading level. @default "h2" */
  as?: 'h1' | 'h2' | 'h3' | 'h4'
}

export function SectionHeader({ title, description, align = 'leading', as = 'h2', className, ...rest }: SectionHeaderProps) {
  const center = align === 'center'
  return (
    <header className={cx(styles.header, center && styles.center, className)} {...rest}>
      <Text as={as} semantic="title" align={center ? 'center' : undefined}>
        {title}
      </Text>
      {description !== undefined && description !== '' && (
        <Text tone="dim" align={center ? 'center' : undefined} className={cx(styles.description, center && styles.centerDescription)}>
          {description}
        </Text>
      )}
    </header>
  )
}
