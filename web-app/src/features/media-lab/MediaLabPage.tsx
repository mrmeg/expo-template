import { Link } from '@tanstack/react-router'
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
} from 'react'
import { useTranslation } from 'react-i18next'

import { ALL_CATEGORIES, type CategoryFilter } from '@/client/logic/showcase/filters'
import { setThemePreference, useThemePreference, type ThemePreference } from '@mrmeg/web-ui/ssr'
import { GalleryChips, type GalleryChip } from '~/features/blocks/GalleryChips'
import {
  Badge,
  cx,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  SectionHeader,
  SegmentedControl,
  Select,
  SelectItem,
  Switch,
  Text,
  type BadgeProps,
  type IconName,
} from '@mrmeg/web-ui'

import { probeMediaAvailability } from './availability'
import {
  FIXTURE_SURFACES,
  MEDIA_FIXTURES,
  resolveFixtureUri,
  type FixtureCategory,
  type FixtureTier,
  type MediaFixture,
  type Observed,
  type Surface,
} from './mediaFixtures'
import { AudioSection } from './MediaLabAudio'
import { ImageSection } from './MediaLabImages'
import styles from './MediaLabPage.module.css'
import { VideoSection } from './MediaLabVideo'
import { ViewerSection } from './MediaLabViewer'
import type {
  AudioVariant,
  Availability,
  ImageFit,
  ImagePosition,
  ImageSizing,
  LabEntry,
  PlaygroundState,
  ProbeResult,
  RadiusKey,
  SectionId,
  SectionRenderer,
  SourceKindEntry,
  VideoControlsMode,
  VideoFit,
  WidthPreset,
} from './types'

export const DEFAULT_PLAYGROUND: PlaygroundState = {
  imageFit: 'cover',
  imagePosition: 'center',
  imageSizing: 'ratio',
  maxHeight: false,
  radius: 'md',
  videoControls: 'native',
  videoFit: 'contain',
  autoplayMuted: false,
  loop: false,
  poster: true,
  audioVariant: 'compact',
  width: 'full',
}

const IMAGE_FITS: ImageFit[] = ['cover', 'contain', 'fill', 'none', 'scale-down']
const IMAGE_POSITIONS: ImagePosition[] = ['center', 'top', 'bottom', 'left', 'right']

type Choice<T> = { value: T; label: string }

