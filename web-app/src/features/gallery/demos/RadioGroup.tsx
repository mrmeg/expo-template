import { useId, useState } from 'react'

import { Button, Label, Text } from '@mrmeg/web-ui'
import { RadioGroup, RadioGroupItem } from '@mrmeg/web-ui/kit/RadioGroup'

import { Example } from '../Example'

function Sizes() {
  return (
    <>
      {(['sm', 'md', 'lg'] as const).map(size => (
        <RadioGroup key={size} aria-label={`Size ${size}`} size={size} defaultValue="a" orientation="horizontal">
          <RadioGroupItem value="a" label={size} />
          <RadioGroupItem value="b" label="Other" />
        </RadioGroup>
      ))}
    </>
  )
}

/** A form that asks for a choice before it continues. */
function ShippingChoice() {
  const id = useId()
  const [speed, setSpeed] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const missing = submitted && speed === ''
  return (
    <form
      // The page shows its own error; the browser's bubble would point at a hidden input.
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-smd)', alignItems: 'flex-start' }}
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(true)
      }}
    >
      <Label id={`${id}-label`} required>Delivery speed</Label>
      <RadioGroup
        aria-labelledby={`${id}-label`}
        aria-describedby={missing ? `${id}-error` : undefined}
        required
        error={missing}
        value={speed}
        onValueChange={(value) => {
          setSpeed(value)
          setSubmitted(false)
        }}
      >
        <RadioGroupItem value="standard" label="Standard, 3 to 5 days" />
        <RadioGroupItem value="express" label="Express, next day" />
        <RadioGroupItem value="pickup" label="Pick up in store" disabled />
      </RadioGroup>
      {missing && (
        <Text id={`${id}-error`} size="sm" tone="destructive" role="alert">
          Choose a delivery speed
        </Text>
      )}
      <Button type="submit" size="sm">Continue</Button>
    </form>
  )
}

export default function RadioGroupDemo() {
  const [plan, setPlan] = useState('monthly')
  return (
    <>
      <Example title="Default" description="One tab stop for the group. Arrow keys move the selection.">
        <RadioGroup aria-label="Billing period" value={plan} onValueChange={setPlan}>
          <RadioGroupItem value="monthly" label="Monthly" />
          <RadioGroupItem value="yearly" label="Yearly" />
          <RadioGroupItem value="lifetime" label="Lifetime" />
        </RadioGroup>
      </Example>
      <Example title="Sizes" description="The circle is 16, 20 or 24px. A pointer always gets at least 24px to press.">
        <Sizes />
      </Example>
      <Example title="Horizontal">
        <RadioGroup aria-label="Units" defaultValue="metric" orientation="horizontal">
          <RadioGroupItem value="metric" label="Metric" />
          <RadioGroupItem value="imperial" label="Imperial" />
        </RadioGroup>
      </Example>
      <Example title="Disabled" description="A disabled group disables every item; one item can be disabled on its own.">
        <RadioGroup aria-label="Disabled group" defaultValue="one" disabled>
          <RadioGroupItem value="one" label="Selected" />
          <RadioGroupItem value="two" label="Not selected" />
        </RadioGroup>
      </Example>
      <Example title="Required, with an error" description="Continue without a choice to see the error state." layout="column">
        <ShippingChoice />
      </Example>
    </>
  )
}
