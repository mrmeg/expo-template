/**
 * Seeded component detail content (grouped variants & copyable usage snippets),
 * ported from Expo's `client/showcase/details.tsx`.
 */
import { useState, type ReactElement } from 'react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
  Badge,
  BottomSheet,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  SegmentedControl,
  Select,
  SelectItem,
  StatCard,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
  TextInput,
  ToggleGroup,
  ToggleGroupItem,
} from '@mrmeg/web-ui'

export interface ComponentVariant {
  label: string
  group?: string
  render: () => ReactElement
}

export interface ComponentDetail {
  summary: string
  variants: ComponentVariant[]
  variantsNote?: string
  usage: string
}

function AriaDisabledButton() {
  const [reason, setReason] = useState<string | null>(null)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
      <Button preset="default" size="sm" aria-disabled onClick={() => setReason('Add a title first')}>
        Publish
      </Button>
      {reason !== null && <Text semantic="caption">{reason}</Text>}
    </div>
  )
}

function TightRowButtonsVariant() {
  const [last, setLast] = useState<{ label: string; count: number } | null>(null)
  const record = (label: string) =>
    setLast(prev => ({ label, count: prev !== null && prev.label === label ? prev.count + 1 : 1 }))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Button preset="outline" size="sm" onClick={() => record('One')}>One</Button>
        <Button preset="outline" size="sm" onClick={() => record('Two')}>Two</Button>
        <Button preset="outline" size="sm" onClick={() => record('Three')}>Three</Button>
      </div>
      <Text semantic="caption">{last !== null ? `Tapped ${last.label} (${last.count})` : 'Tap a button or its edge'}</Text>
    </div>
  )
}

