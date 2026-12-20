import { memo, useCallback, useState } from 'react'

import { formatMediaTime } from '@/packages/ui/src/lib/mediaTime'

import { Button, Card, CardDescription, CardHeader, CardTitle, Text } from '@mrmeg/web-ui'
import { AudioPlayer } from '@mrmeg/web-ui/kit/AudioPlayer'

import { CORE_ASSETS, type MediaFixture } from './mediaFixtures'
import styles from './MediaLabAudio.module.css'
import type { AudioVariant, SectionRendererProps } from './types'

const TILE_NOTES: Record<string, string> = {
  'aud-meta-id3-cover':
    "The artwork is the artwork prop (square.jpg). The cover embedded in the file's ID3 tag is not read by AudioPlayer.",
  'remote-live-mp3-bbc': 'A live stream has no duration: expect Live in place of the time and a disabled scrubber.',
  'aud-dur-1h05': 'Expect h:mm:ss in both readouts, and a far seek to land where the thumb is dropped.',
  'aud-fmt-mp3-vbr': 'Duration and a far seek must land correctly even without a VBR header.',
  'aud-fmt-mp3-cbr': 'Duration and a far seek must land correctly.',
  'aud-fmt-webm-opus': "Chrome's recorder output, and the format most likely to fail on iOS: play it there.",
  'aud-fmt-ogg-opus': 'Safari and iOS support for Ogg Opus is the thing to check.',
  'aud-dur-1s5': 'A voice note: check it in the Compact variant.',
}

function describeAudio(fixture: MediaFixture): string {
  const parts: string[] = [`${fixture.tier} · ${fixture.category}`]
  if (fixture.durationSec !== undefined) parts.push(formatMediaTime(fixture.durationSec, fixture.durationSec))
  if (fixture.expectError) parts.push('expects the error state')
  return parts.join(' · ')
}

interface AudioTileProps {
  fixture: MediaFixture
  uri: string | null
  variant: AudioVariant
  loop: boolean
}

const AudioTile = memo(function AudioTile({ fixture, uri, variant, loop }: AudioTileProps) {
  const gated = fixture.tier === 'remote'
  const [loaded, setLoaded] = useState(!gated)
  const [error, setError] = useState<string | null>(null)
  const onError = useCallback((message: string) => setError(message), [])
  const note = TILE_NOTES[fixture.id]

  return (
    <div className={styles.tile} data-testid={`audio-tile-${fixture.id}`}>
      <Card>
        <CardHeader>
          <CardTitle>{fixture.label}</CardTitle>
          <CardDescription>{describeAudio(fixture)}</CardDescription>
        </CardHeader>
        <div className={styles.tileMedia}>
          {loaded
            ? (
                <div data-testid={`audio-${fixture.id}`}>
                  <AudioPlayer
                    source={uri}
                    variant={variant}
                    title={fixture.label}
                    subtitle={describeAudio(fixture)}
                    artwork={CORE_ASSETS.squareImg}
                    showMute
                    loop={loop}
                    onError={onError}
                  />
                </div>
              )
            : (
                <div className={styles.loadRow}>
                  <Button
                    preset="outline"
                    size="sm"
                    onClick={() => setLoaded(true)}
                    data-testid={`audio-load-${fixture.id}`}
                  >
                    Load stream
                  </Button>
                </div>
              )}
          {note && (
            <Text semantic="caption" data-testid={`audio-note-${fixture.id}`}>
              {note}
            </Text>
          )}
          {fixture.expectError && (
            <Text
              semantic="caption"
              className={error ? styles.reached : undefined}
              data-testid={`audio-outcome-${fixture.id}`}
            >
              {error ? `Reached the error state: ${error}` : 'Expects the error state: none reported yet'}
            </Text>
          )}
        </div>
      </Card>
    </div>
  )
})

export function AudioSection({ entries, playground }: SectionRendererProps) {
  if (entries.length === 0) {
    return (
      <div className={styles.gutter}>
        <Text semantic="caption" data-testid="audio-empty">
          No audio fixtures to render. Run `bun run media:fixtures` for the generated set.
        </Text>
      </div>
    )
  }

  return (
    <div className={styles.grid} data-testid="audio-grid">
      {entries.map(entry => (
        <AudioTile
          key={entry.fixture.id}
          fixture={entry.fixture}
          uri={entry.uri}
          variant={playground.audioVariant}
          loop={playground.loop}
        />
      ))}
    </div>
  )
}
