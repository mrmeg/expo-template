import { useState } from 'react'

import { Button, notify, Text, TextInput } from '@mrmeg/web-ui'
import { Popover } from '@mrmeg/web-ui/kit/Popover'

import { Example } from '../Example'

function StorageDetails() {
  return (
    <Popover>
      <Popover.Trigger asChild>
        <Button preset="outline">Storage details</Button>
      </Popover.Trigger>
      <Popover.Content style={{ width: 280 }}>
        <Popover.Header>
          <Text semantic="label">Sample storage</Text>
        </Popover.Header>
        <Popover.Body>
          <Text size="base" tone="dim">Sample figures: 2 of 10 GB used across three sample projects.</Text>
        </Popover.Body>
      </Popover.Content>
    </Popover>
  )
}

function RenameForm() {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button preset="outline" leftIcon="pencil">Rename</Button>
      </Popover.Trigger>
      <Popover.Content align="start" style={{ width: 300 }}>
        <Popover.Header>
          <Text semantic="label">Rename project</Text>
        </Popover.Header>
        <form
          id="rename-project"
          onSubmit={event => {
            event.preventDefault()
            setOpen(false)
            notify.success('Sample project renamed')
          }}
        >
          <Popover.Body>
            <TextInput label="Name" defaultValue="Sample project" autoComplete="off" />
          </Popover.Body>
        </form>
        <Popover.Footer>
          <Popover.Close asChild>
            <Button preset="ghost" size="sm">Cancel</Button>
          </Popover.Close>
          <Button size="sm" type="submit" form="rename-project">Save name</Button>
        </Popover.Footer>
      </Popover.Content>
    </Popover>
  )
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const

export default function PopoverDemo() {
  return (
    <>
      <Example
        title="Details"
        description="A press opens it; Escape, a press outside or the trigger closes it. The header names it to assistive tech."
      >
        <StorageDetails />
      </Example>
      <Example title="With a form" description="Focus moves to the field. Enter saves; Escape goes back to the trigger.">
        <RenameForm />
      </Example>
      <Example title="Sides" description="A preference: it flips when there is no room.">
        {SIDES.map(side => (
          <Popover key={side}>
            <Popover.Trigger asChild>
              <Button preset="outline" size="sm">{side[0]!.toUpperCase() + side.slice(1)}</Button>
            </Popover.Trigger>
            <Popover.Content side={side} aria-label={`Opens to the ${side}`}>
              <Popover.Body>
                <Text size="base">Opens to the {side}.</Text>
              </Popover.Body>
            </Popover.Content>
          </Popover>
        ))}
      </Example>
    </>
  )
}
