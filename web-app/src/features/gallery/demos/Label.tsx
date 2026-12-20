import { useId } from 'react'

import { Checkbox, Label } from '@mrmeg/web-ui'
import { Select, SelectItem } from '@mrmeg/web-ui/kit/Select'

import { Example } from '../Example'

/** A standalone label pointing at a field the kit does not label itself. */
function NotesField() {
  const id = useId()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)', width: 'min(100%, 360px)' }}>
      <Label htmlFor={id}>Notes for the team</Label>
      <textarea
        id={id}
        rows={3}
        placeholder="Optional"
        style={{
          padding: 'var(--space-sm)',
          border: '1px solid var(--c-input)',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--c-background)',
          font: 'inherit',
          fontSize: '1rem',
          resize: 'vertical',
        }}
      />
    </div>
  )
}

export default function LabelDemo() {
  const id = useId()
  return (
    <>
      <Example title="Default, required and disabled" description="The required prop adds the mark; the field itself carries required for assistive tech.">
        <Label>Full name</Label>
        <Label required>Email</Label>
        <Label disabled>Workspace</Label>
      </Example>
      <Example title="Pointing at a field" description="The htmlFor prop names the field and makes the label pressable." layout="column">
        <NotesField />
      </Example>
      <Example title="Naming a group" description="A label over a control that has none of its own, linked with aria-labelledby." layout="column">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)', width: 'min(100%, 280px)' }}>
          <Label id={`${id}-frequency`}>Digest frequency</Label>
          <Select aria-labelledby={`${id}-frequency`} defaultValue="weekly">
            <SelectItem value="daily" label="Daily" />
            <SelectItem value="weekly" label="Weekly" />
            <SelectItem value="never" label="Never" />
          </Select>
        </div>
        <Checkbox label="Most fields take a label prop instead" description="TextInput, Select and Checkbox draw their own Label." defaultChecked />
      </Example>
    </>
  )
}
