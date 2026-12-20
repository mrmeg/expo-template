/**
 * The Home sample screen for `/looks/$id` (`client/showcase/looks/HomeSample.tsx`).
 */
import { useState } from 'react'

import { useLookDisplay, type SampleScreen } from '@/client/showcase/looks/context'

import {
  Avatar,
  Button,
  Icon,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  SegmentedControl,
  StatCard,
  Text,
  type IconName,
} from '@mrmeg/web-ui'

import styles from './HomeSample.module.css'
import {
  ActionButton,
  ListPanel,
  MockTabBar,
  SampleFrame,
  ScreenHeader,
  SectionLabel,
  StatTile,
  useGlassCardStyle,
} from './SampleParts'

const RANGES = ['Day', 'Week', 'Month'] as const
type Range = (typeof RANGES)[number]

const STATS: Record<Range, { users: string; usersChange: string; churn: string; churnChange: string }> = {
  Day: { users: '612', usersChange: '+2.1%', churn: '0.3', churnChange: '-0.1%' },
  Week: { users: '2,481', usersChange: '+8.2%', churn: '1.9', churnChange: '-0.4%' },
  Month: { users: '9,874', usersChange: '+12.4%', churn: '4.2', churnChange: '-0.9%' },
}

const UPCOMING: readonly { title: string; detail: string; icon: IconName }[] = [
  { title: 'Design review', detail: 'Tomorrow · 10:00', icon: 'calendar' },
  { title: 'Standup', detail: 'Daily · 09:30', icon: 'bell' },
  { title: 'Weekly report', detail: 'Updated 2h ago', icon: 'image' },
]

export function HomeSample({
  className,
  onNavigate,
}: {
  className?: string
  onNavigate?: (screen: SampleScreen) => void
}) {
  const display = useLookDisplay()
  const cardBlur = useGlassCardStyle()
  const [range, setRange] = useState<Range>('Week')
  const stats = STATS[range]
  const useTile = display.figure !== undefined

  return (
    <SampleFrame screen="home" className={className}>
      <ScreenHeader
        title="Overview"
        trailing={(
          <div className={styles.trailing}>
            <Button preset="ghost" size="sm" aria-label="Notifications" onClick={() => {}}>
              <Icon name="bell" size={20} />
            </Button>
            <Avatar name="Sam Rivera" size={32} />
          </div>
        )}
      />

      <div className={styles.body}>
        <div className={styles.gutter}>
          <SegmentedControl
            aria-label="Date range"
            values={[...RANGES]}
            value={range}
            onValueChange={value => setRange(value as Range)}
          />
        </div>

        <div className={styles.stats}>
          <div className={styles.stat} style={cardBlur}>
            {useTile
              ? <StatTile label="Active users" value={stats.users} change={{ value: stats.usersChange, direction: 'up' }} />
              : (
                  <StatCard
                    label="Active users"
                    value={stats.users}
                    change={{ value: stats.usersChange, direction: 'up' }}
                  />
                )}
          </div>
          <div className={styles.stat} style={cardBlur}>
            {useTile
              ? <StatTile label="Churn" value={stats.churn} unit="%" change={{ value: stats.churnChange.replace('-', '−'), direction: 'down' }} />
              : (
                  <StatCard
                    label="Churn"
                    value={stats.churn}
                    unit="%"
                    change={{ value: stats.churnChange.replace('-', '−'), direction: 'down' }}
                  />
                )}
          </div>
        </div>

        <div className={styles.sampleNote}>
          <Text semantic="caption" tone="dim" data-testid="home-sample-figures-note">
            Sample figures, not live data
          </Text>
        </div>

        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <SectionLabel>Upcoming</SectionLabel>
            <Button preset="link" size="sm" aria-label="See all upcoming" onClick={() => {}}>
              See all
            </Button>
          </div>
          <ListPanel>
            <ItemGroup>
              {UPCOMING.map(row => (
                <Item key={row.title} onClick={() => {}} aria-label={`${row.title}, ${row.detail}`}>
                  <ItemMedia className={styles.rowIcon}>
                    <Icon name={row.icon} size={18} />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{row.title}</ItemTitle>
                    <ItemDescription>{row.detail}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <ItemChevron />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          </ListPanel>
        </div>

        <div className={styles.gutter}>
          <ActionButton text="New entry" fullWidth onClick={() => {}} />
        </div>
      </div>

      <div className={styles.spacer} />
      <MockTabBar active="home" onNavigate={onNavigate} />
    </SampleFrame>
  )
}