const SIZING_CHOICES: Choice<ImageSizing>[] = [
  { value: 'ratio', label: 'Ratio' },
  { value: 'auto', label: 'Auto' },
  { value: 'fill', label: 'Fill' },
  { value: 'style', label: 'Style' },
]
const RADIUS_CHOICES: Choice<RadiusKey>[] = [
  { value: 'none', label: 'None' },
  { value: 'sm', label: 'SM' },
  { value: 'md', label: 'MD' },
  { value: 'lg', label: 'LG' },
]
const CONTROLS_CHOICES: Choice<VideoControlsMode>[] = [
  { value: 'native', label: 'Native' },
  { value: 'custom', label: 'Custom' },
  { value: 'none', label: 'None' },
]
const VIDEO_FIT_CHOICES: Choice<VideoFit>[] = [
  { value: 'contain', label: 'Contain' },
  { value: 'cover', label: 'Cover' },
  { value: 'fill', label: 'Fill' },
]
const VARIANT_CHOICES: Choice<AudioVariant>[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'full', label: 'Full' },
]
const WIDTH_CHOICES: Choice<WidthPreset>[] = [
  { value: 'full', label: 'Full' },
  { value: 375, label: '375' },
  { value: 768, label: '768' },
  { value: 1280, label: '1280' },
]
const THEME_CHOICES: Choice<ThemePreference>[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

type PlaygroundAction = {
  [K in keyof PlaygroundState]: { key: K; value: PlaygroundState[K] }
}[keyof PlaygroundState]

function playgroundReducer(state: PlaygroundState, action: PlaygroundAction): PlaygroundState {
  return state[action.key] === action.value ? state : { ...state, [action.key]: action.value }
}

interface AvailabilityLook {
  label: string
  icon: IconName
  toneClass: string
}

const AVAILABILITY_LOOKS: Record<Availability, AvailabilityLook> = {
  checking: { label: 'checking', icon: 'clock', toneClass: styles.toneMuted },
  available: { label: 'available', icon: 'circle-check-big', toneClass: styles.toneSuccess },
  'not-generated': { label: 'not generated', icon: 'download', toneClass: styles.toneWarning },
  unreachable: { label: 'unreachable', icon: 'cloud-off', toneClass: styles.toneDestructive },
  'no-origin': { label: 'no origin', icon: 'circle-question-mark', toneClass: styles.toneMuted },
}

const GENERATE_HINT = 'run `bun run media:fixtures`'

function baseAvailability(fixture: MediaFixture): Availability {
  if (fixture.tier === 'core' || fixture.intentionallyMissing) return 'available'
  return 'checking'
}

function useProbedAvailability(): Record<string, ProbeResult> {
  const [probed, setProbed] = useState<Record<string, ProbeResult>>({})

  useEffect(() => {
    let cancelled = false
    void probeMediaAvailability()
      .then((results) => {
        if (!cancelled) setProbed(results)
      })
      .catch(() => {
        // Leave entries in their fallback state if the server probe fails.
      })
    return () => {
      cancelled = true
    }
  }, [])

  return probed
}

const renderers: Partial<Record<SectionId, SectionRenderer>> = {
  image: ImageSection,
  video: VideoSection,
  audio: AudioSection,
  viewer: ViewerSection,
}

interface SectionDef {
  id: SectionId
  title: string
  description: string
  include: (fixture: MediaFixture) => boolean
}

const SECTIONS: SectionDef[] = [
  {
    id: 'image',
    title: 'Images',
    description: 'Aspect and size, formats, orientation, color, responsive sources, list scale and broken files.',
    include: fixture => fixture.kind === 'image',
  },
  {
    id: 'video',
    title: 'Video',
    description: 'Aspect, rotation, tracks, duration, codecs, containers, streams, live and captions.',
    include: fixture => fixture.kind === 'video',
  },
  {
    id: 'audio',
    title: 'Audio',
    description: 'Formats, durations past an hour, channels, metadata, live and broken files.',
    include: fixture => fixture.kind === 'audio',
  },
  {
    id: 'viewer',
    title: 'Viewer',
    description: 'The images and videos a gallery viewer opens as a set. The 60-thumbnail scale set is its own preset.',
    include: fixture => fixture.kind !== 'audio' && fixture.category !== 'scale',
  },
]

const CATEGORY_LABELS: Record<FixtureCategory, string> = {
  aspect: 'Aspect',
  format: 'Format',
  codec: 'Codec',
  orientation: 'Orientation',
  color: 'Color',
  duration: 'Duration',
  tracks: 'Tracks',
  container: 'Container',
  stream: 'Stream',
  live: 'Live',
  captions: 'Captions',
  source: 'Source',
  scale: 'Scale',
  broken: 'Broken',
}

const TIER_LABELS: Record<FixtureTier, string> = { core: 'Core', generated: 'Generated', remote: 'Remote' }
const TIERS: FixtureTier[] = ['core', 'generated', 'remote']

const SURFACE_LABELS: Record<Surface, string> = {
  ios: 'iOS',
  android: 'Android',
  'web-chrome': 'Chrome',
  'web-safari': 'Safari',
  'web-firefox': 'Firefox',
}

const OBSERVED_VARIANTS: Record<Observed, BadgeProps['variant']> = {
  works: 'default',
  partial: 'secondary',
  fails: 'destructive',
  unverified: 'outline',
}

interface SectionFilter {
  category: CategoryFilter<FixtureCategory>
  tier: CategoryFilter<FixtureTier>
  errors: CategoryFilter<'errors'>
}

const NO_FILTER: SectionFilter = { category: ALL_CATEGORIES, tier: ALL_CATEGORIES, errors: ALL_CATEGORIES }

function applyFilter(entries: LabEntry[], filter: SectionFilter): LabEntry[] {
  return entries.filter(({ fixture }) => {
    if (filter.category !== ALL_CATEGORIES && fixture.category !== filter.category) return false
    if (filter.tier !== ALL_CATEGORIES && fixture.tier !== filter.tier) return false
    if (filter.errors !== ALL_CATEGORIES && !fixture.expectError) return false
    return true
  })
}

function countBy<T extends string>(entries: LabEntry[], pick: (fixture: MediaFixture) => T): Map<T, number> {
  const counts = new Map<T, number>()
  for (const { fixture } of entries) counts.set(pick(fixture), (counts.get(pick(fixture)) ?? 0) + 1)
  return counts
}

function chipsFor<T extends string>(
  entries: LabEntry[],
  order: readonly T[],
  labels: Record<T, string>,
  pick: (fixture: MediaFixture) => T,
  allLabel: string,
): GalleryChip<T>[] {
  const counts = countBy(entries, pick)
  return [
    { value: ALL_CATEGORIES, label: allLabel, count: entries.length },
    ...order
      .filter(value => (counts.get(value) ?? 0) > 0)
      .map(value => ({ value, label: labels[value], count: counts.get(value) })),
  ]
}

const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS) as FixtureCategory[]

