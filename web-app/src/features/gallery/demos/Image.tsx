import type { CSSProperties, ReactNode } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import portrait from '@/assets/media/portrait.jpg?url'
import square from '@/assets/media/square.jpg?url'
import { Text } from '@mrmeg/web-ui'
import { Image, type ImageFit } from '@mrmeg/web-ui/kit/Image'

import { Stage } from '../Stage'

/** A data URL that is not a picture: the error state without a request that fails on the network. */
const BROKEN = 'data:image/jpeg;base64,bm90IGFuIGltYWdl'
/** The sample hash from the blurhash project, which has a bright top and a dark bottom. */
const BLURHASH = 'L6PZfSi_.AyE_3t7t7R**0o#DgR4'
/** Sample landscape ThumbHash from Evan Wallace's reference corpus. */
const THUMBHASH = 'thumbhash:/3OcRJYB4d3h/iIeHeEh3eIhw+j2w'
const IMAGE_FITS: ImageFit[] = ['cover', 'contain', 'fill', 'none', 'scale-down']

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
      <Text as="figcaption" semantic="caption">
        {caption}
      </Text>
    </figure>
  )
}

export default function ImageDemo() {
  return (
    <Stage minHeight={0}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', width: '100%' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 'var(--space-sm)' }}>
          {IMAGE_FITS.map(fit => (
            <Captioned key={fit} caption={fit}>
              <Image source={landscape} alt="" fit={fit} radius="sm" style={{ width: 52, height: 52 }} />
            </Captioned>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)', width: '100%' }}>
          {(['top', 'bottom'] as const).map(position => (
            <Captioned key={position} caption={`position="${position}"`} style={{ flex: '1 1 200px' }}>
              <Image source={landscape} alt="" aspectRatio="3:1" position={position} radius="sm" />
            </Captioned>
          ))}
        </div>

        <Captioned caption='aspectRatio="16:9" maxHeight={200}' style={{ width: '100%' }}>
          <Image source={landscape} alt="Color bars" aspectRatio="16:9" maxHeight={200} radius="md" />
        </Captioned>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-end', gap: 'var(--space-md)' }}>
          <Captioned caption='aspectRatio="auto"'>
            <div style={{ width: 72 }}>
              <Image source={portrait} alt="" aspectRatio="auto" radius="sm" />
            </div>
          </Captioned>
          <Captioned caption="blurhash placeholder">
            <Image source={square} alt="" placeholder={BLURHASH} transition={800} radius="sm" style={{ width: 72, height: 72 }} />
          </Captioned>
          <Captioned caption="thumbhash placeholder">
            <Image source={landscape} alt="" placeholder={THUMBHASH} transition={800} radius="sm" style={{ width: 72, height: 72 }} />
          </Captioned>
          <Captioned caption="error state">
            <Image source={BROKEN} alt="" radius="sm" style={{ width: 72, height: 72 }} />
          </Captioned>
        </div>
      </div>
    </Stage>
  )
}
