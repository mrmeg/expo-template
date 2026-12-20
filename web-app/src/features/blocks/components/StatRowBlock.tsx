import type { CSSProperties } from 'react'

import { cx, Icon, SectionHeader, Text, type StatCardChange } from '@mrmeg/web-ui'

import styles from './StatRowBlock.module.css'

export interface StatRowMetric {
  label: string
  value: string | number
  unit?: string
  change?: StatCardChange
}

export interface StatRowBlockProps {
  title?: string
  description?: string
  stats?: StatRowMetric[]
  className?: string
  style?: CSSProperties
}

const DEFAULT_STATS: StatRowMetric[] = [
  { label: 'Revenue', value: '48.2', unit: 'k' },
  { label: 'Active users', value: '2,481' },
  { label: 'Churn', value: '1.9', unit: '%' },
  { label: 'Support tickets', value: '128' },
]

export function StatRowBlock({
  title = 'Sample figures',
  description,
  stats = DEFAULT_STATS,
  className,
  style,
}: StatRowBlockProps) {
  return (
    <div className={cx(styles.container, className)} style={style}>
      {title && <SectionHeader as="h3" title={title} description={description} className={styles.header} />}

      <div className={styles.grid}>
        {stats.map(stat => (
          <Stat key={stat.label} {...stat} />
        ))}
      </div>
    </div>
  )
}

function Stat({ label, value, unit, change }: StatRowMetric) {
  const toneClass = !change
    ? undefined
    : change.direction === 'up'
      ? styles.up
      : change.direction === 'down'
        ? styles.down
        : styles.neutral

  return (
    <div className={styles.stat}>
      <Text semantic="eyebrow">{label}</Text>
      <div className={styles.valueRow}>
        <Text as="span" size="xxl" weight="bold" className={styles.value}>
          {value}
        </Text>
        {unit && (
          <Text as="span" size="base" tone="dim">
            {unit}
          </Text>
        )}
      </div>
      {change && (
        <div className={cx(styles.change, toneClass)}>
          {change.direction !== 'neutral' && (
            <Icon name={change.direction === 'up' ? 'trending-up' : 'trending-down'} size={12} />
          )}
          <Text as="span" size="sm" tone="inherit">
            {change.value}
          </Text>
        </div>
      )}
    </div>
  )
}
