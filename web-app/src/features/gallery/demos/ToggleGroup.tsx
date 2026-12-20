import { useState } from 'react'

import { Text } from '@mrmeg/web-ui'
import { ToggleGroup, ToggleGroupIcon, ToggleGroupItem } from '@mrmeg/web-ui/kit/ToggleGroup'

import { Example } from '../Example'

const SAMPLE_FILTERS = [
  { value: 'all', label: 'All', count: 24 },
  { value: 'waiting', label: 'Waiting', count: 3 },
  { value: 'ready', label: 'Ready', count: 12 },
  { value: 'picked-up', label: 'Picked up', count: 9 },
] as const

function SingleChips() {
  const [filter, setFilter] = useState('ready')
  return (
    <ToggleGroup type="single" variant="chip" size="sm" aria-label="Order status" value={filter} onValueChange={setFilter}>
      {SAMPLE_FILTERS.map(item => (
        <ToggleGroupItem key={item.value} value={item.value} count={item.count}>
          {item.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function MultipleChips() {
  const [filters, setFilters] = useState(['waiting', 'ready'])
  return (
    <ToggleGroup type="multiple" variant="chip" size="sm" aria-label="Show orders" value={filters} onValueChange={setFilters}>
      {SAMPLE_FILTERS.slice(1).map(item => (
        <ToggleGroupItem key={item.value} value={item.value}>
          {item.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function Formatting() {
  const [marks, setMarks] = useState<string[]>(['bold'])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
      <ToggleGroup type="multiple" variant="outline" aria-label="Text formatting" value={marks} onValueChange={setMarks}>
        <ToggleGroupItem value="bold" aria-label="Bold"><ToggleGroupIcon name="letter-b" /></ToggleGroupItem>
        <ToggleGroupItem value="italic" aria-label="Italic"><ToggleGroupIcon name="italic" /></ToggleGroupItem>
        <ToggleGroupItem value="underline" aria-label="Underline"><ToggleGroupIcon name="underline" /></ToggleGroupItem>
      </ToggleGroup>
      <Text
        size="base"
        style={{
          fontWeight: marks.includes('bold') ? 600 : 400,
          fontStyle: marks.includes('italic') ? 'italic' : 'normal',
          textDecoration: marks.includes('underline') ? 'underline' : 'none',
        }}
      >
        Sample text that takes the marks.
      </Text>
    </div>
  )
}

export default function ToggleGroupDemo() {
  const [align, setAlign] = useState('left')
  return (
    <>
      <Example title="Default" description="A joined row. In single mode it is a radio group: pressing the selected item clears it.">
        <ToggleGroup type="single" aria-label="Alignment" value={align} onValueChange={setAlign}>
          <ToggleGroupItem value="left">Left</ToggleGroupItem>
          <ToggleGroupItem value="center">Center</ToggleGroupItem>
          <ToggleGroupItem value="right">Right</ToggleGroupItem>
        </ToggleGroup>
      </Example>
      <Example title="Outline" description="Pressed items fill with primary, and neighbours share an edge.">
        <ToggleGroup type="single" variant="outline" aria-label="Layout" defaultValue="grid">
          <ToggleGroupItem value="list">List</ToggleGroupItem>
          <ToggleGroupItem value="grid">Grid</ToggleGroupItem>
          <ToggleGroupItem value="map">Map</ToggleGroupItem>
        </ToggleGroup>
      </Example>
      <Example title="Chips" description="Separate chips that wrap, for filters. The counts are sample figures, drawn in tabular figures so they do not shift the label." layout="column">
        <SingleChips />
        <MultipleChips />
      </Example>
      <Example title="Sizes" layout="column">
        {(['sm', 'default', 'lg'] as const).map(size => (
          <ToggleGroup key={size} type="single" size={size} aria-label={`Size ${size}`} defaultValue="one">
            <ToggleGroupItem value="one">{size === 'sm' ? 'Small' : size === 'lg' ? 'Large' : 'Default'}</ToggleGroupItem>
            <ToggleGroupItem value="two">Second</ToggleGroupItem>
            <ToggleGroupItem value="three">Third</ToggleGroupItem>
          </ToggleGroup>
        ))}
      </Example>
      <Example title="Icons, several at once" description="With type multiple the group is a toolbar: each item is pressed or not on its own." layout="column">
        <Formatting />
      </Example>
      <Example title="Disabled" description="A disabled group disables every item; one item can be disabled on its own.">
        <ToggleGroup type="single" aria-label="Disabled group" defaultValue="a" disabled>
          <ToggleGroupItem value="a">Selected</ToggleGroupItem>
          <ToggleGroupItem value="b">Other</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="multiple" variant="chip" aria-label="One disabled item" defaultValue={['a']}>
          <ToggleGroupItem value="a">Active</ToggleGroupItem>
          <ToggleGroupItem value="b" disabled>Unavailable</ToggleGroupItem>
        </ToggleGroup>
      </Example>
    </>
  )
}
