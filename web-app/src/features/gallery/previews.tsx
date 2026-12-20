/**
 * Live component previews for the Overview rail and the Components gallery,
 * ported from `client/showcase/previews.tsx`.
 *
 * Each entry is a factory returning real instances of `~/kit` components.
 * Cards wrap these in `inert` + `pointer-events: none` so clicks open the
 * component detail page; detail pages mount interactive previews/playgrounds.
 */
import { useState, type ReactElement } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import landscapeVideo from '@/assets/media/landscape.mp4?url'
import portrait from '@/assets/media/portrait.jpg?url'
import square from '@/assets/media/square.jpg?url'
import tone from '@/assets/media/tone.m4a?url'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AnimatedView,
  AudioPlayer,
  Avatar,
  AvatarGroup,
  Badge,
  BottomSheet,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Carousel,
  Checkbox,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  cx,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Drawer,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Icon,
  IconButton,
  Image,
  InputOTP,
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  Label,
  MediaGrid,
  MediaSelectionBar,
  MediaTile,
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
  Progress,
  RadioGroup,
  RadioGroupItem,
  SectionHeader,
  SegmentedControl,
  Select,
  SelectItem,
  Separator,
  Skeleton,
  Slider,
  StatCard,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  Text,
  TextInput,
  ThemeSelector,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  UploadQueue,
  Video,
  type IconName,
  type UploadQueueEntry,
} from '@mrmeg/web-ui'

import styles from './previews.module.css'

function SkeletonText({ lines = 2 }: { lines?: number }) {
  return (
    <div className={styles.skeletonLines}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          width={index === lines - 1 ? '65%' : '100%'}
          height={12}
          radius="xs"
        />
      ))}
    </div>
  )
}

function CheckboxPreview({ label }: { label: string }) {
  const [checked, setChecked] = useState(true)
  return <Checkbox checked={checked} onCheckedChange={setChecked} label={label} />
}

function CheckboxGroupPreview() {
  const [items, setItems] = useState({ photos: true, videos: false })
  const values = Object.values(items)
  const all = values.every(Boolean)
  const some = values.some(Boolean) && !all
  return (
    <div className={styles.stack}>
      <Checkbox
        checked={some ? 'indeterminate' : all}
        onCheckedChange={next => setItems({ photos: next, videos: next })}
        label="All media"
      />
      <Checkbox
        checked={items.photos}
        onCheckedChange={photos => setItems(v => ({ ...v, photos }))}
        label="Photos"
      />
      <Checkbox
        checked={items.videos}
        onCheckedChange={videos => setItems(v => ({ ...v, videos }))}
        label="Videos"
      />
    </div>
  )
}

function SwitchPreview({ label, initial }: { label: string; initial: boolean }) {
  const [checked, setChecked] = useState(initial)
  return <Switch checked={checked} onCheckedChange={setChecked} aria-label={label} />
}

function TogglePreview({ icon, label, initial }: { icon: IconName; label: string; initial: boolean }) {
  const [pressed, setPressed] = useState(initial)
  return (
    <Toggle pressed={pressed} onPressedChange={setPressed} size="sm" iconOnly aria-label={label}>
      <Icon name={icon} size={14} />
    </Toggle>
  )
}

const DEMO_MEDIA = [
  { id: 'landscape-0', title: 'landscape-1.jpg', source: landscape },
  { id: 'portrait-1', title: 'portrait-2.jpg', source: portrait },
  { id: 'square-2', title: 'square-3.jpg', source: square },
  { id: 'landscape-3', title: 'landscape-4.jpg', source: landscape },
  { id: 'portrait-4', title: 'portrait-5.jpg', source: portrait },
  { id: 'square-5', title: 'square-6.jpg', source: square },
] as const

