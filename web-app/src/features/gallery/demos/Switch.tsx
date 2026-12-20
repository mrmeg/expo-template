import { useId, useState } from 'react'

import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@mrmeg/web-ui'
import { Switch, type SwitchProps } from '@mrmeg/web-ui/kit/Switch'

import { Example } from '../Example'

function LiveSwitch({ initial, ...rest }: { initial: boolean } & Omit<SwitchProps, 'checked' | 'onCheckedChange'>) {
  const [checked, setChecked] = useState(initial)
  return <Switch checked={checked} onCheckedChange={setChecked} {...rest} />
}

/** Saving takes a moment: the thumb spins until the change lands. */
function SavingSwitch() {
  const [checked, setChecked] = useState(false)
  const [saving, setSaving] = useState(false)
  return (
    <Switch
      aria-label="Sync over cellular"
      checked={checked}
      loading={saving}
      onCheckedChange={(next) => {
        setSaving(true)
        setTimeout(() => {
          setChecked(next)
          setSaving(false)
        }, 1200)
      }}
    />
  )
}

function SettingsRows() {
  const id = useId()
  const [push, setPush] = useState(true)
  const [digest, setDigest] = useState(false)
  return (
    <ItemGroup title="Notifications">
      <Item>
        <ItemContent>
          <ItemTitle id={`${id}-push`}>Push notifications</ItemTitle>
          <ItemDescription>Replies and mentions</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Switch aria-labelledby={`${id}-push`} checked={push} onCheckedChange={setPush} />
        </ItemActions>
      </Item>
      <Item>
        <ItemContent>
          <ItemTitle id={`${id}-digest`}>Weekly email digest</ItemTitle>
        </ItemContent>
        <ItemActions>
          <Switch aria-labelledby={`${id}-digest`} checked={digest} onCheckedChange={setDigest} />
        </ItemActions>
      </Item>
      <Item>
        <ItemContent>
          <ItemTitle id={`${id}-sms`}>Text messages</ItemTitle>
          <ItemDescription>Add a phone number to turn these on</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Switch aria-labelledby={`${id}-sms`} disabled />
        </ItemActions>
      </Item>
    </ItemGroup>
  )
}

export default function SwitchDemo() {
  return (
    <>
      <Example title="States" description="The on-track is primary. A disabled switch keeps its state and dims.">
        <LiveSwitch initial aria-label="On" />
        <LiveSwitch initial={false} aria-label="Off" />
        <Switch aria-label="Disabled, on" checked disabled />
        <Switch aria-label="Disabled, off" checked={false} disabled />
      </Example>
      <Example title="In a settings row" description="The row's title names the switch through aria-labelledby." layout="column">
        <SettingsRows />
      </Example>
      <Example title="Labels in the track" description="Text inside the track is a third of its height, so give it a taller track. The ios variant draws none.">
        <LiveSwitch initial aria-label="Wi-Fi" labelOn="On" labelOff="Off" size={{ width: 60, height: 30 }} thumbSize={26} />
        <LiveSwitch initial={false} aria-label="Bluetooth" labelOn="On" labelOff="Off" size={{ width: 60, height: 30 }} thumbSize={26} />
        <LiveSwitch initial aria-label="Airplane mode" variant="ios" labelOn="On" labelOff="Off" size={{ width: 60, height: 30 }} thumbSize={26} />
      </Example>
      <Example title="Track sizes" description="The default is 44 by 24 with a 20px thumb.">
        <LiveSwitch initial aria-label="Small" size={{ width: 36, height: 20 }} thumbSize={16} />
        <LiveSwitch initial aria-label="Default" />
        <LiveSwitch initial aria-label="Large" size={{ width: 52, height: 30 }} thumbSize={26} />
      </Example>
      <Example title="Loading" description="Press it: the thumb spins while the change saves.">
        <SavingSwitch />
      </Example>
    </>
  )
}