function formatDuration(seconds: number): string {
  if (seconds < 60 && !Number.isInteger(seconds)) return `${seconds} s`
  const whole = Math.round(seconds)
  const h = Math.floor(whole / 3600)
  const m = Math.floor((whole % 3600) / 60)
  const s = whole % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

function describeFixture(fixture: MediaFixture): string {
  const parts: string[] = [`${fixture.kind} · ${fixture.tier} · ${fixture.category}`]
  if (fixture.width && fixture.height) parts.push(`${fixture.width}×${fixture.height}`)
  if (fixture.durationSec !== undefined) parts.push(formatDuration(fixture.durationSec))
  return parts.join(' · ')
}

function shortUri(uri: string | null): string {
  if (uri === null) return 'no origin'
  return uri.length > 76 ? `${uri.slice(0, 73)}…` : uri
}

function AvailabilityTag({ state }: { state: Availability }) {
  const look = AVAILABILITY_LOOKS[state]
  return (
    <div className={styles.tagColumn} data-testid={`availability-${state}`}>
      <div className={cx(styles.tagRow, look.toneClass)}>
        <Icon name={look.icon} size={16} />
        <Text as="span" semantic="caption" weight="medium" tone="inherit">
          {look.label}
        </Text>
      </div>
      {state === 'not-generated' && (
        <Text as="span" semantic="caption" family="mono">
          {GENERATE_HINT}
        </Text>
      )}
    </div>
  )
}

function ObservedStatus({ fixture }: { fixture: MediaFixture }) {
  const verified = FIXTURE_SURFACES.filter(surface => (fixture.observed[surface] ?? 'unverified') !== 'unverified')
  const untested = FIXTURE_SURFACES.filter(surface => !verified.includes(surface))

  if (verified.length === 0) {
    return <ItemDescription data-testid={`observed-${fixture.id}`}>Not verified on any surface yet</ItemDescription>
  }

  return (
    <div className={styles.badgeRow} data-testid={`observed-${fixture.id}`}>
      {verified.map((surface) => {
        const observed = fixture.observed[surface] as Observed
        return <Badge key={surface} variant={OBSERVED_VARIANTS[observed]} text={`${SURFACE_LABELS[surface]} ${observed}`} />
      })}
      {untested.length > 0 && (
        <ItemDescription>{`Unverified: ${untested.map(surface => SURFACE_LABELS[surface]).join(', ')}`}</ItemDescription>
      )}
    </div>
  )
}

const FixtureRow = memo(function FixtureRow({ fixture, availability }: { fixture: MediaFixture; availability: Availability }) {
  return (
    <Item data-testid={`fixture-${fixture.id}`}>
      <ItemContent>
        <ItemTitle>{fixture.label}</ItemTitle>
        <ItemDescription>{describeFixture(fixture)}</ItemDescription>
        {fixture.note && <ItemDescription>{fixture.note}</ItemDescription>}
        <div className={styles.statusRow}>
          <AvailabilityTag state={availability} />
          {fixture.expectError && <Badge variant="secondary" text="expects error" />}
        </div>
        <ObservedStatus fixture={fixture} />
      </ItemContent>
    </Item>
  )
})

function ChoiceRow<T extends string | number>({
  title,
  choices,
  value,
  onChange,
  testId,
}: {
  title: string
  choices: Choice<T>[]
  value: T
  onChange: (value: T) => void
  testId: string
}) {
  const current = choices.find(choice => choice.value === value) ?? choices[0]
  return (
    <Item className={styles.choiceRow} data-testid={testId}>
      <ItemContent className={styles.choices}>
        <ItemTitle>{title}</ItemTitle>
        <SegmentedControl
          size="lg"
          aria-label={title}
          values={choices.map(choice => choice.label)}
          value={current.label}
          onValueChange={(label) => {
            const next = choices.find(choice => choice.label === label)
            if (next) onChange(next.value)
          }}
        />
      </ItemContent>
    </Item>
  )
}

function SwitchRow({
  title,
  description,
  checked,
  onChange,
  testId,
}: {
  title: string
  description?: string
  checked: boolean
  onChange: (value: boolean) => void
  testId: string
}) {
  return (
    <Item className={styles.choiceRow} data-testid={testId}>
      <ItemContent>
        <ItemTitle>{title}</ItemTitle>
        {description && <ItemDescription>{description}</ItemDescription>}
      </ItemContent>
      <ItemActions>
        <Switch aria-label={title} checked={checked} onCheckedChange={onChange} />
      </ItemActions>
    </Item>
  )
}

function SelectRow<T extends string>({
  title,
  options,
  value,
  onChange,
  testId,
}: {
  title: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  testId: string
}) {
  return (
    <Item className={styles.choiceRow} data-testid={testId}>
      <ItemContent>
        <ItemTitle>{title}</ItemTitle>
      </ItemContent>
      <ItemActions>
        <Select
          size="sm"
          aria-label={title}
          value={value}
          onValueChange={next => onChange(next as T)}
          className={styles.selectAction}
        >
          {options.map(option => (
            <SelectItem key={option} value={option} label={option} />
          ))}
        </Select>
      </ItemActions>
    </Item>
  )
}

function Playground({
  state,
  set,
}: {
  state: PlaygroundState
  set: <K extends keyof PlaygroundState>(key: K, value: PlaygroundState[K]) => void
}) {
  const themePreference = useThemePreference()
  const currentTheme = THEME_CHOICES.find(choice => choice.value === themePreference) ?? THEME_CHOICES[0]

  return (
    <div>
      <ItemGroup title="Playground" data-testid="media-lab-playground">
        <div className={styles.groupIntro}>
          <Text semantic="caption">
            One state for every section below. Width presets simulate breakpoints in this window.
          </Text>
        </div>
        <SelectRow
          title="Image fit"
          options={IMAGE_FITS}
          value={state.imageFit}
          onChange={v => set('imageFit', v)}
          testId="playground-image-fit"
        />
        <SelectRow
          title="Image position"
          options={IMAGE_POSITIONS}
          value={state.imagePosition}
          onChange={v => set('imagePosition', v)}
          testId="playground-image-position"
        />
        <ChoiceRow
          title="Image sizing"
          choices={SIZING_CHOICES}
          value={state.imageSizing}
          onChange={v => set('imageSizing', v)}
          testId="playground-sizing"
        />
        <SwitchRow
          title="Max height"
          description="Cap tall images"
          checked={state.maxHeight}
          onChange={v => set('maxHeight', v)}
          testId="playground-max-height"
        />
        <ChoiceRow
          title="Radius"
          choices={RADIUS_CHOICES}
          value={state.radius}
          onChange={v => set('radius', v)}
          testId="playground-radius"
        />
        <ChoiceRow
          title="Video controls"
          choices={CONTROLS_CHOICES}
          value={state.videoControls}
          onChange={v => set('videoControls', v)}
          testId="playground-video-controls"
        />
        <ChoiceRow
          title="Video fit"
          choices={VIDEO_FIT_CHOICES}
          value={state.videoFit}
          onChange={v => set('videoFit', v)}
          testId="playground-video-fit"
        />
        <SwitchRow
          title="Autoplay, muted"
          checked={state.autoplayMuted}
          onChange={v => set('autoplayMuted', v)}
          testId="playground-autoplay"
        />
        <SwitchRow
          title="Loop"
          checked={state.loop}
          onChange={v => set('loop', v)}
          testId="playground-loop"
        />
        <SwitchRow
          title="Poster"
          checked={state.poster}
          onChange={v => set('poster', v)}
          testId="playground-poster"
        />
        <ChoiceRow
          title="Audio variant"
          choices={VARIANT_CHOICES}
          value={state.audioVariant}
          onChange={v => set('audioVariant', v)}
          testId="playground-audio-variant"
        />
        <ChoiceRow
          title="Container width"
          choices={WIDTH_CHOICES}
          value={state.width}
          onChange={v => set('width', v)}
          testId="playground-width"
        />
        <Item className={styles.choiceRow} data-testid="playground-theme">
          <ItemContent className={styles.choices}>
            <ItemTitle>Theme</ItemTitle>
            <SegmentedControl
              size="lg"
              aria-label="Theme"
              values={THEME_CHOICES.map(choice => choice.label)}
              value={currentTheme.label}
              onValueChange={(label) => {
                const next = THEME_CHOICES.find(choice => choice.label === label)
                if (next) setThemePreference(next.value)
              }}
            />
          </ItemContent>
        </Item>
      </ItemGroup>
    </div>
  )
}

const FixtureList = memo(function FixtureList({ section, entries }: { section: SectionId; entries: LabEntry[] }) {
  return (
    <div className={styles.fixtureGroup}>
      <ItemGroup data-testid={`list-${section}`}>
        {entries.map(entry => (
          <FixtureRow key={entry.fixture.id} fixture={entry.fixture} availability={entry.availability} />
        ))}
      </ItemGroup>
    </div>
  )
})

interface LabSectionProps {
  def: SectionDef
  entries: LabEntry[]
  allEntries: LabEntry[]
  filtered: Record<SectionId, LabEntry[]>
  filter: SectionFilter
  onFilter: (id: SectionId, next: SectionFilter) => void
  playground: PlaygroundState
  sourceKinds: SourceKindEntry[]
  pickedUri: string | null
}

const LabSection = memo(function LabSection({
  def,
  entries,
  allEntries,
  filtered,
  filter,
  onFilter,
  playground,
  sourceKinds,
  pickedUri,
}: LabSectionProps) {
  const Renderer = renderers[def.id]

  const shown = useMemo(() => applyFilter(entries, filter), [entries, filter])
  const renderable = useMemo(() => shown.filter(entry => entry.availability === 'available'), [shown])
  const unavailable = useMemo(() => shown.filter(entry => entry.availability !== 'available'), [shown])

  const categoryChips = useMemo(
    () => chipsFor(entries, CATEGORY_ORDER, CATEGORY_LABELS, f => f.category, 'All'),
    [entries],
  )
  const tierChips = useMemo(() => chipsFor(entries, TIERS, TIER_LABELS, f => f.tier, 'All'), [entries])
  const errorChips = useMemo<GalleryChip<'errors'>[]>(
    () => [
      { value: ALL_CATEGORIES, label: 'All', count: entries.length },
      { value: 'errors', label: 'Expected errors', count: entries.filter(e => e.fixture.expectError).length },
    ],
    [entries],
  )

  const availableCount = entries.filter(entry => entry.availability === 'available').length

  return (
    <section className={styles.section} data-testid={`section-${def.id}`}>
      <div className={cx(styles.gutter, styles.sectionHeader)}>
        <Text as="h2" semantic="heading">{def.title}</Text>
        <Text semantic="caption">{def.description}</Text>
        <Text semantic="caption" data-testid={`section-${def.id}-count`}>
          {`${shown.length} of ${entries.length} fixtures shown, ${availableCount} available`}
        </Text>
      </div>

      <div className={cx(styles.gutter, styles.chips)}>
        <GalleryChips
          chips={categoryChips}
          selected={filter.category}
          onSelect={category => onFilter(def.id, { ...filter, category })}
          label={`Filter ${def.title} by category`}
          data-testid={`${def.id}-category`}
        />
        <GalleryChips
          chips={tierChips}
          selected={filter.tier}
          onSelect={tier => onFilter(def.id, { ...filter, tier })}
          label={`Filter ${def.title} by tier`}
          data-testid={`${def.id}-tier`}
        />
        <GalleryChips
          chips={errorChips}
          selected={filter.errors}
          onSelect={errors => onFilter(def.id, { ...filter, errors })}
          label={`Show only expected errors in ${def.title}`}
          data-testid={`${def.id}-errors`}
        />
      </div>

      {Renderer && (
        <Renderer
          section={def.id}
          entries={renderable}
          unavailable={unavailable}
          allEntries={allEntries}
          filtered={filtered}
          playground={playground}
          sourceKinds={sourceKinds}
        />
      )}

      {pickedUri && (
        <div className={styles.fixtureGroup}>
          <ItemGroup>
            <Item data-testid={`picked-${def.id}`}>
              <ItemContent>
                <ItemTitle>Picked from library</ItemTitle>
                <ItemDescription>{pickedUri}</ItemDescription>
              </ItemContent>
            </Item>
          </ItemGroup>
        </div>
      )}

      <FixtureList section={def.id} entries={shown} />
      {shown.length === 0 && (
        <div className={styles.gutter}>
          <Text semantic="caption">No fixtures match these filters.</Text>
        </div>
      )}
    </section>
  )
})

const fixtureById = (id: string) => MEDIA_FIXTURES.find(fixture => fixture.id === id)

function buildSourceKinds(picked: string | null): SourceKindEntry[] {
  const pick = (id: string) => {
    const fixture = fixtureById(id)
    return fixture ? resolveFixtureUri(fixture) : null
  }
  const kinds: SourceKindEntry[] = [
    { id: 'bundled', label: 'Bundled require()', uri: pick('core-landscape') },
    { id: 'public', label: 'Public path', uri: pick('img-aspect-4x3') },
    { id: 'remote', label: 'Remote HTTPS', uri: pick('src-remote-png') },
    { id: 'data-uri', label: 'Data URI', uri: pick('src-data-uri') },
  ]
  if (picked) kinds.push({ id: 'picked', label: 'Picked from library', uri: picked })
  return kinds
}

function SourceKinds({
  sourceKinds,
  onPick,
  pickError,
}: {
  sourceKinds: SourceKindEntry[]
  onPick: () => void
  pickError: string | null
}) {
  return (
    <div>
      <ItemGroup title="Source kinds" data-testid="media-lab-source-kinds">
        <div className={styles.groupIntro}>
          <Text semantic="caption">
            How a component receives its media. The picked file shows in the Images or Video section.
          </Text>
        </div>
        {sourceKinds.map(kind => (
          <Item key={kind.id} data-testid={`source-kind-${kind.id}`}>
            <ItemContent>
              <ItemTitle>{kind.label}</ItemTitle>
              <ItemDescription>{shortUri(kind.uri)}</ItemDescription>
            </ItemContent>
          </Item>
        ))}
        <Item
          onClick={onPick}
          data-testid="source-kind-pick"
          aria-label="Pick from library"
        >
          <ItemContent>
            <ItemTitle>Pick from library</ItemTitle>
            <ItemDescription>{pickError ?? 'Opens the file picker: the chosen image or video appears in the matching section'}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Icon name="chevron-right" size={16} className={styles.chevron} />
          </ItemActions>
        </Item>
        <Item asChild data-testid="source-kind-signed">
          <Link to="/media" aria-label="Signed URLs in the media tab">
            <ItemContent>
              <ItemTitle>Signed URLs</ItemTitle>
              <ItemDescription>Upload in the media tab, then open a signed URL</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Icon name="chevron-right" size={16} className={styles.chevron} />
            </ItemActions>
          </Link>
        </Item>
      </ItemGroup>
    </div>
  )
}

type Picked = { image?: string; video?: string }

export function MediaLabPage() {
  const { t } = useTranslation()
  const [playground, dispatch] = useReducer(playgroundReducer, DEFAULT_PLAYGROUND)
  const setPlayground = useCallback(
    <K extends keyof PlaygroundState>(key: K, value: PlaygroundState[K]) =>
      dispatch({ key, value } as PlaygroundAction),
    [],
  )

  const [picked, setPicked] = useState<Picked>({})
  const [pickError, setPickError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const objectUrls = useRef<string[]>([])

  useEffect(() => () => {
    for (const url of objectUrls.current) URL.revokeObjectURL(url)
  }, [])

  const pickFromLibrary = useCallback(() => {
    setPickError(null)
    inputRef.current?.click()
  }, [])

  const handleFileChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const url = URL.createObjectURL(file)
      objectUrls.current.push(url)
      const slot = file.type.startsWith('video/') ? 'video' : 'image'
      setPicked(previous => ({ ...previous, [slot]: url }))
    } catch (error) {
      setPickError(error instanceof Error ? error.message : "Couldn't open the file")
    }
  }, [])

  const preview = useDeferredValue(playground)
  const sourceKinds = useMemo(() => buildSourceKinds(picked.image ?? picked.video ?? null), [picked])

  return (
    <div className={styles.page} data-testid="media-lab">
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        className={styles.hiddenInput}
        onChange={handleFileChange}
      />

      <div className={styles.chrome}>
        <SectionHeader
          as="h2"
          title={t('web.media-lab.heading')}
          description={t('web.media-lab.description')}
        />
        <Playground state={playground} set={setPlayground} />
        <SourceKinds sourceKinds={sourceKinds} onPick={pickFromLibrary} pickError={pickError} />
      </div>

      <MediaStage playground={preview} picked={picked} />
    </div>
  )
}

