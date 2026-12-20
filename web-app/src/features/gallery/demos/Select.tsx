import { useState } from 'react'

import { Text } from '@mrmeg/web-ui'
import { Select, SelectGroup, SelectItem, SelectLabel, SelectSeparator } from '@mrmeg/web-ui/kit/Select'

import { Example } from '../Example'

const FIELD = { width: 'min(100%, 280px)' }

function Reminder() {
  const [reminder, setReminder] = useState('10m')
  return (
    <div style={{ ...FIELD, display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
      <Select
        label="Remind me"
        helperText="Reminders arrive as a notification."
        value={reminder}
        onValueChange={setReminder}
      >
        <SelectItem value="none" label="Never" />
        <SelectSeparator />
        <SelectItem value="0m" label="At the start time" />
        <SelectItem value="10m" label="10 minutes before" />
        <SelectItem value="1h" label="1 hour before" />
        <SelectItem value="1d" label="1 day before" />
      </Select>
      <Text size="sm" tone="dim">
        Value:
        {' '}
        <Text as="span" size="sm" family="mono">{reminder}</Text>
      </Text>
    </div>
  )
}

export default function SelectDemo() {
  return (
    <>
      <Example title="Sizes" description="32, 36 and 40px tall, like the text field sizes.">
        {(['sm', 'md', 'lg'] as const).map(size => (
          <div key={size} style={{ width: 160 }}>
            <Select aria-label={`Size ${size}`} size={size} placeholder={size === 'sm' ? 'Small' : size === 'md' ? 'Medium' : 'Large'}>
              <SelectItem value="a" label="Option A" />
              <SelectItem value="b" label="Option B" />
            </Select>
          </div>
        ))}
      </Example>
      <Example title="Label, helper and error" description="Wired like TextInput: the label opens the list and the helper or error describes the trigger." layout="column">
        <div style={FIELD}>
          <Select label="Plan" placeholder="Pick a plan" helperText="You can change plans at any time." required>
            <SelectItem value="starter" label="Starter" />
            <SelectItem value="team" label="Team" />
            <SelectItem value="enterprise" label="Enterprise" disabled />
          </Select>
        </div>
        <div style={FIELD}>
          <Select label="Country" placeholder="Choose a country" errorText="Choose the country on your billing address">
            <SelectItem value="ca" label="Canada" />
            <SelectItem value="mx" label="Mexico" />
            <SelectItem value="us" label="United States" />
          </Select>
        </div>
        <div style={FIELD}>
          <Select label="Workspace" defaultValue="sample" disabled>
            <SelectItem value="sample" label="Sample workspace" />
          </Select>
        </div>
      </Example>
      <Example title="Groups" description="A label over each group and a line between them. Type a letter to jump to an item." layout="column">
        <div style={FIELD}>
          <Select label="Time zone" defaultValue="europe-berlin">
            <SelectGroup>
              <SelectLabel>Americas</SelectLabel>
              <SelectItem value="america-new-york" label="New York" />
              <SelectItem value="america-chicago" label="Chicago" />
              <SelectItem value="america-los-angeles" label="Los Angeles" />
            </SelectGroup>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>Europe</SelectLabel>
              <SelectItem value="europe-london" label="London" />
              <SelectItem value="europe-berlin" label="Berlin" />
              <SelectItem value="europe-madrid" label="Madrid" />
            </SelectGroup>
          </Select>
        </div>
      </Example>
      <Example title="In a form" description="A controlled field with a default choice." layout="column">
        <Reminder />
      </Example>
    </>
  )
}
