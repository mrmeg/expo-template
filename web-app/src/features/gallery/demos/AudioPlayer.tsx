import square from '@/assets/media/square.jpg?url'
import tone from '@/assets/media/tone.m4a?url'
import { AudioPlayer } from '~/kit/AudioPlayer'

import { Example } from '../Example'

/** A data URL that is not audio: the unavailable state without a request that fails on the network. */
const BROKEN = 'data:audio/mp4;base64,bm90IGF1ZGlv'

export default function AudioPlayerDemo() {
  return (
    <>
      <Example title="Compact" description="One row, for a voice note or an attachment. The time shows the length until playback starts." layout="column">
        <div style={{ maxWidth: 480 }}>
          <AudioPlayer source={tone} title="Tone" />
        </div>
        <div style={{ maxWidth: 480 }}>
          <AudioPlayer source={tone} title="Tone" showMute />
        </div>
      </Example>

      <Example title="Full" description="Artwork, a title and subtitle, the elapsed and remaining time, and a speed button." layout="column">
        <div style={{ maxWidth: 480 }}>
          <AudioPlayer variant="full" source={tone} title="tone.m4a" subtitle="Sample audio, 20 seconds" artwork={square} showMute />
        </div>
      </Example>

      <Example title="Unavailable" description="A source that fails to load, or none at all, disables the controls and says so." layout="column">
        <div style={{ maxWidth: 480 }}>
          <AudioPlayer variant="full" source={BROKEN} title="Missing file" subtitle="Broken source" />
        </div>
        <div style={{ maxWidth: 480 }}>
          <AudioPlayer source={null} title="No source" />
        </div>
      </Example>
    </>
  )
}
