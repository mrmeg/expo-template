import { useState } from 'react'

import { Text } from '@mrmeg/web-ui'
import { SegmentedControl } from '@mrmeg/web-ui/kit/SegmentedControl'

import { Example } from '../Example'

const COLUMN = { width: 'min(100%, 320px)' }

const SAMPLE_TASKS = [
  { title: 'Sample task: draft the agenda', done: true },
  { title: 'Sample task: book the room', done: false },
  { title: 'Sample task: send the invite', done: false },
]

function FilteredList() {
  const [filter, setFilter] = useState('All')
  const shown = SAMPLE_TASKS.filter(task => filter === 'All' || (filter === 'Done') === task.done)
  return (
    <div style={{ ...COLUMN, display: 'flex', flexDirection: 'column', gap: 'var(--space-smd)' }}>
      <SegmentedControl aria-label="Show tasks" values={['All', 'Open', 'Done']} value={filter} onValueChange={setFilter} />
      <ul role="list" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
        {shown.map(task => (
          <li key={task.title}>
            <Text size="base">{task.title}</Text>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function SegmentedControlDemo() {
  const [range, setRange] = useState('Week')
  return (
    <>
      <Example title="Default" description="The selection is a raised segment on a muted track. Arrow keys move it.">
        <div style={COLUMN}>
          <SegmentedControl aria-label="Range" values={['Day', 'Week', 'Month']} value={range} onValueChange={setRange} />
        </div>
      </Example>
      <Example title="Sizes" description="Size md is 32px tall. Size lg is 44px, a full touch target." layout="column">
        <div style={COLUMN}>
          <SegmentedControl aria-label="Medium" values={['Day', 'Week', 'Month']} />
        </div>
        <div style={COLUMN}>
          <SegmentedControl aria-label="Large" size="lg" values={['Day', 'Week', 'Month']} />
        </div>
      </Example>
      <Example title="Sized by its labels" description="In a row, the track is as wide as its widest label times the count.">
        <SegmentedControl aria-label="View" values={['List', 'Board']} />
        <SegmentedControl aria-label="Sort" values={['Newest', 'Oldest', 'Name']} defaultValue="Name" />
      </Example>
      <Example title="Disabled, and nothing selected" description="A value that is not in values selects no segment." layout="column">
        <div style={COLUMN}>
          <SegmentedControl aria-label="Disabled" values={['Day', 'Week', 'Month']} defaultValue="Week" disabled />
        </div>
        <div style={COLUMN}>
          <SegmentedControl aria-label="No selection" values={['Day', 'Week', 'Month']} value="Year" />
        </div>
      </Example>
      <Example title="Filtering a list" description="Sample tasks, filtered by the control." layout="column">
        <FilteredList />
      </Example>
    </>
  )
}