function MediaTilePreview() {
  const [selected, setSelected] = useState(true)
  const [visible, setVisible] = useState(true)
  const [played, setPlayed] = useState(false)

  return (
    <div className={styles.row}>
      {visible ? (
        <MediaTile
          id="beach"
          kind="image"
          source={landscape}
          size={72}
          title="beach.jpg"
          subtitle="1.2 MB"
          selected={selected}
          onToggleSelect={() => setSelected(v => !v)}
          onDelete={() => setVisible(false)}
          deleteIcon="trash"
        />
      ) : (
        <Button preset="outline" size="sm" onClick={() => setVisible(true)}>
          Restore
        </Button>
      )}
      <MediaTile
        id="clip"
        kind="video"
        source={portrait}
        size={72}
        title="clip.mp4"
        subtitle={played ? 'Playing' : '0:12'}
        onPress={() => setPlayed(v => !v)}
      />
    </div>
  )
}

function MediaGridPreview() {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  return (
    <div className={styles.stretch}>
      <MediaGrid
        data={DEMO_MEDIA}
        keyExtractor={item => item.id}
        minTileWidth={56}
        gap={4}
        rowGap={4}
        renderTile={({ item }) => (
          <MediaTile
            id={item.id}
            kind="image"
            source={item.source}
            selected={selected.has(item.id)}
            onPress={toggle}
          />
        )}
      />
    </div>
  )
}

function MediaSelectionBarPreview() {
  const [keys, setKeys] = useState(['a', 'b', 'c', 'd', 'e'])
  const [selected, setSelected] = useState<string[]>([])
  return (
    <div className={styles.stretch}>
      <MediaSelectionBar
        selectedCount={selected.length}
        totalCount={keys.length}
        onToggleAll={() => setSelected(selected.length === keys.length ? [] : [...keys])}
        onClear={() => setSelected([])}
        onDelete={() => {
          const doomed = new Set(selected)
          setKeys(cur => cur.filter(k => !doomed.has(k)))
          setSelected([])
        }}
        deleteIcon="trash"
      />
    </div>
  )
}

const INITIAL_UPLOADS: UploadQueueEntry[] = [
  { id: 'clip', fileName: 'clip.mov', kind: 'video', status: 'processing', phase: 'converting-video', progress: 0.42 },
  { id: 'beach', fileName: 'beach.heic', kind: 'image', status: 'uploading' },
  { id: 'dusk', fileName: 'dusk.jpg', kind: 'image', status: 'queued' },
  { id: 'big', fileName: 'big-scan.png', kind: 'image', status: 'failed', errorMessage: 'File is too large' },
]

function UploadQueuePreview() {
  const [entries, setEntries] = useState<UploadQueueEntry[]>(INITIAL_UPLOADS)
  return entries.length > 0 ? (
    <div className={styles.stretch}>
      <UploadQueue
        entries={entries}
        onRetry={id =>
          setEntries(cur =>
            cur.map(entry =>
              entry.id === id ? { ...entry, status: 'queued', errorMessage: undefined } : entry,
            ),
          )
        }
        onRemove={id => setEntries(cur => cur.filter(entry => entry.id !== id))}
        kindIcons={{ image: 'image', video: 'video' }}
      />
    </div>
  ) : (
    <Button preset="outline" size="sm" onClick={() => setEntries(INITIAL_UPLOADS)}>
      Reset
    </Button>
  )
}

