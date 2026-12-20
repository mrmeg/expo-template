/**
 * Spotlight block for the Overview page (`client/blocks/stat-row/Block.tsx`).
 */
import { SectionHeader, Text } from '@mrmeg/web-ui'

import styles from './StatRowSpotlight.module.css'

const DEFAULT_STATS = [
  { label: 'Revenue', value: '48.2', unit: 'k' },
  { label: 'Active users', value: '2,481' },
  { label: 'Churn', value: '1.9', unit: '%' },
  { label: 'Support tickets', value: '128' },
] as const

export function StatRowSpotlight() {
  return (
    <div className={styles.container}>
      <SectionHeader title="Sample figures" className={styles.header} />
      <div className={styles.grid}>
        {DEFAULT_STATS.map(stat => (
          <div key={stat.label} className={styles.stat}>
            <Text semantic="eyebrow" className={styles.label}>{stat.label}</Text>
            <div className={styles.valueRow}>
              <Text size="xxl" weight="bold" className={styles.value}>{stat.value}</Text>
              {'unit' in stat && stat.unit !== undefined && (
                <Text size="base" className={styles.unit}>{stat.unit}</Text>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
