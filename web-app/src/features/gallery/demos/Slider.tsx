import { useId, useState } from 'react'

import { Icon, Label, Text } from '@mrmeg/web-ui'
import { Slider } from '@mrmeg/web-ui/kit/Slider'

import { Example } from '../Example'

const COLUMN = { width: 'min(100%, 320px)' }

function Volume() {
  const id = useId()
  const [volume, setVolume] = useState(60)
  return (
    <div style={{ ...COLUMN, display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
      <Label id={`${id}-label`}>Volume</Label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', color: 'var(--c-muted-foreground)' }}>
        <Icon name="volume-x" size={18} />
        <Slider aria-labelledby={`${id}-label`} value={volume} onValueChange={setVolume} />
        <Icon name="volume-2" size={18} />
      </div>
      <Text size="sm" tone="dim">{volume === 0 ? 'Muted' : `${volume}%`}</Text>
    </div>
  )
}

export default function SliderDemo() {
  const [value, setValue] = useState(40)
  return (
    <>
      <Example title="Default" description="The fill and the thumb are the accent. Arrow keys move one step, Page Up and Page Down move further.">
        <div style={COLUMN}>
          <Slider aria-label="Default" value={value} onValueChange={setValue} showValue />
        </div>
      </Example>
      <Example title="Sizes" description="The thumb is 16px at sm and 20px at md. The track stays 4px.">
        <div style={COLUMN}>
          <Slider aria-label="Small" size="sm" defaultValue={30} />
        </div>
        <div style={COLUMN}>
          <Slider aria-label="Medium" defaultValue={70} />
        </div>
      </Example>
      <Example title="Steps" description="With a step of 25, the value snaps to five stops.">
        <div style={COLUMN}>
          <Slider aria-label="Quality" step={25} defaultValue={50} showValue />
        </div>
      </Example>
      <Example title="Disabled">
        <div style={COLUMN}>
          <Slider aria-label="Disabled" defaultValue={55} disabled />
        </div>
      </Example>
      <Example title="With a label" description="A Label names the slider through aria-labelledby." layout="column">
        <Volume />
      </Example>
    </>
  )
}
