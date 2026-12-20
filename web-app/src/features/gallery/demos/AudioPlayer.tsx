import square from '@/assets/media/square.jpg?url'
import tone from '@/assets/media/tone.m4a?url'
import { Text } from '@mrmeg/web-ui'
import { AudioPlayer } from '@mrmeg/web-ui/kit/AudioPlayer'

import { Stage } from '../Stage'

/** A data URL that is not audio: the unavailable state without a request that fails on the network. */
const BROKEN = 'data:audio/mp4;base64,bm90IGF1ZGlv'

export default function AudioPlayerDemo() {
  return (
    <Stage layout="start" minHeight={0} testID="component-detail-preview">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', width: '100%' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xxs)' }}>
          <AudioPlayer source={tone} title="Tone" />
          <Text semantic="caption">compact</Text>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xxs)' }}>
          <AudioPlayer
            variant="full"
            source={tone}
            title="Morning tone"
            subtitle="Template sounds"
            artwork={square}
            showMute
          />
          <Text semantic="caption">full: artwork, title, subtitle, speed</Text>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xxs)' }}>
          <AudioPlayer
            variant="full"
            source={BROKEN}
            title="Missing episode"
            subtitle="Broken source"
          />
          <Text semantic="caption">full, source that fails to load</Text>
        </div>
      </div>
    </Stage>
  )
}
