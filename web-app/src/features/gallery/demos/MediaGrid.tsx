import { useMemo } from 'react'

import { useKeySelection } from '@mrmeg/expo-ui/hooks/useKeySelection'

import landscape from '@/assets/media/landscape.jpg?url'
import portrait from '@/assets/media/portrait.jpg?url'
import square from '@/assets/media/square.jpg?url'
import { MediaGrid } from '@mrmeg/web-ui/kit/MediaGrid'
import { MediaTile } from '@mrmeg/web-ui/kit/MediaTile'

import { Stage } from '../Stage'

interface SampleItem {
  id: string
  title: string
  subtitle: string
  source: string
}

const PICTURES = [
  { name: 'landscape', source: landscape },
  { name: 'portrait', source: portrait },
  { name: 'square', source: square },
]
const ITEMS: SampleItem[] = [...PICTURES, ...PICTURES].map(({ name, source }, index) => ({
  id: `${name}-${index}`,
  title: `${name}-${index + 1}.jpg`,
  subtitle: '240 KB',
  source,
}))

export default function MediaGridDemo() {
  const keys = useMemo(() => ITEMS.map(item => item.id), [])
  const selection = useKeySelection(keys)

  return (
    <Stage layout="start" minHeight={176} testID="component-detail-preview">
      <MediaGrid
        data={ITEMS}
        keyExtractor={item => item.id}
        minTileWidth={56}
        gap={4}
        rowGap={4}
        renderTile={({ item }) => (
          <MediaTile
            id={item.id}
            kind="image"
            source={item.source}
            accessibilityLabel={item.title}
            selected={selection.isSelected(item.id)}
            onPress={selection.toggle}
          />
        )}
      />
    </Stage>
  )
}
