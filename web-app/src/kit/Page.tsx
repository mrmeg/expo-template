/**
 * A page's layout: one column with the 16px inset, capped on wide screens.
 *
 *   <Page>
 *     <PageHeader title="Settings" description="…" />
 *     <Section title="Appearance">…</Section>
 *   </Page>
 *
 * Sections are separated by space and a heading, never by a box. `width`
 * picks the cap: `narrow` for a form, `default` for lists and reading,
 * `wide` for a grid of tiles.
 */
import type { HTMLAttributes, ReactNode } from 'react'

import { cx } from './cx'
import styles from './Page.module.css'
import { Text } from './Text'

export interface PageProps extends HTMLAttributes<HTMLDivElement> {
  /** @default "default" */
  width?: 'narrow' | 'default' | 'wide'
}

export function Page({ width = 'default', className, ...rest }: PageProps) {
  return <div className={cx(styles.page, styles[width], className)} {...rest} />
}

export interface PageHeaderProps {
  title: ReactNode
  description?: ReactNode
  /** Above the title: a link back to the page this one belongs to. */
  back?: ReactNode
  /** Beside the title: the page's own actions. */
  actions?: ReactNode
  className?: string
}

export function PageHeader({ title, description, back, actions, className }: PageHeaderProps) {
  return (
    <header className={cx(styles.header, className)}>
      {back !== undefined && <div className={styles.back}>{back}</div>}
      <div className={styles.headerRow}>
        <div className={styles.headerText}>
          <Text semantic="title">{title}</Text>
          {description !== undefined && (
            <Text tone="dim" className={styles.headerDescription}>
              {description}
            </Text>
          )}
        </div>
        {actions !== undefined && <div className={styles.headerActions}>{actions}</div>}
      </div>
    </header>
  )
}

export interface SectionProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode
  description?: ReactNode
  /** Beside the title: one action for the section. */
  action?: ReactNode
  /** The title's heading level: 2 under a page's title, 3 for a section inside another. @default 2 */
  headingLevel?: 2 | 3
}

export function Section({ title, description, action, headingLevel = 2, className, children, ...rest }: SectionProps) {
  return (
    <section className={cx(styles.section, className)} {...rest}>
      {(title !== undefined || action !== undefined) && (
        <div className={styles.sectionHeader}>
          <div className={styles.headerText}>
            {title !== undefined && (
              <Text as={headingLevel === 2 ? 'h2' : 'h3'} semantic="subheading">
                {title}
              </Text>
            )}
            {description !== undefined && (
              <Text size="base" tone="dim">
                {description}
              </Text>
            )}
          </div>
          {action !== undefined && <div className={styles.headerActions}>{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}
