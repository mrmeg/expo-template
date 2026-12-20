import { useState } from 'react'

import {
  Button,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  StatCard,
  Text,
  ToggleGroup,
  ToggleGroupItem,
  type IconName,
} from '@mrmeg/web-ui'

import styles from './DashboardPage.module.css'

const METRICS = [
  { label: 'Revenue', value: '$12,450' },
  { label: 'Users', value: '1,234' },
  { label: 'Orders', value: '89' },
  { label: 'Conversion', value: '4.2%' },
]

interface ActivityItem {
  id: string
  icon: IconName
  title: string
  description: string
  timestamp: string
}

const ACTIVITY_FEED: ActivityItem[] = [
  { id: 'a1', icon: 'user-plus', title: 'New user registered', description: 'emma.wilson@example.com signed up', timestamp: '2m ago' },
  { id: 'a2', icon: 'shopping-cart', title: 'Order #1042 placed', description: '3 items totaling $89.99', timestamp: '18m ago' },
  { id: 'a3', icon: 'credit-card', title: 'Payment received', description: '$249.00 from Acme Corp', timestamp: '1h ago' },
  { id: 'a4', icon: 'triangle-exclamation-point', title: 'Inventory low', description: 'Widget Pro has 3 units remaining', timestamp: '2h ago' },
  { id: 'a5', icon: 'package', title: 'Order #1039 shipped', description: 'Tracking number sent to the customer', timestamp: '4h ago' },
]

const DATE_RANGE_OPTIONS = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
]

const SECTIONS = [
  {
    title: 'Top products',
    viewAllLabel: 'View all',
    note: 'Product performance breakdown will appear here. Connect your data source to populate this section.',
  },
  {
    title: 'Customer insights',
    viewAllLabel: 'Details',
    note: 'Customer demographics and behavior analytics. Integrate your analytics provider to see real data.',
  },
]

export function DashboardPage() {
  const [selectedRange, setSelectedRange] = useState('7d')

  return (
    <div className={styles.screen} data-testid="dashboard-screen">
      <Text as="h1" size="xxl" weight="bold" className={styles.title}>
        Dashboard
      </Text>

      <div className={styles.dateRange}>
        <ToggleGroup
          type="single"
          variant="outline"
          value={selectedRange}
          onValueChange={(value) => {
            if (value) setSelectedRange(value)
          }}
          aria-label="Date range"
        >
          {DATE_RANGE_OPTIONS.map(option => (
            <ToggleGroupItem key={option.value} value={option.value}>
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className={styles.metricsRail}>
        {METRICS.map(metric => (
          <StatCard
            key={metric.label}
            label={metric.label}
            value={metric.value}
            className={styles.metricCard}
          />
        ))}
      </div>

      <Text size="sm" tone="dim" className={styles.metricsNote}>
        Sample figures. Connect your data source to show real ones.
      </Text>

      <div className={styles.sections}>
        {SECTIONS.map(section => (
          <section key={section.title} className={styles.section}>
            <div className={styles.sectionHeader}>
              <Text as="h2" size="lg" weight="bold">
                {section.title}
              </Text>
              <Button
                preset="link"
                size="sm"
                onClick={() => {}}
                aria-label={`${section.viewAllLabel}, ${section.title}`}
              >
                {section.viewAllLabel}
              </Button>
            </div>
            <div className={styles.placeholder}>
              <Text size="base" tone="dim">{section.note}</Text>
            </div>
          </section>
        ))}
      </div>

      <div className={styles.activity}>
        <div className={styles.activityHeader}>
          <Text as="h2" size="lg" weight="bold">
            Recent activity
          </Text>
        </div>
        <ItemGroup>
          {ACTIVITY_FEED.map(item => (
            <Item key={item.id}>
              <ItemMedia className={styles.activityIcon}>
                <Icon name={item.icon} size={16} />
              </ItemMedia>
              <ItemContent>
                <ItemTitle className={styles.rowTitle}>{item.title}</ItemTitle>
                <ItemDescription>{item.description}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <ItemDescription>{item.timestamp}</ItemDescription>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      </div>
    </div>
  )
}
