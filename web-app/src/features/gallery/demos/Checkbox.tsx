import { useState } from 'react'

import { Button, Checkbox, Text } from '@mrmeg/web-ui'

import { Example } from '../Example'

const SAMPLE_LISTS = ['Product updates', 'Tips and tutorials', 'Event invitations'] as const

/** "Select all" reads mixed while some, not all, are checked. */
function SelectAll() {
  const [chosen, setChosen] = useState<string[]>(['Product updates'])
  const all = chosen.length === SAMPLE_LISTS.length
  const some = chosen.length > 0 && !all
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <Checkbox
        label="All newsletters"
        checked={some ? 'indeterminate' : all}
        onCheckedChange={() => setChosen(all ? [] : [...SAMPLE_LISTS])}
      />
      <div style={{ display: 'flex', flexDirection: 'column', paddingInlineStart: 'var(--space-lg)' }}>
        {SAMPLE_LISTS.map(list => (
          <Checkbox
            key={list}
            label={list}
            checked={chosen.includes(list)}
            onCheckedChange={checked => setChosen(current => (checked ? [...current, list] : current.filter(item => item !== list)))}
          />
        ))}
      </div>
    </div>
  )
}

/** Terms that must be accepted: the error shows only after a press. */
function Terms() {
  const [accepted, setAccepted] = useState(false)
  const [tried, setTried] = useState(false)
  const missing = tried && !accepted
  return (
    <form
      // The page shows its own error; the browser's bubble would point at a hidden input.
      noValidate
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--space-sm)' }}
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
      }}
    >
      <Checkbox
        label="I agree to the sample terms"
        description="Required to create an account."
        required
        error={missing}
        checked={accepted}
        onCheckedChange={setAccepted}
      />
      {missing && (
        <Text size="sm" tone="destructive" role="alert">
          Agree to the terms to continue
        </Text>
      )}
      {tried && accepted && (
        <Text size="sm" tone="success" role="status">
          Thanks, that is all this sample needs
        </Text>
      )}
      <Button type="submit" size="sm">Create account</Button>
    </form>
  )
}

export default function CheckboxDemo() {
  const [checked, setChecked] = useState(true)
  const [mixed, setMixed] = useState<boolean | 'indeterminate'>('indeterminate')
  return (
    <>
      <Example title="States" description="Checked, unchecked and mixed. A mixed box reads as mixed and checks when pressed.">
        <Checkbox aria-label="Checked" checked={checked} onCheckedChange={setChecked} />
        <Checkbox aria-label="Unchecked" defaultChecked={false} />
        <Checkbox aria-label="Mixed" checked={mixed} onCheckedChange={setMixed} />
        <Checkbox aria-label="Disabled, checked" checked disabled />
        <Checkbox aria-label="Disabled" disabled />
        <Checkbox aria-label="Invalid" error />
      </Example>
      <Example title="Sizes" description="16, 20 and 24px boxes.">
        <Checkbox aria-label="Small" size="sm" defaultChecked />
        <Checkbox aria-label="Medium" size="md" defaultChecked />
        <Checkbox aria-label="Large" size="lg" defaultChecked />
      </Example>
      <Example title="With a label and description" description="The text toggles the box too." layout="column">
        <Checkbox label="Remember this device" description="Stay signed in on this browser." defaultChecked />
        <Checkbox label="Share usage data" disabled />
      </Example>
      <Example title="Select all" layout="column">
        <SelectAll />
      </Example>
      <Example title="Required" description="Press Create account without checking the box." layout="column">
        <Terms />
      </Example>
    </>
  )
}