function MediaViewerCardPreview() {
  const thumbs = [
    { key: 'landscape', src: landscape, video: false },
    { key: 'landscape-video', src: landscape, video: true },
    { key: 'portrait-video', src: portrait, video: true },
  ]
  return (
    <div className={cx(styles.stack, styles.stackMd)}>
      <div className={styles.row}>
        {thumbs.map(item => (
          <div key={item.key} className={styles.viewerThumb}>
            <Image source={item.src} alt="" fit="cover" radius="md" style={{ width: 72, height: 72 }} />
            {item.video && (
              <div className={styles.playBadgeLayer}>
                <span className={styles.playBadge}>
                  <Icon name="play" size={14} />
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
      <Text semantic="caption" align="center">
        Tap one to open the viewer, then swipe, pinch or press ← →
      </Text>
    </div>
  )
}

export const PREVIEWS: Record<string, () => ReactElement> = {
  // ── Form ────────────────────────────────────────────────────────────────
  Button: () => (
    <div className={styles.row}>
      <Button preset="default" size="sm">Continue</Button>
      <Button preset="outline" size="sm">Cancel</Button>
    </div>
  ),

  IconButton: () => (
    <div className={cx(styles.row, styles.rowMd)}>
      <IconButton icon="settings" size="sm" preset="ghost" label="Settings" />
      <IconButton icon="refresh-cw" size="md" preset="outline" label="Refresh" />
      <IconButton icon="upload" size="lg" preset="default" label="Upload" />
      <IconButton icon="heart" size="md" preset="outline" label="Like" className={styles.iconButtonCircle} />
    </div>
  ),

  Checkbox: () => (
    <div className={cx(styles.stack, styles.stackMd)}>
      <CheckboxPreview label="Remember me" />
      <CheckboxGroupPreview />
    </div>
  ),

  InputOTP: () => <InputOTP value="42" onValueChange={() => {}} length={4} aria-label="Verification code" />,

  Label: () => (
    <div className={styles.stack}>
      <Label required>Email</Label>
      <TextInput size="sm" placeholder="you@example.com" readOnly tabIndex={-1} />
    </div>
  ),

  RadioGroup: () => (
    <RadioGroup value="monthly" onValueChange={() => {}} aria-label="Billing period">
      <RadioGroupItem value="monthly" label="Monthly" />
      <RadioGroupItem value="yearly" label="Yearly" />
    </RadioGroup>
  ),

  Select: () => (
    <Select size="sm" placeholder="Select a plan" aria-label="Plan">
      <SelectItem value="starter" label="Starter" />
      <SelectItem value="pro" label="Pro" />
    </Select>
  ),

  Slider: () => (
    <div className={styles.stretch}>
      <Slider value={62} aria-label="Level" />
    </div>
  ),

  ThemeSelector: () => (
    <div className={styles.themeSelectorWrap}>
      <ThemeSelector value="system" onValueChange={() => {}} aria-label="Theme icons" />
      <ThemeSelector value="system" onValueChange={() => {}} showLabels aria-label="Theme" />
    </div>
  ),

  Switch: () => (
    <div className={styles.row}>
      <SwitchPreview label="Notifications" initial />
      <SwitchPreview label="Dark mode" initial={false} />
    </div>
  ),

  TextInput: () => (
    <div className={styles.stretch}>
      <TextInput size="sm" defaultValue="hello@example.com" readOnly tabIndex={-1} aria-label="Email" />
    </div>
  ),

  Toggle: () => (
    <div className={cx(styles.row, styles.rowXs)}>
      <TogglePreview icon="letter-b" label="Bold" initial />
      <TogglePreview icon="italic" label="Italic" initial={false} />
      <TogglePreview icon="underline" label="Underline" initial={false} />
    </div>
  ),

  ToggleGroup: () => (
    <ToggleGroup type="single" value="left" onValueChange={() => {}} size="sm" aria-label="Alignment">
      {(['Left', 'Center', 'Right'] as const).map(label => (
        <ToggleGroupItem key={label} value={label.toLowerCase()}>
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  ),

  // ── Feedback ────────────────────────────────────────────────────────────
  Alert: () => (
    <div className={styles.centered}>
      <Button
        preset="outline"
        size="sm"
        onClick={() => Alert.show({ title: 'Sample alert', message: 'The platform draws this one.' })}
      >
        Show alert
      </Button>
    </div>
  ),

  Badge: () => (
    <div className={cx(styles.row, styles.rowXs)}>
      <Badge text="Active" />
      <Badge variant="secondary" text="Draft" />
      <Badge variant="destructive" text="Failed" />
      <Badge variant="tinted" tone="success" text="Paid" />
    </div>
  ),

  EmptyState: () => (
    <EmptyState icon="inbox" title="No results yet" description="Try a different search." />
  ),

  Progress: () => (
    <div className={cx(styles.stack, styles.stackSm)}>
      <Progress value={64} aria-label="Progress" />
      <Progress value={32} variant="accent" size="sm" aria-label="Secondary progress" />
    </div>
  ),

  Skeleton: () => (
    <div className={styles.skeletonRow}>
      <Skeleton width={36} height={36} radius="full" />
      <SkeletonText lines={2} />
    </div>
  ),

  // ── Navigation ──────────────────────────────────────────────────────────
  Accordion: () => (
    <Accordion type="single" collapsible defaultValue="billing" className={styles.stretch}>
      <AccordionItem value="billing">
        <AccordionTrigger>How does billing work?</AccordionTrigger>
        <AccordionContent>Monthly or yearly, cancel anytime.</AccordionContent>
      </AccordionItem>
      <AccordionItem value="cancel">
        <AccordionTrigger>Can I cancel anytime?</AccordionTrigger>
        <AccordionContent>Yes, from settings.</AccordionContent>
      </AccordionItem>
    </Accordion>
  ),

  Collapsible: () => (
    <Collapsible defaultOpen className={styles.stretch}>
      <CollapsibleTrigger>
        <span className={styles.collapsibleRow}>
          <span>Advanced options</span>
          <Icon name="chevron-up" size={14} />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SkeletonText lines={2} />
      </CollapsibleContent>
    </Collapsible>
  ),

  SegmentedControl: () => (
    <div className={cx(styles.stack, styles.stackSm)}>
      <SegmentedControl values={['List', 'Grid', 'Map']} defaultValue="List" aria-label="View" />
      <SegmentedControl size="lg" values={['List', 'Grid', 'Map']} defaultValue="List" aria-label="Large view" />
    </div>
  ),

  Tabs: () => (
    <Tabs value="day" onValueChange={() => {}} variant="pill" className={styles.stretch}>
      <TabsList>
        <TabsTrigger value="day">Day</TabsTrigger>
        <TabsTrigger value="week">Week</TabsTrigger>
        <TabsTrigger value="month">Month</TabsTrigger>
      </TabsList>
    </Tabs>
  ),

  // ── Overlay ─────────────────────────────────────────────────────────────
  BottomSheet: () => (
    <BottomSheet>
      <BottomSheet.Trigger asChild>
        <Button preset="outline" size="sm">Open sheet</Button>
      </BottomSheet.Trigger>
      <BottomSheet.Content>
        <BottomSheet.Handle />
        <BottomSheet.Body>
          <Text>A native sheet on iOS and Android, a modal on web.</Text>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  ),

  Dialog: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button preset="outline" size="sm">Delete project</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete project?</DialogTitle>
          <DialogDescription>This can&apos;t be undone.</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),

  Drawer: () => (
    <Drawer side="left" width={260}>
      <Drawer.Trigger asChild>
        <Button preset="outline" size="sm">Open drawer</Button>
      </Drawer.Trigger>
      <Drawer.Content>
        <Drawer.Header title="Navigation" />
        <Drawer.Body>
          <SkeletonText lines={3} />
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  ),

  DropdownMenu: () => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button preset="outline" size="sm">Actions</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>Duplicate</DropdownMenuItem>
        <DropdownMenuItem>Rename</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),

  Popover: () => (
    <Popover>
      <PopoverTrigger asChild>
        <Button preset="outline" size="sm">Filters</Button>
      </PopoverTrigger>
      <PopoverContent>
        <PopoverBody>
          <div className={styles.row}>
            <Text size="base">Only unread</Text>
            <SwitchPreview label="Only unread" initial={false} />
          </div>
        </PopoverBody>
      </PopoverContent>
    </Popover>
  ),

  Tooltip: () => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button preset="ghost" size="sm">Hover me</Button>
      </TooltipTrigger>
      <TooltipContent>Copy to clipboard</TooltipContent>
    </Tooltip>
  ),

  // ── Layout ──────────────────────────────────────────────────────────────
  AnimatedView: () => (
    <AnimatedView type="fadeSlideUp">
      <div className={cx(styles.row, styles.rowXs)}>
        {[0, 1, 2].map(index => (
          <Skeleton key={index} width={28} height={28} />
        ))}
      </div>
    </AnimatedView>
  ),

  Avatar: () => (
    <AvatarGroup max={3} size="md">
      <Avatar name="Sam Rivera" />
      <Avatar name="Maya Chen" />
      <Avatar name="Devon Patel" />
      <Avatar name="Tessa Brooks" />
    </AvatarGroup>
  ),

  Card: () => (
    <Card className={styles.stretch}>
      <CardHeader>
        <CardTitle>Weekly report</CardTitle>
        <CardDescription>Updated 2h ago</CardDescription>
      </CardHeader>
      <CardContent>
        <SkeletonText lines={2} />
      </CardContent>
    </Card>
  ),

  Carousel: () => (
    <div className={styles.stretch}>
      <Carousel label="Sample slides" itemWidth={0.7} gap={8} contentPadding={0} showDots={false}>
        {['Alpha', 'Bravo', 'Charlie'].map(label => (
          <Card key={label}>
            <CardContent>
              <Text size="base">{label}</Text>
            </CardContent>
          </Card>
        ))}
      </Carousel>
    </div>
  ),

  Item: () => (
    <div className={styles.stretch}>
      <ItemGroup>
        <Item>
          <ItemMedia>
            <Icon name="calendar" size={18} />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Design review</ItemTitle>
            <ItemDescription>Tomorrow · 10:00</ItemDescription>
          </ItemContent>
        </Item>
        <Item>
          <ItemMedia>
            <Icon name="bell" size={18} />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Standup</ItemTitle>
            <ItemDescription>Daily · 09:30</ItemDescription>
          </ItemContent>
        </Item>
      </ItemGroup>
    </div>
  ),

  SectionHeader: () => (
    <div className={styles.stretch}>
      <SectionHeader title="Recent activity" description="The last seven days." />
    </div>
  ),

  Separator: () => (
    <div className={cx(styles.stack, styles.stackSm)}>
      <Separator />
      <Separator />
    </div>
  ),

  StatCard: () => (
    <div className={styles.stack}>
      <StatCard
        label="Active users"
        value="2,481"
        change={{ value: '+8.2%', direction: 'up' }}
      />
      <Text semantic="caption">Sample figures, not live data</Text>
    </div>
  ),

  // ── Media ───────────────────────────────────────────────────────────────
  AudioPlayer: () => (
    <div className={styles.stretch}>
      <AudioPlayer source={tone} title="Tone" />
    </div>
  ),

  Image: () => (
    <div className={styles.stretch}>
      <Image source={landscape} alt="" aspectRatio="16:9" radius="md" />
    </div>
  ),

  Video: () => (
    <div className={styles.stretch}>
      <Video
        source={landscapeVideo}
        controls="custom"
        aspectRatio="16:9"
        poster={landscape}
        radius="md"
        title="Color bars"
      />
    </div>
  ),

  MediaViewer: () => <MediaViewerCardPreview />,
  MediaTile: () => <MediaTilePreview />,
  MediaGrid: () => <MediaGridPreview />,
  MediaSelectionBar: () => <MediaSelectionBarPreview />,
  UploadQueue: () => <UploadQueuePreview />,

  // ── Typography ──────────────────────────────────────────────────────────
  Icon: () => (
    <div className={styles.row}>
      {(['heart', 'star', 'clock', 'mail', 'zap'] as const).map(name => (
        <Icon key={name} name={name} size={20} />
      ))}
    </div>
  ),

  StyledText: () => (
    <div className={styles.stack}>
      <Text size="base" weight="semibold">Sans semibold</Text>
      <Text size="base" family="serif">Serif regular</Text>
      <Text size="sm" family="mono">Mono 12</Text>
      <Text semantic="caption">Caption</Text>
    </div>
  ),
}

export function renderCardPreview(id: string): ReactElement | null {
  const factory = PREVIEWS[id]
  return factory ? factory() : null
}
