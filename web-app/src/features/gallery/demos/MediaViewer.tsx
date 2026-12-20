import { useCallback, useState } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import landscapeClip from '@/assets/media/landscape.mp4?url'
import portrait from '@/assets/media/portrait.jpg?url'
import portraitClip from '@/assets/media/portrait.mp4?url'
import { Icon, Text } from '@mrmeg/web-ui'
import { Image } from '@mrmeg/web-ui/kit/Image'
import { MediaViewer, type MediaViewerItem } from '@mrmeg/web-ui/kit/MediaViewer'

import { Stage } from '../Stage'

const VIEWER_ITEMS: MediaViewerItem[] = [
  { type: 'image', key: 'landscape', source: landscape, alt: 'Color bars, landscape', title: 'landscape.jpg' },
  { type: 'video', key: 'landscape-video', source: landscapeClip, poster: landscape, title: 'landscape.mp4' },
  { type: 'video', key: 'portrait-video', source: portraitClip, poster: portrait, title: 'portrait.mp4' },
]

export default function MediaViewerDemo() {
  const [open, setOpen] = useState<number | null>(null)
  const close = useCallback(() => setOpen(null), [])

  return (
    <Stage minHeight={176} testID="component-detail-preview">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-md)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 'var(--space-sm)' }}>
          {VIEWER_ITEMS.map((item, index) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setOpen(index)}
              aria-label={`Open ${item.title}`}
              data-testid={`viewer-thumb-${item.key}`}
              style={{
                position: 'relative',
                padding: 0,
                border: 0,
                background: 'transparent',
                cursor: 'pointer',
                borderRadius: 'var(--radius-md)',
                overflow: 'hidden',
                width: 88,
                height: 88,
              }}
            >
              <Image
                source={item.type === 'image' ? item.source : (item.poster ?? null)}
                alt=""
                fit="cover"
                radius="md"
                style={{ width: 88, height: 88 }}
              />
              {item.type === 'video' && (
                <span
                  aria-hidden
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                  }}
                >
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 'var(--radius-full)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'rgba(0, 0, 0, 0.45)',
                      color: '#ffffff',
                    }}
                  >
                    <Icon name="play" size={14} />
                  </span>
                </span>
              )}
            </button>
          ))}
        </div>
        <Text semantic="caption" align="center">
          Tap one to open the viewer, then swipe, pinch or press ← →
        </Text>
      </div>
      <MediaViewer items={VIEWER_ITEMS} visible={open !== null} initialIndex={open ?? 0} onClose={close} />
    </Stage>
  )
}
