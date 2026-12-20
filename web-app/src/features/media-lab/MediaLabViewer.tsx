import { useCallback, useMemo, useState } from 'react'

import { Button, Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle, Text } from '@mrmeg/web-ui'
import { MediaViewer, type MediaViewerItem } from '@mrmeg/web-ui/kit/MediaViewer'

import { CORE_ASSETS } from './mediaFixtures'
import styles from './MediaLabViewer.module.css'
import type { LabEntry, SectionRendererProps } from './types'

const POSTERS: Record<string, string> = {
  'core-video-landscape': CORE_ASSETS.landscapeImg,
  'core-video-portrait': CORE_ASSETS.portraitImg,
}

const CHECKLIST: { id: string; label: string }[] = [
  { id: 'img-aspect-3x1', label: 'panorama 3:1' },
  { id: 'img-aspect-1x3', label: 'strip 1:3' },
  { id: 'img-aspect-21x9', label: 'ultrawide 21:9' },
  { id: 'img-size-48mp', label: '48 MP' },
  { id: 'img-orient-exif6', label: 'EXIF orientation 6' },
  { id: 'img-fmt-png-alpha', label: 'alpha PNG' },
  { id: 'img-fmt-gif-animated', label: 'animated GIF' },
  { id: 'vid-rotate-90', label: 'rotation-flagged video' },
  { id: 'remote-hls-apple-adv-ts', label: 'HLS with captions' },
  { id: 'src-404', label: 'a broken (404) image' },
]

const SCALE_CATEGORY = 'scale'
const BROKEN_IMAGE = 'data:image/jpeg;base64,bm90IGFuIGltYWdl'

export function toViewerItem(entry: LabEntry): MediaViewerItem | null {
  const { fixture, uri } = entry
  if (uri === null) return null
  if (fixture.kind === 'image') {
    return {
      type: 'image',
      key: fixture.id,
      source: fixture.intentionallyMissing ? BROKEN_IMAGE : uri,
      alt: fixture.label,
      title: fixture.label,
    }
  }
  if (fixture.kind === 'video') {
    return {
      type: 'video',
      key: fixture.id,
      source: uri,
      title: fixture.label,
      poster: POSTERS[fixture.id],
    }
  }
  return null
}

function toViewerItems(entries: LabEntry[]): MediaViewerItem[] {
  return entries.flatMap((entry) => {
    const item = toViewerItem(entry)
    return item ? [item] : []
  })
}

const isAvailable = (entry: LabEntry) => entry.availability === 'available'

export function presetSets(allEntries: LabEntry[]) {
  const available = allEntries.filter(isAvailable)
  const mixed = toViewerItems(
    available.filter(({ fixture }) => fixture.kind !== 'audio' && fixture.category !== SCALE_CATEGORY),
  )
  const scale = toViewerItems(available.filter(({ fixture }) => fixture.category === SCALE_CATEGORY))
  const landscape = available.find(({ fixture }) => fixture.id === 'core-landscape')
  const one = landscape ? toViewerItems([landscape]) : []
  const missing = CHECKLIST.filter(({ id }) => !mixed.some(item => item.key === id)).map(({ label }) => label)
  return { mixed, scale, one, missing }
}

interface OpenSet {
  items: MediaViewerItem[]
  visible: boolean
}

function SetRow({
  id,
  title,
  description,
  items,
  onOpen,
}: {
  id: string
  title: string
  description: string
  items: MediaViewerItem[]
  onOpen: (items: MediaViewerItem[]) => void
}) {
  return (
    <Item data-testid={`viewer-set-${id}`}>
      <ItemContent>
        <ItemTitle>{title}</ItemTitle>
        <ItemDescription data-testid={`viewer-set-${id}-count`}>
          {`${items.length} ${items.length === 1 ? 'item' : 'items'}`}
        </ItemDescription>
        <ItemDescription>{description}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button
          size="sm"
          disabled={items.length === 0}
          aria-label={`Open ${title}`}
          onClick={() => onOpen(items)}
          data-testid={`viewer-open-${id}`}
        >
          Open
        </Button>
      </ItemActions>
    </Item>
  )
}

export function ViewerSection({ allEntries, filtered }: SectionRendererProps) {
  const [session, setSession] = useState<OpenSet>({ items: [], visible: false })

  const sets = useMemo(() => presetSets(allEntries), [allEntries])
  const imageFilter = useMemo(() => toViewerItems(filtered.image), [filtered.image])
  const videoFilter = useMemo(() => toViewerItems(filtered.video), [filtered.video])

  const open = useCallback((items: MediaViewerItem[]) => setSession({ items, visible: true }), [])
  const close = useCallback(() => setSession(current => ({ ...current, visible: false })), [])

  return (
    <div className={styles.section} data-testid="viewer-section">
      <div className={styles.gutter}>
        <Text semantic="caption">
          Each set opens the viewer. On every surface, go through all three: zoom clamps at the panorama&apos;s and the strip&apos;s
          edges; double-tap at the corners of the 48 MP picture; a broken file shows its error state inside the page and
          paging carries on; a video page stops when you page away.
        </Text>
        {sets.missing.length > 0 && (
          <Text semantic="caption" data-testid="viewer-missing">
            {`Not in the mixed set (not generated or unreachable): ${sets.missing.join(', ')}`}
          </Text>
        )}
      </div>

      <div className={styles.groups}>
        <ItemGroup title="Sets" data-testid="viewer-sets">
          <SetRow
            id="mixed"
            title="All available images and videos (mixed)"
            description="Extreme aspects, 48 MP, EXIF orientation 6, alpha PNG, animated GIF, rotation-flagged video, HLS with captions, broken files."
            items={sets.mixed}
            onOpen={open}
          />
          <SetRow
            id="scale"
            title="The 60-thumbnail scale set"
            description="Paging performance and memory over many pages."
            items={sets.scale}
            onOpen={open}
          />
          <SetRow id="one" title="One item" description="No counter, no arrows." items={sets.one} onOpen={open} />
        </ItemGroup>

        <ItemGroup
          title="Current filter"
          footer="The Images and Video sections' chips, opened as a set."
          data-testid="viewer-filters"
        >
          <SetRow
            id="images-filter"
            title="Open the Images filter as a set"
            description="Narrow the Images section with its chips first."
            items={imageFilter}
            onOpen={open}
          />
          <SetRow
            id="video-filter"
            title="Open the Video filter as a set"
            description="Narrow the Video section with its chips first."
            items={videoFilter}
            onOpen={open}
          />
        </ItemGroup>
      </div>

      <MediaViewer items={session.items} visible={session.visible} onClose={close} />
    </div>
  )
}
