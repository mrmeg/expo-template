import { memo, useMemo, type ReactNode } from 'react'

import { Card, CardDescription, CardHeader, CardTitle, Text } from '@mrmeg/web-ui'
import { Image, type ImageFit, type ImageRadius } from '@mrmeg/web-ui/kit/Image'

import type { MediaFixture } from './mediaFixtures'
import styles from './MediaLabImages.module.css'
import type { ImagePosition, ImageSizing, LabEntry, SectionRendererProps, SourceKindEntry } from './types'

const FALLBACK_RATIO = 4 / 3
const MAX_HEIGHT = 160
const ROTATED_BY_EXIF = new Set(['img-orient-exif6'])
/** Data URI that is not an image: exercises the error state without emitting a 404 console error. */
const BROKEN_IMAGE = 'data:image/jpeg;base64,bm90IGFuIGltYWdl'

function naturalRatio(fixture: MediaFixture): number {
  const { width, height } = fixture
  if (!width || !height) return FALLBACK_RATIO
  return ROTATED_BY_EXIF.has(fixture.id) ? height / width : width / height
}

function describeSize(fixture: MediaFixture): string {
  if (fixture.expectError) return 'expects the error state'
  if (!fixture.width || !fixture.height) return 'no intrinsic size'
  return ROTATED_BY_EXIF.has(fixture.id)
    ? `${fixture.width}×${fixture.height} stored, shown ${fixture.height}×${fixture.width}`
    : `${fixture.width}×${fixture.height}`
}

interface FrameOptions {
  fit: ImageFit
  position: ImagePosition
  sizing: ImageSizing
  capped: boolean
  radius: ImageRadius
}

interface ImageTileProps extends FrameOptions {
  fixture: MediaFixture
  uri: string | null
}

const ImageTile = memo(function ImageTile({ fixture, uri, fit, position, sizing, capped, radius }: ImageTileProps) {
  const maxHeight = capped ? MAX_HEIGHT : undefined
  const renderSource = fixture.intentionallyMissing ? BROKEN_IMAGE : uri
  const shared = { source: renderSource, alt: fixture.label, fit, position, radius, 'data-testid': `image-${fixture.id}` } as const

  let frame: ReactNode
  if (sizing === 'ratio') {
    frame = <Image {...shared} aspectRatio={naturalRatio(fixture)} maxHeight={maxHeight} />
  } else if (sizing === 'auto') {
    frame = <Image {...shared} aspectRatio="auto" fallbackAspectRatio={1} maxHeight={maxHeight} />
  } else if (sizing === 'fill') {
    frame = (
      <div className={styles.box}>
        <Image {...shared} fill />
      </div>
    )
  } else {
    frame = <Image {...shared} className={styles.styled} maxHeight={maxHeight} />
  }

  return (
    <div className={styles.tile} data-testid={`image-tile-${fixture.id}`}>
      <Card>
        <CardHeader>
          <CardTitle>{fixture.label}</CardTitle>
          <CardDescription>{describeSize(fixture)}</CardDescription>
        </CardHeader>
        <div className={styles.tileMedia}>{frame}</div>
      </Card>
    </div>
  )
})

const RESPONSIVE_IDS = ['img-responsive-400', 'img-responsive-800', 'img-responsive-1600'] as const

function ResponsiveTile({ entries, options }: { entries: LabEntry[]; options: FrameOptions }) {
  const sources = useMemo(() => {
    const found = RESPONSIVE_IDS.map(id => entries.find(entry => entry.fixture.id === id))
    if (found.some(entry => !entry || typeof entry.uri !== 'string')) return null
    return (found as LabEntry[]).map(entry => ({
      uri: entry.uri as string,
      width: entry.fixture.width,
      height: entry.fixture.height,
    }))
  }, [entries])

  if (!sources) return null
  const { fit, position, sizing, capped, radius } = options
  const maxHeight = capped ? MAX_HEIGHT : undefined
  const shared = {
    source: sources,
    alt: 'Responsive source array',
    fit,
    position,
    radius,
    'data-testid': 'image-responsive-array',
  } as const

  return (
    <div className={styles.tile} data-testid="image-tile-responsive-array">
      <Card>
        <CardHeader>
          <CardTitle>Responsive source array</CardTitle>
          <CardDescription>400, 800 and 1600 wide, tinted 0, 120 and 240 degrees: the hue says which was picked</CardDescription>
        </CardHeader>
        <div className={styles.tileMedia}>
          {sizing === 'fill'
            ? (
                <div className={styles.box}>
                  <Image {...shared} fill />
                </div>
              )
            : sizing === 'style'
              ? <Image {...shared} className={styles.styled} maxHeight={maxHeight} />
              : (
                  <Image
                    {...shared}
                    aspectRatio={sizing === 'auto' ? 'auto' : 16 / 9}
                    fallbackAspectRatio={16 / 9}
                    maxHeight={maxHeight}
                  />
                )}
        </div>
      </Card>
    </div>
  )
}

