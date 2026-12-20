import { useState } from 'react'

import { Toggle, ToggleIcon, type ToggleProps } from '@mrmeg/web-ui/kit/Toggle'

import { Example } from '../Example'

function LiveToggle({ initial = false, ...rest }: { initial?: boolean } & Omit<ToggleProps, 'pressed' | 'onPressedChange'>) {
  const [pressed, setPressed] = useState(initial)
  return <Toggle pressed={pressed} onPressedChange={setPressed} {...rest} />
}

/** Following a thread: the change saves before the toggle settles. */
function FollowToggle() {
  const [following, setFollowing] = useState(false)
  const [saving, setSaving] = useState(false)
  return (
    <Toggle
      variant="outline"
      pressed={following}
      loading={saving}
      onPressedChange={(next) => {
        setSaving(true)
        setTimeout(() => {
          setFollowing(next)
          setSaving(false)
        }, 1000)
      }}
    >
      <ToggleIcon name={following ? 'bell' : 'bell-off'} />
      {following ? 'Following' : 'Follow thread'}
    </Toggle>
  )
}

export default function ToggleDemo() {
  return (
    <>
      <Example title="Variants" description="The default variant tints when pressed; outline fills with primary. The first of each pair starts pressed.">
        <LiveToggle initial>Show archived</LiveToggle>
        <LiveToggle>Show archived</LiveToggle>
        <LiveToggle variant="outline" initial>Starred only</LiveToggle>
        <LiveToggle variant="outline">Starred only</LiveToggle>
      </Example>
      <Example title="Sizes" description="32, 36 and 40px tall.">
        <LiveToggle size="sm">Small</LiveToggle>
        <LiveToggle>Default</LiveToggle>
        <LiveToggle size="lg">Large</LiveToggle>
      </Example>
      <Example title="Icon only" description="Square, as wide as it is tall. Its aria-label names what it turns on.">
        <LiveToggle iconOnly size="sm" aria-label="Bold" initial><ToggleIcon name="letter-b" /></LiveToggle>
        <LiveToggle iconOnly aria-label="Italic"><ToggleIcon name="italic" /></LiveToggle>
        <LiveToggle iconOnly size="lg" aria-label="Underline"><ToggleIcon name="underline" /></LiveToggle>
      </Example>
      <Example title="Shapes">
        <LiveToggle initial>Rounded</LiveToggle>
        <LiveToggle shape="square" initial>Square</LiveToggle>
        <LiveToggle shape="circle" initial>Pill</LiveToggle>
        <LiveToggle shape="circle" iconOnly aria-label="Favorite"><ToggleIcon name="heart" /></LiveToggle>
      </Example>
      <Example title="Loading and disabled" description="Press Follow thread: the toggle spins while the change saves.">
        <FollowToggle />
        <Toggle disabled pressed>Pressed, disabled</Toggle>
        <Toggle disabled>Disabled</Toggle>
      </Example>
    </>
  )
}
