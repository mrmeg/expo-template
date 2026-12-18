import { useCallback, useState } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import landscapeClip from '@/assets/media/landscape.mp4?url'
import portrait from '@/assets/media/portrait.jpg?url'
import portraitClip from '@/assets/media/portrait.mp4?url'
import square from '@/assets/media/square.jpg?url'
import { Text } from '~/kit'
import { MediaTile } from '~/kit/MediaTile'
import { MediaViewer, type MediaViewerItem } from '~/kit/MediaViewer'

import { Example } from '../Example'

/** Pictures and clips together, so paging crosses between image and video. The same bundled files as the other media demos. */
const ITEMS: MediaViewerItem[] = [
  { type: 'image', key: 'landscape', source: landscape, alt: 'Color bar test pattern', title: 'landscape.jpg' },
  { type: 'video', key: 'landscape-video', source: landscapeClip, poster: landscape, title: 'landscape.mp4' },
  { type: 'image', key: 'square', source: square, alt: 'Fractal pattern in green, red and pastel colors', title: 'square.jpg' },
  { type: 'video', key: 'portrait-video', source: portraitClip, poster: portrait, title: 'portrait.mp4' },
  { type: 'image', key: 'portrait', source: portrait, alt: 'Vertical color bars crossed by a diagonal gradient line', title: 'portrait.jpg' },
]

export default function MediaViewerDemo() {
  const [open, setOpen] = useState<number | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const openAt = useCallback((key: string) => setOpen(ITEMS.findIndex(item => item.key === key)), [])

  return (
    <>
      <Example title="Open at the one pressed" description="Page with the arrows, a sideways swipe or the edge buttons. Double-click or Ctrl and the wheel zoom a picture; Esc leaves zoom, then closes.">
        {ITEMS.map(item => (
          <MediaTile
            key={item.key}
            id={item.key}
            kind={item.type}
            source={item.type === 'image' ? item.source : item.poster}
            size={96}
            accessibilityLabel={item.title}
            onPress={openAt}
          />
        ))}
      </Example>
      <Text semantic="caption">Focus returns to the tile that opened the viewer when it closes.</Text>
      <MediaViewer items={ITEMS} visible={open !== null} initialIndex={open ?? 0} onClose={close} />
    </>
  )
}