function BundledFontFieldVariant() {
  const [value, setValue] = useState('Allo Sharp a g Q 0123')
  return (
    <div style={{ minWidth: 220, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Text size="base">Allo Sharp a g Q 0123</Text>
      <TextInput
        size="md"
        label="Bundled font"
        placeholder="Allo Sharp a g Q 0123"
        value={value}
        onChange={event => setValue(event.target.value)}
      />
    </div>
  )
}

function SwitchVariant({ initial, disabled, label }: { initial: boolean; disabled?: boolean; label?: string }) {
  const [checked, setChecked] = useState(initial)
  return <Switch checked={checked} onCheckedChange={setChecked} disabled={disabled} aria-label={label} />
}

function DialogFormVariant() {
  const [odometer, setOdometer] = useState('')
  const [purpose, setPurpose] = useState('')
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button preset="outline" size="sm">Start trip</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start trip</DialogTitle>
          <DialogDescription>Enter the starting odometer and an optional purpose.</DialogDescription>
        </DialogHeader>
        <TextInput
          label="Starting odometer"
          required
          inputMode="numeric"
          placeholder="0"
          value={odometer}
          onChange={event => setOdometer(event.target.value)}
        />
        <TextInput
          label="Trip purpose"
          placeholder="Client visit"
          value={purpose}
          onChange={event => setPurpose(event.target.value)}
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button preset="ghost" size="sm">Cancel</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button preset="default" size="sm">Start</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const CHIP_FILTERS = [
  { value: 'all', label: 'All', count: 24 },
  { value: 'waiting', label: 'Waiting', count: 3 },
  { value: 'ready', label: 'Ready', count: 12 },
  { value: 'picked-up', label: 'Picked up', count: 9 },
] as const

function SingleChipsVariant() {
  const [value, setValue] = useState<string>('ready')
  return (
    <ToggleGroup type="single" variant="chip" size="sm" value={value} onValueChange={setValue} aria-label="Status">
      {CHIP_FILTERS.map(filter => (
        <ToggleGroupItem key={filter.value} value={filter.value} count={filter.count}>
          {filter.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function MultipleChipsVariant() {
  const [value, setValue] = useState<string[]>(['waiting', 'ready'])
  return (
    <ToggleGroup type="multiple" variant="chip" size="sm" value={value} onValueChange={setValue} aria-label="Statuses">
      {CHIP_FILTERS.slice(1).map(filter => (
        <ToggleGroupItem key={filter.value} value={filter.value}>
          {filter.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function SegmentedVariant() {
  const [value, setValue] = useState<string>('left')
  return (
    <ToggleGroup type="single" size="sm" value={value} onValueChange={setValue} aria-label="Alignment">
      {(['Left', 'Center', 'Right'] as const).map(label => (
        <ToggleGroupItem key={label} value={label.toLowerCase()}>
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function CollapsibleWithFieldVariant() {
  const [open, setOpen] = useState(true)
  const [gateCode, setGateCode] = useState('')
  return (
    <div style={{ minWidth: 240 }}>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span>Delivery details</span>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} />
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
            <Text semantic="caption">Leave instructions for the courier.</Text>
            <TextInput
              size="sm"
              label="Gate code"
              placeholder="Optional"
              value={gateCode}
              onChange={event => setGateCode(event.target.value)}
            />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

export const COMPONENT_DETAILS: Record<string, ComponentDetail> = {
  Button: {
    summary: 'Six presets and three sizes, with loading, disabled and announced-disabled (aria-disabled) states.',
    variants: [
      { label: 'default', group: 'Presets', render: () => <Button preset="default" size="sm">Save</Button> },
      { label: 'outline', group: 'Presets', render: () => <Button preset="outline" size="sm">Cancel</Button> },
      { label: 'ghost', group: 'Presets', render: () => <Button preset="ghost" size="sm">Skip</Button> },
      { label: 'secondary', group: 'Presets', render: () => <Button preset="secondary" size="sm">Later</Button> },
      { label: 'destructive', group: 'Presets', render: () => <Button preset="destructive" size="sm">Delete</Button> },
      { label: 'link', group: 'Presets', render: () => <Button preset="link" size="sm">Learn more</Button> },
      { label: 'loading', group: 'States', render: () => <Button preset="default" size="sm" loading>Saving</Button> },
      { label: 'disabled', group: 'States', render: () => <Button preset="default" size="sm" disabled>Save</Button> },
      { label: 'aria-disabled', group: 'States', render: () => <AriaDisabledButton /> },
      { label: 'tight row', group: 'Checks', render: () => <TightRowButtonsVariant /> },
      { label: 'tight row (minTouchTarget)', group: 'Checks', render: () => <TightRowButtonsVariant /> },
    ],
    usage: `<Button
  preset="default"
  text="Save changes"
  onPress={handleSave}
/>

// Announced and dimmed but still pressable, so the press can say why:
<Button text="Publish" aria-disabled={!title} onPress={() => (title ? publish() : notify.info("Add a title first"))} />`,
  },

  TextInput: {
    summary: 'Labelled field with helper and error text, three variants, three sizes.',
    variants: [
      { label: 'outline', render: () => <div style={{ minWidth: 200 }}><TextInput size="sm" variant="outline" placeholder="Outline" aria-label="Outline" /></div> },
      { label: 'filled', render: () => <div style={{ minWidth: 200 }}><TextInput size="sm" variant="filled" placeholder="Filled" aria-label="Filled" /></div> },
      { label: 'underlined', render: () => <div style={{ minWidth: 200 }}><TextInput size="sm" variant="underlined" label="Underlined" placeholder="Type here" /></div> },
      { label: 'with label', render: () => <div style={{ minWidth: 200 }}><TextInput size="sm" label="Email" placeholder="you@example.com" /></div> },
      { label: 'leading icon', render: () => <div style={{ minWidth: 220 }}><TextInput size="sm" leftIcon="search" placeholder="Search orders" aria-label="Search orders" /></div> },
      { label: 'error', render: () => <TextInput size="sm" defaultValue="not-an-email" errorText="Enter a valid email" aria-label="Email with error" /> },
      { label: 'disabled', render: () => <TextInput size="sm" defaultValue="Locked" disabled aria-label="Locked" /> },
      { label: 'bundled font', group: 'Checks', render: () => <BundledFontFieldVariant /> },
    ],
    usage: `<TextInput
  label="Email"
  value={email}
  onChangeText={setEmail}
  keyboardType="email-address"
  errorText={errors.email}
/>`,
  },

  Switch: {
    summary: 'Controlled toggle with an optional iOS-styled variant.',
    variants: [
      { label: 'on', render: () => <SwitchVariant initial label="On" /> },
      { label: 'off', render: () => <SwitchVariant initial={false} label="Off" /> },
      { label: 'disabled', render: () => <SwitchVariant initial disabled label="Disabled" /> },
    ],
    usage: `const [enabled, setEnabled] = useState(false);

<Switch checked={enabled} onCheckedChange={setEnabled} />`,
  },

  Select: {
    summary: 'Portal-rendered picker with grouped items and three trigger sizes.',
    variants: [
      { label: 'sm', render: () => <Select size="sm" placeholder="Small" aria-label="Small"><SelectItem value="a" label="Option A" /></Select> },
      { label: 'md', render: () => <Select size="md" placeholder="Medium" aria-label="Medium"><SelectItem value="a" label="Option A" /></Select> },
      { label: 'lg', render: () => <Select size="lg" placeholder="Large" aria-label="Large"><SelectItem value="a" label="Option A" /></Select> },
    ],
    usage: `const [plan, setPlan] = useState<{ value: string; label: string }>();

<Select value={plan} onValueChange={setPlan}>
  <SelectTrigger>
    <SelectValue placeholder="Pick a plan" />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="starter" label="Starter" />
    <SelectItem value="pro" label="Pro" />
  </SelectContent>
</Select>`,
  },

  Dialog: {
    summary: 'Modal dialog, plus an AlertDialog variant for destructive confirms.',
    variants: [
      {
        label: 'dialog',
        render: () => (
          <Dialog>
            <DialogTrigger asChild>
              <Button preset="outline" size="sm">Open dialog</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete project?</DialogTitle>
                <DialogDescription>This can&apos;t be undone.</DialogDescription>
              </DialogHeader>
            </DialogContent>
          </Dialog>
        ),
      },
      { label: 'form', render: () => <DialogFormVariant /> },
      {
        label: 'alert',
        render: () => (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button preset="destructive" size="sm">Delete project</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialog.Header>
                <AlertDialogTitle>Delete project?</AlertDialogTitle>
                <AlertDialogDescription>This can&apos;t be undone.</AlertDialogDescription>
              </AlertDialog.Header>
              <AlertDialog.Footer>
                <AlertDialogCancel asChild>
                  <Button preset="ghost" size="sm">Cancel</Button>
                </AlertDialogCancel>
                <AlertDialogAction asChild>
                  <Button preset="destructive" size="sm">Delete</Button>
                </AlertDialogAction>
              </AlertDialog.Footer>
            </AlertDialogContent>
          </AlertDialog>
        ),
      },
    ],
    usage: `<Dialog>
  <DialogTrigger asChild>
    <Button preset="outline" text="Delete" />
  </DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Delete project?</DialogTitle>
      <DialogDescription>This can't be undone.</DialogDescription>
    </DialogHeader>
    <DialogFooter>
      <DialogClose asChild>
        <Button preset="ghost" text="Cancel" />
      </DialogClose>
      <Button preset="destructive" text="Delete" onPress={remove} />
    </DialogFooter>
  </DialogContent>
</Dialog>`,
  },

  BottomSheet: {
    summary: 'Native sheet on iOS and Android with snap points; a modal on web.',
    variants: [
      {
        label: 'default',
        render: () => (
          <BottomSheet>
            <BottomSheet.Trigger asChild>
              <Button preset="outline" size="sm">Open sheet</Button>
            </BottomSheet.Trigger>
            <BottomSheet.Content>
              <BottomSheet.Handle />
              <BottomSheet.Body>
                <Text>Swipe down or tap the backdrop to close.</Text>
              </BottomSheet.Body>
            </BottomSheet.Content>
          </BottomSheet>
        ),
      },
      {
        label: 'snap points',
        render: () => (
          <BottomSheet snapPoints={['30%', '70%']}>
            <BottomSheet.Trigger asChild>
              <Button preset="outline" size="sm">30% / 70%</Button>
            </BottomSheet.Trigger>
            <BottomSheet.Content>
              <BottomSheet.Handle />
              <BottomSheet.Body>
                <Text>Two detents. Drag the handle to switch.</Text>
              </BottomSheet.Body>
            </BottomSheet.Content>
          </BottomSheet>
        ),
      },
    ],
    usage: `<BottomSheet snapPoints={["50%", "90%"]}>
  <BottomSheet.Trigger asChild>
    <Button text="Share" />
  </BottomSheet.Trigger>
  <BottomSheet.Content>
    <BottomSheet.Handle />
    <BottomSheet.Body>{children}</BottomSheet.Body>
  </BottomSheet.Content>
</BottomSheet>`,
  },

  Tabs: {
    summary: 'Underline or pill tabs with matched content panels.',
    variants: [
      {
        label: 'underline',
        render: () => (
          <div style={{ minWidth: 220 }}>
            <Tabs value="day" onValueChange={() => {}} variant="underline">
              <TabsList>
                <TabsTrigger value="day">Day</TabsTrigger>
                <TabsTrigger value="week">Week</TabsTrigger>
              </TabsList>
              <TabsContent value="day"><Text size="base">Today&apos;s activity.</Text></TabsContent>
            </Tabs>
          </div>
        ),
      },
      {
        label: 'pill',
        render: () => (
          <div style={{ minWidth: 220 }}>
            <Tabs value="week" onValueChange={() => {}} variant="pill">
              <TabsList>
                <TabsTrigger value="day">Day</TabsTrigger>
                <TabsTrigger value="week">Week</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        ),
      },
    ],
    usage: `const [tab, setTab] = useState("account");

<Tabs value={tab} onValueChange={setTab} variant="pill">
  <TabsList>
    <TabsTrigger value="account">
      <TabsTrigger.Text>Account</TabsTrigger.Text>
    </TabsTrigger>
    <TabsTrigger value="billing">
      <TabsTrigger.Text>Billing</TabsTrigger.Text>
    </TabsTrigger>
  </TabsList>
  <TabsContent value="account">{...}</TabsContent>
  <TabsContent value="billing">{...}</TabsContent>
</Tabs>`,
  },

  Badge: {
    summary: 'Inline status pill. The tinted variant takes a tone for status that sits in content.',
    variants: [
      { label: 'default', render: () => <Badge text="Active" /> },
      { label: 'secondary', render: () => <Badge variant="secondary" text="Draft" /> },
      { label: 'outline', render: () => <Badge variant="outline" text="Beta" /> },
      { label: 'destructive', render: () => <Badge variant="destructive" text="Failed" /> },
      { label: 'tinted success', render: () => <Badge variant="tinted" tone="success" text="Paid" /> },
      { label: 'tinted warning', render: () => <Badge variant="tinted" tone="warning" text="Due soon" /> },
      { label: 'tinted info', render: () => <Badge variant="tinted" tone="info" text="In transit" /> },
      { label: 'tinted destructive', render: () => <Badge variant="tinted" tone="destructive" text="Overdue" /> },
      { label: 'tinted neutral', render: () => <Badge variant="tinted" tone="neutral" text="Archived" /> },
    ],
    usage: '<Badge variant="tinted" tone="success" text="Paid" />',
  },

  ToggleGroup: {
    summary: 'Single or multi toggle groups: a joined segmented row, or filter chips that wrap.',
    variants: [
      { label: 'chip, single', render: () => <SingleChipsVariant /> },
      { label: 'chip, multiple', render: () => <MultipleChipsVariant /> },
      { label: 'default', render: () => <SegmentedVariant /> },
    ],
    usage: `const [filter, setFilter] = useState<string | undefined>("ready");

<ToggleGroup type="single" variant="chip" value={filter} onValueChange={setFilter}>
  <ToggleGroupItem value="waiting" count={3}>
    <SansSerifText>Waiting</SansSerifText>
  </ToggleGroupItem>
  <ToggleGroupItem value="ready" count={12}>
    <SansSerifText>Ready</SansSerifText>
  </ToggleGroupItem>
</ToggleGroup>`,
  },

  Card: {
    summary:
      'One item in a collection (a feed entry, a grid tile) or a single tappable object, with header, content, and footer slots. Not a layout box: group rows with ItemGroup instead.',
    variants: [
      {
        label: 'default',
        render: () => (
          <div style={{ minWidth: 200 }}>
            <Card>
              <CardHeader>
                <CardTitle>Weekly report</CardTitle>
                <CardDescription>Updated 2h ago</CardDescription>
              </CardHeader>
            </Card>
          </div>
        ),
      },
      {
        label: 'outline',
        render: () => (
          <div style={{ minWidth: 200 }}>
            <Card variant="outline">
              <CardContent><Text size="base">No shadow, visible border.</Text></CardContent>
            </Card>
          </div>
        ),
      },
      {
        label: 'ghost',
        render: () => (
          <div style={{ minWidth: 200 }}>
            <Card variant="ghost">
              <CardContent><Text size="base">Transparent surface.</Text></CardContent>
            </Card>
          </div>
        ),
      },
      {
        label: 'pressable',
        render: () => (
          <div style={{ minWidth: 200 }}>
            <Card onClick={() => {}}>
              <CardHeader>
                <CardTitle>Open report</CardTitle>
                <CardDescription>Presses dim; keyboard focus shows the ring.</CardDescription>
              </CardHeader>
            </Card>
          </div>
        ),
      },
    ],
    usage: `<Card>
  <CardHeader>
    <CardTitle>Weekly report</CardTitle>
    <CardDescription>Updated 2h ago</CardDescription>
  </CardHeader>
  <CardContent>{children}</CardContent>
  <CardFooter>
    <Button text="Open" onPress={open} />
  </CardFooter>
</Card>`,
  },

  Item: {
    summary:
      'List and settings rows. Stack them in an ItemGroup: full-width rows, hairlines inset under the title, no box around the group.',
    variants: [
      {
        label: 'ItemGroup',
        render: () => (
          <div style={{ minWidth: 260 }}>
            <ItemGroup title="Account" footer="Signed in as jane@example.com">
              <Item onClick={() => {}}>
                <ItemMedia><Icon name="user" size={18} /></ItemMedia>
                <ItemContent><ItemTitle>Edit profile</ItemTitle></ItemContent>
                <ItemActions><Icon name="chevron-right" size={18} /></ItemActions>
              </Item>
              <Item>
                <ItemMedia><Icon name="bell" size={18} /></ItemMedia>
                <ItemContent><ItemTitle>Notifications</ItemTitle></ItemContent>
                <ItemActions><SwitchVariant initial label="Notifications" /></ItemActions>
              </Item>
            </ItemGroup>
          </div>
        ),
      },
      {
        label: 'without media',
        render: () => (
          <div style={{ minWidth: 260 }}>
            <ItemGroup title="About">
              <Item>
                <ItemContent><ItemTitle>Version</ItemTitle></ItemContent>
                <ItemActions><ItemDescription>2.1.0</ItemDescription></ItemActions>
              </Item>
              <Item>
                <ItemContent><ItemTitle>Build</ItemTitle></ItemContent>
                <ItemActions><ItemDescription>2026.09.25</ItemDescription></ItemActions>
              </Item>
            </ItemGroup>
          </div>
        ),
      },
    ],
    usage: `<ItemGroup title="Account" footer="Signed in as jane@example.com">
  <Item onPress={openProfile}>
    <ItemMedia icon="user" />
    <ItemContent>
      <ItemTitle>Edit profile</ItemTitle>
    </ItemContent>
    <ItemActions>
      <Icon name="chevron-right" size={18} color="mutedForeground" />
    </ItemActions>
  </Item>
  <Item>
    <ItemMedia icon="bell" />
    <ItemContent>
      <ItemTitle>Notifications</ItemTitle>
    </ItemContent>
    <ItemActions>
      <Switch checked={enabled} onCheckedChange={setEnabled} />
    </ItemActions>
  </Item>
</ItemGroup>`,
  },

  Collapsible: {
    summary: 'One-off disclosure with animated height on every platform.',
    variants: [
      { label: 'open with field', render: () => <CollapsibleWithFieldVariant /> },
    ],
    usage: `<Collapsible defaultOpen>
  <CollapsibleTrigger>
    <SansSerifText>Delivery details</SansSerifText>
  </CollapsibleTrigger>
  <CollapsibleContent>
    <TextInput label="Gate code" placeholder="Optional" />
  </CollapsibleContent>
</Collapsible>`,
  },

  SegmentedControl: {
    summary: 'Platform segmented control at md; kit-drawn at lg, as tall as a touch target (44 pt, 48 dp on Android).',
    variants: [
      {
        label: 'md',
        render: () => (
          <div style={{ minWidth: 220 }}>
            <SegmentedControl values={['Day', 'Week', 'Month']} defaultValue="Day" aria-label="Range" />
          </div>
        ),
      },
      {
        label: 'lg (touch target)',
        render: () => (
          <div style={{ minWidth: 220 }}>
            <SegmentedControl size="lg" values={['Day', 'Week', 'Month']} defaultValue="Day" aria-label="Large range" />
          </div>
        ),
      },
    ],
    usage: `<SegmentedControl
  values={["Day", "Week", "Month"]}
  value={range}
  onValueChange={setRange}
/>`,
  },

  StatCard: {
    summary:
      'Metric tile: label, large value, optional unit and change line. A Card, so use it for tiles in a scrolling metrics rail or one tappable metric.',
    variants: [
      { label: 'with unit', render: () => <div style={{ minWidth: 150 }}><StatCard label="Open orders" value="14" unit="to ship" /></div> },
      { label: 'narrow wrap', render: () => <div style={{ width: 108 }}><StatCard label="Open orders" value="14" unit="to ship" /></div> },
      { label: 'up', render: () => <div style={{ minWidth: 150 }}><StatCard label="Revenue" value="48.2" unit="k" change={{ value: '+12.5%', direction: 'up' }} /></div> },
      { label: 'down', render: () => <div style={{ minWidth: 150 }}><StatCard label="Churn" value="1.9" unit="%" change={{ value: '-0.3%', direction: 'down' }} /></div> },
      { label: 'with icon', render: () => <div style={{ minWidth: 150 }}><StatCard label="NPS" value={62} icon="face-slightly-smiling" change={{ value: '+4', direction: 'neutral' }} /></div> },
    ],
    variantsNote: 'Sample figures, not live data',
    usage: `<StatCard
  label="Revenue"
  value="48.2"
  unit="k"
  change={{ value: "+12.5%", direction: "up" }}
/>`,
  },
}

const CHECKS_GROUP = 'Checks'

export function groupVariants(variants: ComponentVariant[]): { group: string | null; variants: ComponentVariant[] }[] {
  const groups: { group: string | null; variants: ComponentVariant[] }[] = []
  for (const variant of variants) {
    const name = variant.group ?? null
    const existing = groups.find(entry => entry.group === name)
    if (existing) existing.variants.push(variant)
    else groups.push({ group: name, variants: [variant] })
  }
  const rank = (group: string | null) => (group === null ? 0 : group === CHECKS_GROUP ? 2 : 1)
  return groups.sort((a, b) => rank(a.group) - rank(b.group))
}

export function getComponentDetail(id: string): ComponentDetail | null {
  return COMPONENT_DETAILS[id] ?? null
}

export function importSnippet(id: string, importPath: string): string {
  return `import { ${id} } from "${importPath}";`
}
