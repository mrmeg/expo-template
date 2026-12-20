import { Link } from '@tanstack/react-router'

import { StatCard } from '@mrmeg/web-ui/kit/StatCard'

import { Example } from '../Example'

const GRID = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
  gap: 'var(--space-md)',
} as const

export default function StatCardDemo() {
  return (
    <>
      <Example title="Label and value" description="Sample figures, not live data. Without a change line, a tile is a label and a value." layout="column">
        <div style={GRID}>
          <StatCard label="Open orders" value="14" unit="to ship" />
          <StatCard label="Drafts" value={3} />
        </div>
      </Example>

      <Example title="With a change" description="Sample figures. Pass a change only for a real, measured comparison." layout="column">
        <div style={GRID}>
          <StatCard label="Revenue" value="48.2" unit="k" change={{ value: '+12.5%', direction: 'up' }} />
          <StatCard label="Churn" value="1.9" unit="%" change={{ value: '-0.3%', direction: 'down' }} />
          <StatCard label="Tickets" value={27} change={{ value: 'Same as last week', direction: 'neutral' }} />
        </div>
      </Example>

      <Example title="With an icon" description="Sample figures. An icon only when it encodes a category, such as a currency." layout="column">
        <div style={GRID}>
          <StatCard label="Balance" value="1,240" unit="USD" icon="dollar-sign" />
          <StatCard label="Card spend" value="310" unit="USD" icon="credit-card" />
        </div>
      </Example>

      <Example title="Narrow" description="Sample figures. In a narrow tile the unit wraps under the value." layout="column">
        <div style={{ width: 120 }}>
          <StatCard label="Open orders" value="14" unit="to ship" />
        </div>
      </Example>

      <Example title="Pressable" description="Sample figures. A tile that opens its list wraps a link; this one opens the card page." layout="column">
        <div style={GRID}>
          <StatCard asChild label="Open orders" value="14" unit="to ship">
            <Link to="/components/$id" params={{ id: 'Card' }} />
          </StatCard>
        </div>
      </Example>
    </>
  )
}
