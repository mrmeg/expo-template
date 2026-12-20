import { useCallback, useState } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import portrait from '@/assets/media/portrait.jpg?url'
import { Button } from '@mrmeg/web-ui'
import { MediaTile } from '@mrmeg/web-ui/kit/MediaTile'

import { Stage } from '../Stage'

export default function MediaTileDemo() {
  const [selected, setSelected] = useState(true)
  const [visible, setVisible] = useState(true)
  const [played, setPlayed] = useState(false)
  const toggle = useCallback(() => setSelected(value => !value), [])
  const hide = useCallback(() => setVisible(false), [])
  const play = useCallback(() => setPlayed(value => !value), [])

  return (
    <Stage minHeight={176} testID="component-detail-preview">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
        {visible
          ? (
              <MediaTile
                id="beach"
                kind="image"
                source={landscape}
                size={72}
                title="beach.jpg"
                subtitle="1.2 MB"
                selected={selected}
                onToggleSelect={toggle}
                onDelete={hide}
                deleteIcon="trash"
              />
            )
          : <Button preset="outline" size="sm" onClick={() => setVisible(true)}>Restore</Button>}
        <MediaTile
          id="clip"
          kind="video"
          source={portrait}
          size={72}
          title="clip.mp4"
          subtitle={played ? 'Playing' : '0:12'}
          onPress={play}
        />
      </div>
    </Stage>
  )
}