function ScaleStrip({ entries, options }: { entries: LabEntry[]; options: FrameOptions }) {
  const { fit, position, radius } = options

  return (
    <div className={styles.gutter} data-testid="image-scale">
      <Text as="h3" semantic="subheading">List scale</Text>
      <Text semantic="caption">
        {`${entries.length} thumbnails in a horizontal scrolling strip. Scroll sideways.`}
      </Text>
      <div className={styles.scaleStrip} data-testid="scale-grid">
        {entries.map(item => (
          <Image
            key={item.fixture.id}
            source={item.uri}
            alt={item.fixture.label}
            fit={fit}
            position={position}
            radius={radius}
            className={styles.scaleCell}
            data-testid={`scale-image-${item.fixture.id}`}
          />
        ))}
      </div>
    </div>
  )
}

function SourceKindTiles({
  sourceKinds,
  options,
  publicAvailable,
}: {
  sourceKinds: SourceKindEntry[]
  options: FrameOptions
  publicAvailable: boolean
}) {
  const { fit, position, radius } = options

  return (
    <div className={styles.gutter} data-testid="image-source-kinds">
      <Text as="h3" semantic="subheading">Source kinds</Text>
      <div className={styles.kinds}>
        {sourceKinds.map((kind) => {
          const unavailablePublic = kind.id === 'public' && !publicAvailable
          return (
            <div key={kind.id} className={styles.kind} data-testid={`image-source-${kind.id}`}>
              <Card>
                <div className={styles.kindBody}>
                  {kind.uri === null || unavailablePublic
                    ? (
                        <div className={styles.kindEmpty}>
                          <Text semantic="caption">{unavailablePublic ? 'not generated' : 'no origin'}</Text>
                        </div>
                      )
                    : (
                        <Image
                          source={kind.uri}
                          alt={kind.label}
                          fit={fit}
                          position={position}
                          radius={radius}
                          aspectRatio={4 / 3}
                          data-testid={`source-image-${kind.id}`}
                        />
                      )}
                  <Text semantic="caption">{kind.label}</Text>
                </div>
              </Card>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function ImageSection({ entries, allEntries, playground, sourceKinds }: SectionRendererProps) {
  const options = useMemo<FrameOptions>(
    () => ({
      fit: playground.imageFit,
      position: playground.imagePosition,
      sizing: playground.imageSizing,
      capped: playground.maxHeight,
      radius: playground.radius,
    }),
    [playground.imageFit, playground.imagePosition, playground.imageSizing, playground.maxHeight, playground.radius],
  )

  const tiles = useMemo(() => entries.filter(entry => entry.fixture.category !== 'scale'), [entries])
  const scale = useMemo(() => entries.filter(entry => entry.fixture.category === 'scale'), [entries])
  const publicAvailable = useMemo(
    () => allEntries.find(entry => entry.fixture.id === 'img-aspect-4x3')?.availability === 'available',
    [allEntries],
  )

  return (
    <div className={styles.section} data-testid="image-section">
      {entries.length === 0 && (
        <div className={styles.gutter}>
          <Text semantic="caption" data-testid="image-empty">
            No image fixtures to render. Run `bun run media:fixtures` for the generated set.
          </Text>
        </div>
      )}

      {tiles.length > 0 && (
        <div className={styles.grid} data-testid="image-grid">
          {tiles.map(entry => (
            <ImageTile key={entry.fixture.id} fixture={entry.fixture} uri={entry.uri} {...options} />
          ))}
          <ResponsiveTile entries={entries} options={options} />
        </div>
      )}

      {scale.length > 0 && <ScaleStrip entries={scale} options={options} />}

      <SourceKindTiles sourceKinds={sourceKinds} options={options} publicAvailable={publicAvailable} />
    </div>
  )
}
