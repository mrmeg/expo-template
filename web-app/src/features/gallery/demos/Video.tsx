import type { CSSProperties, ReactNode } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import landscapeClip from '@/assets/media/landscape.mp4?url'
import portraitClip from '@/assets/media/portrait.mp4?url'
import { Text } from '@mrmeg/web-ui'
import { Video } from '@mrmeg/web-ui/kit/Video'

import { Stage } from '../Stage'

/** A data URL that is not a video: the error state without a request that fails on the network. */
const BROKEN = 'data:video/mp4;base64,bm90IGEgdmlkZW8='

function Captioned({ caption, style, children }: { caption: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <figure
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--space-xxs)',
        margin: 0,
        minWidth: 0,
        ...style,
      }}
    >
      {children}
      <Text as="figcaption" semantic="caption" align="center">
        {caption}
      </Text>
    </figure>
  )
}

export default function VideoDemo() {
  return (
    <Stage minHeight={0} testID="component-detail-preview">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', width: '100%' }}>
        <Captioned caption='controls="custom", with a poster' style={{ width: '100%' }}>
          <Video
            source={landscapeClip}
            controls="custom"
            aspectRatio={{ width: 640, height: 360 }}
            poster={landscape}
            radius="md"
            title="Color bars"
          />
        </Captioned>

        <Captioned caption='controls="native"' style={{ width: '100%' }}>
          <Video
            source={landscapeClip}
            controls="native"
            aspectRatio={{ width: 640, height: 360 }}
            poster={landscape}
            radius="md"
            title="Color bars"
          />
        </Captioned>

        <Captioned caption='aspectRatio="9:16" maxHeight={320}' style={{ width: '100%' }}>
          <Video
            source={portraitClip}
            controls="custom"
            aspectRatio="9:16"
            maxHeight={320}
            preload="auto"
            radius="md"
            title="Portrait clip"
          />
        </Captioned>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 'var(--space-md)' }}>
          <Captioned caption='fit="cover", 1:1' style={{ width: 150 }}>
            <Video
              source={landscapeClip}
              controls="custom"
              fit="cover"
              aspectRatio={1}
              preload="auto"
              radius="md"
              title="Cropped to a square"
            />
          </Captioned>
          <Captioned caption="error state" style={{ width: 150 }}>
            <Video
              source={BROKEN}
              controls="custom"
              aspectRatio={1}
              radius="md"
              title="Missing clip"
            />
          </Captioned>
        </div>
      </div>
    </Stage>
  )
}
