import { useMemo } from 'react'

import { useKeySelection } from '@mrmeg/expo-ui/hooks/useKeySelection'

import landscape from '@/assets/media/landscape.jpg?url'
import portrait from '@/assets/media/portrait.jpg?url'
import square from '@/assets/media/square.jpg?url'
import { EmptyState } from '~/kit'
import { MediaGrid } from '~/kit/MediaGrid'
import { MediaTile } from '~/kit/MediaTile'

import { Example } from '../Example'

interface SampleItem {
  id: string
  title: string
  subtitle: string
  source: string
}

/** Six stand-ins for a library: the three bundled pictures, twice. */
const PICTURES = [
  { name: 'landscape', source: landscape, size: '1600 × 900' },
  { name: 'portrait', source: portrait, size: '900 × 1600' },
  { name: 'square', source: square, size: '1024 × 1024' },
]
const ITEMS: SampleItem[] = [...PICTURES, ...PICTURES].map(({ name, source, size }, index) => ({
  id: `${name}-${index + 1}`,
  title: `${name}-${index + 1}.jpg`,
  subtitle: size,
  source,
}))

export default function MediaGridDemo() {
  const keys = useMemo(() => ITEMS.map(item => item.id), [])
  const selection = useKeySelection(keys)

  return (
    <>
      <Example title="Columns that fit" description="As many columns as fit 160px tiles, never fewer than two. Resize the window: the grid reflows without a render." layout="column">
        <MediaGrid
          data={ITEMS}
          keyExtractor={item => item.id}
          renderTile={({ item }) => (
            <MediaTile
              id={item.id}
              kind="image"
              source={item.source}
              title={item.title}
              subtitle={item.subtitle}
              selected={selection.isSelected(item.id)}
              onPress={selection.toggle}
              onToggleSelect={selection.toggle}
            />
          )}
        />
      </Example>

      <Example title="Dense" description="A smaller minimum and tighter gaps, for a picker." layout="column">
        <MediaGrid
          data={ITEMS}
          keyExtractor={item => item.id}
          minTileWidth={72}
          gap={4}
          rowGap={4}
          maxWidth={480}
          renderTile={({ item }) => <MediaTile id={item.id} kind="image" source={item.source} accessibilityLabel={item.title} />}
        />
      </Example>

      <Example title="Empty" description="With no items the grid draws what you pass as empty." layout="column">
        <MediaGrid
          data={[] as SampleItem[]}
          keyExtractor={item => item.id}
          renderTile={({ item }) => <MediaTile id={item.id} kind="image" source={item.source} />}
          empty={<EmptyState icon="folder" title="No files yet" description="Upload a photo or a video to see it here." />}
        />
      </Example>
    </>
  )
}
