import type { CSSProperties } from 'react'

import { cx, Icon, Text, type IconName } from '@mrmeg/web-ui'

import styles from './FeatureGridBlock.module.css'

export interface FeatureGridItem {
  title: string
  description: string
  icon?: IconName
}

export interface FeatureGridBlockProps {
  items?: FeatureGridItem[]
  className?: string
  style?: CSSProperties
}

const DEFAULT_ITEMS: FeatureGridItem[] = [
  {
    title: 'Themed by default',
    description: 'Every block reads the active theme. Swap palettes without touching a block.',
  },
  {
    title: 'Native and web',
    description: 'One source renders to iOS, Android, and the web.',
  },
  {
    title: 'Recipe included',
    description: 'Each block lists the components it composes, so you can see how it is built.',
  },
  {
    title: "Copy, don't import",
    description: 'Blocks are open code. Copy the folder and make it yours.',
  },
]

export function FeatureGridBlock({ items = DEFAULT_ITEMS, className, style }: FeatureGridBlockProps) {
  return (
    <div className={cx(styles.container, className)} style={style}>
      <div className={styles.grid}>
        {items.map(item => (
          <div key={item.title} className={styles.item}>
            <div className={styles.titleRow}>
              {item.icon && <Icon name={item.icon} size={16} className={styles.icon} />}
              <Text as="h3" size="base" weight="bold">
                {item.title}
              </Text>
            </div>
            <Text size="sm" tone="dim">
              {item.description}
            </Text>
          </div>
        ))}
      </div>
    </div>
  )
}
