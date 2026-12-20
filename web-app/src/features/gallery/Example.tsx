/**
 * One specimen on a component's page: a title, an optional sentence, and the
 * component in use. A demo file is a list of these:
 *
 *   export default function ButtonDemo() {
 *     return (
 *       <>
 *         <Example title="Presets"><Button>Save</Button>…</Example>
 *         <Example title="Sizes" layout="column">…</Example>
 *       </>
 *     )
 *   }
 *
 * Specimens sit flat on the page, separated by their headings. No box around
 * them: the component is the thing to look at.
 */
import type { ReactNode } from 'react'

import { cx, Text } from '@mrmeg/web-ui'

import styles from './Example.module.css'

export interface ExampleProps {
  title: string
  description?: ReactNode
  /** How the specimens sit: side by side and wrapping, or stacked. @default "row" */
  layout?: 'row' | 'column'
  children: ReactNode
}

export function Example({ title, description, layout = 'row', children }: ExampleProps) {
  return (
    <section className={styles.example}>
      <div className={styles.heading}>
        <Text as="h2" semantic="subheading">
          {title}
        </Text>
        {description !== undefined && (
          <Text size="base" tone="dim">
            {description}
          </Text>
        )}
      </div>
      <div className={cx(styles.stage, styles[layout])}>{children}</div>
    </section>
  )
}
