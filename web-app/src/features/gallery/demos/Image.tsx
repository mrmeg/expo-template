import type { CSSProperties, ReactNode } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import portrait from '@/assets/media/portrait.jpg?url'
import square from '@/assets/media/square.jpg?url'
import alpha from '@/assets/media/alpha.png?url'
import { Text } from '~/kit'
import { Image } from '~/kit/Image'

import { Example } from '../Example'

/** A data URL that is not a picture: the error state without a request that fails on the network. */
const BROKEN = 'data:image/jpeg;base64,bm90IGFuIGltYWdl'

function Captioned({ caption, style, children }: { caption: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <figure style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-xxs)', margin: 0, ...style }}>
      {children}
      <Text as="figcaption" semantic="caption" family="mono">{caption}</Text>
    </figure>
  )
}

export default function ImageDemo() {
  return (
    <>
      <Example title="Aspect ratio" description="The frame takes the parent's width at the ratio you give, so the page holds its layout before the picture arrives.">
        <Captioned caption='aspectRatio="16:9" maxHeight={240} radius="2xl"' style={{ flex: 1 }}>
          <Image source={landscape} alt="Color bar test pattern" aspectRatio="16:9" maxHeight={240} radius="2xl" />
        </Captioned>
      </Example>

      <Example title="Fit" description="A 16:9 picture in square frames: the fit decides what shows.">
        {(['cover', 'contain', 'fill'] as const).map(fit => (
          <Captioned key={fit} caption={fit}>
            <Image source={landscape} alt="" fit={fit} radius="sm" style={{ width: 96, height: 96 }} />
          </Captioned>
        ))}
      </Example>

      <Example title="Position" description="Frames wider than 16:9 crop the top and bottom, where the bars differ.">
        {(['top', 'bottom'] as const).map(position => (
          <Captioned key={position} caption={`position="${position}"`} style={{ flex: '1 1 200px' }}>
            <Image source={landscape} alt="" aspectRatio="3:1" position={position} radius="sm" />
          </Captioned>
        ))}
      </Example>

      <Example title="Auto ratio and transparency" description={'"auto" starts square and takes the picture\'s own ratio once it loads. A transparent PNG shows the surface behind it.'}>
        <Captioned caption='aspectRatio="auto"'>
          <div style={{ width: 96 }}>
            <Image source={portrait} alt="" aspectRatio="auto" radius="sm" />
          </div>
        </Captioned>
        <Captioned caption="transparent PNG">
          <Image source={alpha} alt="" radius="sm" style={{ width: 96, height: 96 }} />
        </Captioned>
        <Captioned caption="radius 14">
          <Image source={square} alt="" fit="cover" radius="lg" style={{ width: 96, height: 96 }} />
        </Captioned>
      </Example>

      <Example title="Loading and failure" description="The frame paints the muted surface until the picture arrives. A picture that fails shows the image-off icon.">
        <Captioned caption="no source yet">
          <Image source={null} alt="" radius="sm" style={{ width: 96, height: 96 }} />
        </Captioned>
        <Captioned caption="error state">
          <Image source={BROKEN} alt="" radius="sm" style={{ width: 96, height: 96 }} />
        </Captioned>
        <Captioned caption="error, 40px">
          <Image source={BROKEN} alt="" radius="sm" style={{ width: 40, height: 40 }} />
        </Captioned>
      </Example>
    </>
  )
}
