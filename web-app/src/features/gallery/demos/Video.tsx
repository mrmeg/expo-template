import type { CSSProperties, ReactNode } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import landscapeClip from '@/assets/media/landscape.mp4?url'
import portraitClip from '@/assets/media/portrait.mp4?url'
import { Text } from '~/kit'
import { Video } from '~/kit/Video'

import { Example } from '../Example'

/** A data URL that is not a video: the error state without a request that fails on the network. */
const BROKEN = 'data:video/mp4;base64,bm90IGEgdmlkZW8='

function Captioned({ caption, style, children }: { caption: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <figure style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xxs)', margin: 0, minWidth: 0, ...style }}>
      {children}
      <Text as="figcaption" semantic="caption" family="mono" align="center">{caption}</Text>
    </figure>
  )
}

export default function VideoDemo() {
  return (
    <>
      <Example title="Custom controls" description="The kit's controls, the same in every browser. They fade 3 seconds into playback; focus the player for Space, the arrow keys, M and F." layout="column">
        <Captioned caption='controls="custom", with a poster'>
          <Video
            source={landscapeClip}
            controls="custom"
            aspectRatio={{ width: 640, height: 360 }}
            maxWidth={640}
            poster={landscape}
            radius="2xl"
            title="Color bars"
          />
        </Captioned>
      </Example>

      <Example title="Native controls" description="The browser's own controls, with its Picture in Picture and captions menus." layout="column">
        <Captioned caption='controls="native"'>
          <Video
            source={landscapeClip}
            controls="native"
            aspectRatio={{ width: 640, height: 360 }}
            maxWidth={640}
            poster={landscape}
            radius="2xl"
            title="Color bars"
          />
        </Captioned>
      </Example>

      <Example title="Portrait" description="Capped by its height and centered at its own width, not stretched across the column. A narrow frame stacks the scrubber above the buttons." layout="column">
        <Captioned caption='aspectRatio="9:16" maxHeight={360}'>
          <Video source={portraitClip} controls="custom" aspectRatio="9:16" maxHeight={360} radius="2xl" title="Portrait clip" />
        </Captioned>
      </Example>

      <Example title="Small frames and failure" description="A short frame shrinks or hides the center button. A clip that fails to load says so and offers a retry.">
        <Captioned caption='fit="cover", 1:1' style={{ width: 200 }}>
          <Video source={landscapeClip} controls="custom" fit="cover" aspectRatio={1} radius="lg" title="Cropped to a square" />
        </Captioned>
        <Captioned caption="error state" style={{ width: 200 }}>
          <Video source={BROKEN} controls="custom" aspectRatio={1} radius="lg" title="Missing clip" />
        </Captioned>
      </Example>

      <Example title="No controls" description="A muted loop, or a player you drive yourself through videoRef." layout="column">
        <Captioned caption='controls="none" autoPlay muted loop' style={{ width: 'min(100%, 320px)' }}>
          <Video source={landscapeClip} controls="none" aspectRatio="16:9" autoPlay muted loop radius="lg" title="Color bars, looping" />
        </Captioned>
      </Example>
    </>
  )
}
