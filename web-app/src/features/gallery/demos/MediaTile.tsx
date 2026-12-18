import { useCallback, useState } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import portrait from '@/assets/media/portrait.jpg?url'
import square from '@/assets/media/square.jpg?url'
import { Button, Text } from '~/kit'
import { MediaTile } from '~/kit/MediaTile'

import { Example } from '../Example'

export default function MediaTileDemo() {
  const [selected, setSelected] = useState(true)
  const [visible, setVisible] = useState(true)
  const [opened, setOpened] = useState<string | null>(null)
  const toggle = useCallback(() => setSelected(value => !value), [])
  const hide = useCallback(() => setVisible(false), [])
  const open = useCallback((id: string) => setOpened(id), [])

  return (
    <>
      <Example title="Select, delete and open" description="The checkbox and delete chips sit in 44px corner targets. Here the delete only hides the tile; nothing is stored.">
        {visible
          ? (
              <MediaTile
                id="square.jpg"
                kind="image"
                source={square}
                size={160}
                title="square.jpg"
                subtitle="1024 × 1024"
                selected={selected}
                onPress={open}
                onToggleSelect={toggle}
                onDelete={hide}
              />
            )
          : <Button preset="outline" size="sm" onClick={() => setVisible(true)}>Restore</Button>}
        <MediaTile id="portrait.mp4" kind="video" source={portrait} size={160} title="portrait.mp4" subtitle="0:10" onPress={open} />
      </Example>
      <Text semantic="caption" aria-live="polite">{opened === null ? 'Nothing opened yet' : `Opened ${opened}`}</Text>

      <Example title="Without a picture" description="A tile with no source draws an icon on the muted surface: the kind's own, or the one you pass.">
        <MediaTile id="video" kind="video" size={120} title="No poster" />
        <MediaTile id="image" kind="image" size={120} title="No preview" />
        <MediaTile id="file" kind="file" size={120} title="notes.pdf" fallbackIcon="file" />
      </Example>

      <Example title="Disabled" description="While a delete is in flight, the tile's controls stop taking presses.">
        <MediaTile id="landscape.jpg" kind="image" source={landscape} size={120} title="landscape.jpg" selected onToggleSelect={toggle} onDelete={hide} disabled />
      </Example>
    </>
  )
}
