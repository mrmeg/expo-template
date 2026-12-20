import { SectionHeader, Text } from '@mrmeg/web-ui'

import styles from './StatsPage.module.css'

interface StatsMetric {
  label: string
  value: string
  unit?: string
}

const METRICS: StatsMetric[] = [
  { label: 'Revenue', value: '48.2', unit: 'k' },
  { label: 'Active users', value: '9,842' },
  { label: 'Churn rate', value: '2.3', unit: '%' },
  { label: 'Avg. session', value: '6m 12s' },
]

export function StatsPage() {
  return (
    <div className={styles.screen} data-testid="stats-screen">
      <SectionHeader
        as="h1"
        title="Sample figures"
        description="Placeholder numbers that show the layout. Replace them with your own data."
        className={styles.header}
      />

      <div className={styles.grid}>
        {METRICS.map(stat => (
          <div key={stat.label} className={styles.stat}>
            <Text semantic="eyebrow">{stat.label}</Text>
            <div className={styles.valueRow}>
              <Text as="span" size="xxl" weight="bold" className={styles.value}>
                {stat.value}
              </Text>
              {stat.unit && (
                <Text as="span" size="base" tone="dim" className={styles.unit}>
                  {stat.unit}
                </Text>
              )}
            </div>
          </div>
        ))}
      </div>

      <Text size="sm" tone="dim" className={styles.footerNote}>
        Sample data.
      </Text>
    </div>
  )
}
