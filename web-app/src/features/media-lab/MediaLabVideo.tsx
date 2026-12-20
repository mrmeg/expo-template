import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { Badge, Card, CardDescription, CardHeader, CardTitle, IconButton, Text } from '@mrmeg/web-ui'
import { Image } from '@mrmeg/web-ui/kit/Image'
import { Video } from '@mrmeg/web-ui/kit/Video'

import { CORE_ASSETS, type MediaFixture } from './mediaFixtures'
import styles from './MediaLabVideo.module.css'
import type { RadiusKey, SectionRendererProps, VideoControlsMode, VideoFit } from './types'

const POSTERS: Record<string, string> = {
  'core-video-landscape': CORE_ASSETS.landscapeImg,
  'core-video-portrait': CORE_ASSETS.portraitImg,
}

const FALLBACK_RATIO = 16 / 9
const MAX_HEIGHT = 160
const ROTATED = new Set(['vid-rotate-90'])

function declaredRatio(fixture: MediaFixture): number {
  const { width, height } = fixture
  if (!width || !height) return FALLBACK_RATIO
  return ROTATED.has(fixture.id) ? height / width : width / height
}

function formatLength(seconds: number): string {
  if (seconds < 60 && !Number.isInteger(seconds)) return `${seconds} s`
  const whole = Math.round(seconds)
  const h = Math.floor(whole / 3600)
  const m = Math.floor((whole % 3600) / 60)
  const ss = String(whole % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

function describe(fixture: MediaFixture): string {
  const parts: string[] = [fixture.tier]
  if (fixture.expectError) parts.push('expects the error state')
  if (fixture.width && fixture.height) {
    parts.push(
      ROTATED.has(fixture.id)
        ? `${fixture.width}×${fixture.height} stored, must show ${fixture.height}×${fixture.width}`
        : `${fixture.width}×${fixture.height}`,
    )
  }
  if (fixture.durationSec !== undefined) parts.push(formatLength(fixture.durationSec))
  return parts.join(' · ')
}

interface PlayerOptions {
  controls: VideoControlsMode
  fit: VideoFit
  autoplayMuted: boolean
  loop: boolean
  poster: boolean
  radius: RadiusKey
  capped: boolean
}

interface VideoTileProps extends PlayerOptions {
  fixture: MediaFixture
  uri: string | null
  active: boolean
  onActivate: (id: string) => void
}

const VideoTile = memo(function VideoTile({
  fixture,
  uri,
  active,
  onActivate,
  controls,
  fit,
  autoplayMuted,
  loop,
  poster,
  radius,
  capped,
}: VideoTileProps) {
  const activeRef = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState<{ width: number; height: number } | null>(null)

  const activate = useCallback(() => onActivate(fixture.id), [onActivate, fixture.id])

  useEffect(() => {
    if (!active) return
    const node = activeRef.current
    if (node === null) return
    const measure = () => {
      const rect = node.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setFrame({ width: Math.round(rect.width), height: Math.round(rect.height) })
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [active])

  const posterSource = poster ? (POSTERS[fixture.id] ?? CORE_ASSETS.landscapeImg) : undefined

  return (
    <div className={styles.tile} data-testid={`video-tile-${fixture.id}`}>
      <Card>
        <CardHeader>
          <CardTitle>{fixture.label}</CardTitle>
          <CardDescription>{describe(fixture)}</CardDescription>
        </CardHeader>
        <div className={styles.tileMedia}>
          {active && uri !== null
            ? (
                <div ref={activeRef} data-testid={`video-active-${fixture.id}`}>
                  <Video
                    key={`${controls}:${autoplayMuted}:${loop}`}
                    source={uri}
                    controls={controls}
                    fit={fit}
                    aspectRatio="auto"
                    maxHeight={capped ? MAX_HEIGHT : undefined}
                    radius={radius}
                    poster={posterSource}
                    autoPlay={autoplayMuted}
                    muted={autoplayMuted}
                    loop={loop}
                    title={fixture.label}
                    data-testid={`video-${fixture.id}`}
                  />
                </div>
              )
            : (
                <div
                  className={styles.placeholder}
                  style={{ aspectRatio: String(declaredRatio(fixture)), maxHeight: capped ? MAX_HEIGHT : undefined }}
                  data-testid={`video-placeholder-${fixture.id}`}
                >
                  {posterSource !== undefined && <Image source={posterSource} alt="" fill fit={fit} />}
                  <IconButton
                    icon="play"
                    preset="secondary"
                    size="lg"
                    className={styles.playButton}
                    label={`Load ${fixture.label}`}
                    onClick={activate}
                    data-testid={`video-load-${fixture.id}`}
                  />
                </div>
              )}
          <div className={styles.status}>
            {fixture.expectError && <Badge variant="secondary" text="expects error" />}
            <Text semantic="caption" data-testid={`video-frame-${fixture.id}`}>
              {active && frame
                ? `Frame ${frame.width}×${frame.height} (${frame.height > frame.width ? 'portrait' : frame.height === frame.width ? 'square' : 'landscape'})`
                : fixture.note ?? 'Tap to mount a player'}
            </Text>
          </div>
        </div>
      </Card>
    </div>
  )
})

export function VideoSection({ entries, playground }: SectionRendererProps) {
  const [activeId, setActiveId] = useState<string | null>(null)

  const options = useMemo<PlayerOptions>(
    () => ({
      controls: playground.videoControls,
      fit: playground.videoFit,
      autoplayMuted: playground.autoplayMuted,
      loop: playground.loop,
      poster: playground.poster,
      radius: playground.radius,
      capped: playground.maxHeight,
    }),
    [
      playground.videoControls,
      playground.videoFit,
      playground.autoplayMuted,
      playground.loop,
      playground.poster,
      playground.radius,
      playground.maxHeight,
    ],
  )

  return (
    <div className={styles.section} data-testid="video-section">
      <div className={styles.gutter}>
        <Text semantic="caption">
          One player at a time: tap a tile to mount it. Tiles draw at aspectRatio=&quot;auto&quot;, so the frame shows what the video reported.
        </Text>
      </div>

      {entries.length === 0
        ? (
            <div className={styles.gutter}>
              <Text semantic="caption" data-testid="video-empty">
                No video fixtures to render. Run `bun run media:fixtures` for the generated set.
              </Text>
            </div>
          )
        : (
            <div className={styles.grid} data-testid="video-grid">
              {entries.map(entry => (
                <VideoTile
                  key={entry.fixture.id}
                  fixture={entry.fixture}
                  uri={entry.uri}
                  active={activeId === entry.fixture.id}
                  onActivate={setActiveId}
                  {...options}
                />
              ))}
            </div>
          )}
    </div>
  )
}