function MediaStage({ playground, picked }: { playground: PlaygroundState; picked: Picked }) {
  const probed = useProbedAvailability()
  const allEntries = useMemo<LabEntry[]>(
    () =>
      MEDIA_FIXTURES.map((fixture) => {
        const base = baseAvailability(fixture)
        return {
          fixture,
          availability: base === 'checking' ? (probed[fixture.id] ?? 'checking') : base,
          uri: resolveFixtureUri(fixture),
        }
      }),
    [probed],
  )

  const [filters, setFilters] = useState<Record<SectionId, SectionFilter>>({
    image: NO_FILTER,
    video: NO_FILTER,
    audio: NO_FILTER,
    viewer: NO_FILTER,
  })

  const sectionEntries = useMemo(
    () =>
      Object.fromEntries(
        SECTIONS.map(def => [def.id, allEntries.filter(entry => def.include(entry.fixture))]),
      ) as Record<SectionId, LabEntry[]>,
    [allEntries],
  )

  const filtered = useMemo(
    () =>
      Object.fromEntries(
        SECTIONS.map(def => [
          def.id,
          applyFilter(sectionEntries[def.id], filters[def.id]).filter(entry => entry.availability === 'available'),
        ]),
      ) as Record<SectionId, LabEntry[]>,
    [sectionEntries, filters],
  )

  const handleFilter = useCallback(
    (id: SectionId, next: SectionFilter) => setFilters(previous => ({ ...previous, [id]: next })),
    [],
  )

  const sourceKindsBySection = useMemo<Record<SectionId, SourceKindEntry[]>>(
    () => ({
      image: buildSourceKinds(picked.image ?? null),
      video: buildSourceKinds(picked.video ?? null),
      audio: buildSourceKinds(null),
      viewer: buildSourceKinds(picked.image ?? picked.video ?? null),
    }),
    [picked],
  )

  return (
    <div
      className={styles.stage}
      style={playground.width === 'full' ? undefined : { maxWidth: playground.width }}
      data-testid="media-lab-stage"
    >
      {SECTIONS.map((def) => {
        const pickedUri = def.id === 'viewer'
          ? (picked.image ?? picked.video ?? null)
          : def.id === 'audio'
            ? null
            : (picked[def.id] ?? null)
        return (
          <LabSection
            key={def.id}
            def={def}
            entries={sectionEntries[def.id]}
            allEntries={allEntries}
            filtered={filtered}
            filter={filters[def.id]}
            onFilter={handleFilter}
            playground={playground}
            sourceKinds={sourceKindsBySection[def.id]}
            pickedUri={pickedUri}
          />
        )
      })}
    </div>
  )
}
