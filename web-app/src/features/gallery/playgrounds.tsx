/**
 * Component playgrounds for `/components/<id>`, ported from Expo's
 * `client/showcase/playgrounds/{actions,inputs,display}.tsx`.
 */
import { useState } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import square from '@/assets/media/square.jpg?url'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  AnimatedView,
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Carousel,
  Checkbox,
  Drawer,
  EmptyState,
  Icon,
  IconButton,
  Image,
  InputOTP,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
  Label,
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
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
  TextInput,
  ThemeSelector,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
  ToggleIcon,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@mrmeg/web-ui'

import type { ReactElement } from 'react'

import {
  choice,
  definePlayground as defineGenericPlayground,
  jsx,
  number,
  raw,
  text,
  toggle,
  type AnyPlayground as GenericAnyPlayground,
  type Control,
  type PlaygroundSpec,
} from '@/client/logic/showcase/playground'

type AnyPlayground = GenericAnyPlayground<ReactElement>

function definePlayground<const C extends Record<string, Control>>(
  spec: PlaygroundSpec<C, ReactElement>,
): AnyPlayground {
  return defineGenericPlayground(spec)
}

const round2 = (value: number) => Math.round(value * 100) / 100
const indent = (code: string, levels = 1) =>
  code.split('\n').map(line => (line ? `${'  '.repeat(levels)}${line}` : line)).join('\n')

function SwitchDemo({ variant, disabled, loading }: { variant: 'default' | 'ios'; disabled: boolean; loading: boolean }) {
  const [checked, setChecked] = useState(true)
  return (
    <Switch
      checked={checked}
      onCheckedChange={setChecked}
      variant={variant}
      disabled={disabled}
      loading={loading}
      aria-label="Notifications"
    />
  )
}

function CheckboxDemo(props: { size: 'sm' | 'md' | 'lg'; label: string; required: boolean; error: boolean; disabled: boolean }) {
  const [checked, setChecked] = useState(true)
  return <Checkbox checked={checked} onCheckedChange={setChecked} {...props} />
}

function InputOTPDemo({
  length,
  secureTextEntry,
  error,
  disabled,
}: {
  length: number
  secureTextEntry: boolean
  error: boolean
  disabled: boolean
}) {
  const [code, setCode] = useState('')
  return (
    <InputOTP
      value={code.slice(0, length)}
      onValueChange={setCode}
      length={length}
      secure={secureTextEntry}
      error={error}
      errorText={error ? 'That code has expired' : undefined}
      disabled={disabled}
    />
  )
}

function RadioGroupDemo(props: { size: 'sm' | 'md' | 'lg'; error: boolean; disabled: boolean }) {
  const [plan, setPlan] = useState('monthly')
  return (
    <RadioGroup value={plan} onValueChange={setPlan} aria-label="Plan" {...props}>
      <RadioGroupItem value="monthly" label="Monthly" />
      <RadioGroupItem value="yearly" label="Yearly" />
    </RadioGroup>
  )
}

function SelectDemo({ size, error, disabled }: { size: 'sm' | 'md' | 'lg'; error: boolean; disabled: boolean }) {
  const [plan, setPlan] = useState<string | undefined>()
  return (
    <Select value={plan} onValueChange={setPlan} size={size} error={error} disabled={disabled} placeholder="Pick a plan" aria-label="Plan">
      <SelectItem value="starter" label="Starter" />
      <SelectItem value="pro" label="Pro" />
    </Select>
  )
}

function SliderDemo(props: { step: number; showValue: boolean; disabled: boolean }) {
  const [volume, setVolume] = useState(60)
  return <Slider value={volume} onValueChange={setVolume} aria-label="Volume" {...props} />
}

function ToggleDemo({
  variant,
  size,
  shape,
  iconOnly,
  disabled,
}: {
  variant: 'default' | 'outline'
  size: 'sm' | 'default' | 'lg'
  shape: 'default' | 'square' | 'circle'
  iconOnly: boolean
  disabled: boolean
}) {
  const [pressed, setPressed] = useState(false)
  return (
    <Toggle
      pressed={pressed}
      onPressedChange={setPressed}
      variant={variant}
      size={size}
      shape={shape}
      iconOnly={iconOnly}
      aria-label={iconOnly ? 'Bold' : undefined}
      disabled={disabled}
    >
      {iconOnly ? <ToggleIcon name="letter-b" /> : 'Bold'}
    </Toggle>
  )
}

const FILTERS = [
  { value: 'ready', label: 'Ready' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'done', label: 'Done' },
] as const

function SingleToggleGroupDemo(props: { variant: 'default' | 'outline' | 'chip'; size: 'sm' | 'default' | 'lg'; disabled: boolean }) {
  const [filter, setFilter] = useState<string>('ready')
  return (
    <ToggleGroup type="single" value={filter} onValueChange={setFilter} aria-label="Filter" {...props}>
      {FILTERS.map(item => (
        <ToggleGroupItem key={item.value} value={item.value}>{item.label}</ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function MultipleToggleGroupDemo(props: { variant: 'default' | 'outline' | 'chip'; size: 'sm' | 'default' | 'lg'; disabled: boolean }) {
  const [filters, setFilters] = useState<string[]>(['ready'])
  return (
    <ToggleGroup type="multiple" value={filters} onValueChange={setFilters} aria-label="Filters" {...props}>
      {FILTERS.map(item => (
        <ToggleGroupItem key={item.value} value={item.value}>{item.label}</ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function SegmentedControlDemo(props: { size: 'md' | 'lg'; disabled: boolean }) {
  const [view, setView] = useState('List')
  return <SegmentedControl values={['List', 'Grid', 'Map']} value={view} onValueChange={setView} aria-label="View" {...props} />
}

function TabsDemo(props: { variant: 'underline' | 'pill'; size: 'sm' | 'md' }) {
  const [tab, setTab] = useState('day')
  return (
    <Tabs value={tab} onValueChange={setTab} {...props}>
      <TabsList>
        <TabsTrigger value="day">Day</TabsTrigger>
        <TabsTrigger value="week">Week</TabsTrigger>
        <TabsTrigger value="month">Month</TabsTrigger>
      </TabsList>
      <TabsContent value="day"><Text size="base">Today&apos;s events</Text></TabsContent>
      <TabsContent value="week"><Text size="base">This week&apos;s events</Text></TabsContent>
      <TabsContent value="month"><Text size="base">This month&apos;s events</Text></TabsContent>
    </Tabs>
  )
}

function PopoverCheckbox() {
  const [unreadOnly, setUnreadOnly] = useState(false)
  return <Checkbox checked={unreadOnly} onCheckedChange={setUnreadOnly} label="Only unread" />
}

const ACCORDION_ITEMS = (
  <>
    <AccordionItem value="billing">
      <AccordionTrigger>How does billing work?</AccordionTrigger>
      <AccordionContent>Monthly or yearly, cancel anytime.</AccordionContent>
    </AccordionItem>
    <AccordionItem value="cancel">
      <AccordionTrigger>Can I cancel anytime?</AccordionTrigger>
      <AccordionContent>Yes, from settings.</AccordionContent>
    </AccordionItem>
  </>
)

const RADIO_CHILDREN = `<RadioGroupItem value="monthly" label="Monthly" />
<RadioGroupItem value="yearly" label="Yearly" />`

const TOGGLE_GROUP_CHILDREN = `<ToggleGroupItem value="ready"><StyledText>Ready</StyledText></ToggleGroupItem>
<ToggleGroupItem value="waiting"><StyledText>Waiting</StyledText></ToggleGroupItem>
<ToggleGroupItem value="done"><StyledText>Done</StyledText></ToggleGroupItem>`

const TABS_CHILDREN = `<TabsList>
  <TabsTrigger value="day"><TabsTrigger.Text>Day</TabsTrigger.Text></TabsTrigger>
  <TabsTrigger value="week"><TabsTrigger.Text>Week</TabsTrigger.Text></TabsTrigger>
  <TabsTrigger value="month"><TabsTrigger.Text>Month</TabsTrigger.Text></TabsTrigger>
</TabsList>
<TabsContent value="day"><SansSerifText>Today's events</SansSerifText></TabsContent>
<TabsContent value="week"><SansSerifText>This week's events</SansSerifText></TabsContent>
<TabsContent value="month"><SansSerifText>This month's events</SansSerifText></TabsContent>`

const ACCORDION_CHILDREN = `<AccordionItem value="billing">
  <AccordionTrigger><SansSerifText>How does billing work?</SansSerifText></AccordionTrigger>
  <AccordionContent><SansSerifText>Monthly or yearly, cancel anytime.</SansSerifText></AccordionContent>
</AccordionItem>
<AccordionItem value="cancel">
  <AccordionTrigger><SansSerifText>Can I cancel anytime?</SansSerifText></AccordionTrigger>
  <AccordionContent><SansSerifText>Yes, from settings.</SansSerifText></AccordionContent>
</AccordionItem>`

const CAROUSEL_SLIDES = ['First slide', 'Second slide', 'Third slide']

export const PLAYGROUNDS: Record<string, AnyPlayground> = {
  // ── Actions ─────────────────────────────────────────────────────────────
  Button: definePlayground({
    layout: 'fill',
    controls: {
      preset: choice('Preset', ['default', 'outline', 'ghost', 'secondary', 'destructive', 'link']),
      size: choice('Size', ['sm', 'md', 'lg'], 'md'),
      text: text('Text', 'Save changes'),
      loading: toggle('Loading'),
      disabled: toggle('Disabled'),
      fullWidth: toggle('Full width'),
    },
    render: ({ preset, size, text: label, loading, disabled, fullWidth }) => (
      <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
        <Button
          preset={preset}
          size={size}
          loading={loading}
          disabled={disabled}
          fullWidth={fullWidth}
        >
          {label}
        </Button>
      </div>
    ),
    code: ({ preset, size, text: label, loading, disabled, fullWidth }) =>
      jsx(
        'Button',
        { preset, size, text: label, loading, disabled, fullWidth, onPress: raw('handleSave') },
        { defaults: { preset: 'default', size: 'md', loading: false, disabled: false, fullWidth: false } },
      ),
  }),

  IconButton: definePlayground({
    controls: {
      preset: choice('Preset', ['ghost', 'outline', 'default', 'secondary', 'destructive']),
      size: choice('Size', ['sm', 'md', 'lg'], 'md'),
      shape: choice('Shape', ['square', 'circle']),
      disabled: toggle('Disabled'),
    },
    render: ({ preset, size, shape, disabled }) => (
      <IconButton
        icon="share"
        label="Share"
        preset={preset}
        size={size}
        disabled={disabled}
        style={shape === 'circle' ? { borderRadius: 'var(--radius-full)' } : undefined}
      />
    ),
    code: ({ preset, size, shape, disabled }) =>
      jsx(
        'IconButton',
        { icon: 'share', accessibilityLabel: 'Share', preset, size, shape, disabled, onPress: raw('share') },
        { defaults: { preset: 'ghost', size: 'md', shape: 'square', disabled: false } },
      ),
  }),

  Badge: definePlayground({
    controls: {
      variant: choice('Variant', ['default', 'secondary', 'outline', 'destructive', 'tinted']),
      tone: choice('Tone', ['neutral', 'success', 'warning', 'info', 'destructive']),
      text: text('Text', 'Active'),
    },
    render: ({ variant, tone, text: label }) => <Badge variant={variant} tone={tone} text={label} />,
    code: ({ variant, tone, text: label }) =>
      jsx(
        'Badge',
        { variant, tone: variant === 'tinted' ? tone : undefined, text: label },
        { defaults: { variant: 'default', tone: 'neutral' } },
      ),
  }),

  Switch: definePlayground({
    controls: {
      variant: choice('Variant', ['default', 'ios']),
      loading: toggle('Loading'),
      disabled: toggle('Disabled'),
    },
    render: ({ variant, loading, disabled }) => <SwitchDemo variant={variant} loading={loading} disabled={disabled} />,
    code: ({ variant, loading, disabled }) =>
      `const [enabled, setEnabled] = useState(true);\n\n${jsx(
        'Switch',
        { checked: raw('enabled'), onCheckedChange: raw('setEnabled'), variant, loading, disabled },
        { defaults: { variant: 'default', loading: false, disabled: false } },
      )}`,
  }),

  // ── Inputs ──────────────────────────────────────────────────────────────
  Checkbox: definePlayground({
    controls: {
      size: choice('Size', ['sm', 'md', 'lg'], 'md'),
      label: text('Label', 'Remember me'),
      required: toggle('Required'),
      error: toggle('Error'),
      disabled: toggle('Disabled'),
    },
    render: values => <CheckboxDemo {...values} />,
    code: ({ size, label, required, error, disabled }) =>
      `const [checked, setChecked] = useState(true);\n\n${jsx(
        'Checkbox',
        { checked: raw('checked'), onCheckedChange: raw('setChecked'), label, size, required, error, disabled },
        { defaults: { size: 'md', required: false, error: false, disabled: false } },
      )}`,
  }),

  InputOTP: definePlayground({
    controls: {
      length: number('Length', { min: 4, max: 8 }, 6),
      secureTextEntry: toggle('Masked'),
      error: toggle('Error'),
      disabled: toggle('Disabled'),
    },
    render: values => <InputOTPDemo {...values} />,
    code: ({ length, secureTextEntry, error, disabled }) =>
      `const [code, setCode] = useState("");\n\n${jsx(
        'InputOTP',
        {
          value: raw('code'),
          onChangeText: raw('setCode'),
          onComplete: raw('verify'),
          length,
          secureTextEntry,
          error,
          errorText: error ? 'That code has expired' : undefined,
          disabled,
        },
        { defaults: { length: 6, secureTextEntry: false, error: false, disabled: false } },
      )}`,
  }),

  RadioGroup: definePlayground({
    controls: {
      size: choice('Size', ['sm', 'md', 'lg'], 'md'),
      error: toggle('Error'),
      disabled: toggle('Disabled'),
    },
    render: values => <RadioGroupDemo {...values} />,
    code: ({ size, error, disabled }) =>
      `const [plan, setPlan] = useState("monthly");\n\n${jsx(
        'RadioGroup',
        { value: raw('plan'), onValueChange: raw('setPlan'), size, error, disabled },
        { defaults: { size: 'md', error: false, disabled: false }, children: RADIO_CHILDREN },
      )}`,
  }),

  Select: definePlayground({
    controls: {
      size: choice('Size', ['sm', 'md', 'lg'], 'md'),
      error: toggle('Error'),
      disabled: toggle('Disabled'),
    },
    render: values => <SelectDemo {...values} />,
    code: ({ size, error, disabled }) => {
      const trigger = jsx('SelectTrigger', { size, error }, {
        defaults: { size: 'md', error: false },
        children: jsx('SelectValue', { size, placeholder: 'Pick a plan' }, { defaults: { size: 'md' } }),
      })
      const content = jsx('SelectContent', {}, {
        children: '<SelectItem value="starter" label="Starter" />\n<SelectItem value="pro" label="Pro" />',
      })
      return `const [plan, setPlan] = useState<{ value: string; label: string }>();\n\n${jsx(
        'Select',
        { value: raw('plan'), onValueChange: raw('setPlan'), disabled },
        { defaults: { disabled: false }, children: `${trigger}\n${content}` },
      )}`
    },
  }),

  Slider: definePlayground({
    layout: 'fill',
    controls: {
      step: number('Step', { min: 1, max: 25 }, 1),
      showValue: toggle('Show value'),
      disabled: toggle('Disabled'),
    },
    render: values => <SliderDemo {...values} />,
    code: ({ step, showValue, disabled }) =>
      `const [volume, setVolume] = useState(60);\n\n${jsx(
        'Slider',
        { value: raw('volume'), onValueChange: raw('setVolume'), step, showValue, disabled },
        { defaults: { step: 1, showValue: false, disabled: false } },
      )}`,
  }),

  TextInput: definePlayground({
    layout: 'fill',
    controls: {
      variant: choice('Variant', ['outline', 'filled', 'underlined']),
      size: choice('Size', ['sm', 'md', 'lg'], 'md'),
      label: text('Label', 'Email'),
      error: toggle('Error'),
      disabled: toggle('Disabled'),
    },
    render: ({ variant, size, label, error, disabled }) => (
      <TextInput
        variant={variant}
        size={size}
        label={label}
        placeholder="you@example.com"
        autoCapitalize="none"
        type="email"
        errorText={error ? 'Enter a valid email address' : undefined}
        disabled={disabled}
      />
    ),
    code: ({ variant, size, label, error, disabled }) =>
      jsx(
        'TextInput',
        {
          variant,
          size,
          label,
          placeholder: 'you@example.com',
          autoCapitalize: 'none',
          keyboardType: 'email-address',
          errorText: error ? 'Enter a valid email address' : undefined,
          editable: !disabled,
        },
        { defaults: { variant: 'outline', size: 'md', editable: true } },
      ),
  }),

  Toggle: definePlayground({
    controls: {
      variant: choice('Variant', ['default', 'outline']),
      size: choice('Size', ['sm', 'default', 'lg'], 'default'),
      shape: choice('Shape', ['default', 'square', 'circle']),
      iconOnly: toggle('Icon only'),
      disabled: toggle('Disabled'),
    },
    render: values => <ToggleDemo {...values} />,
    code: ({ variant, size, shape, iconOnly, disabled }) =>
      `const [bold, setBold] = useState(false);\n\n${jsx(
        'Toggle',
        {
          pressed: raw('bold'),
          onPressedChange: raw('setBold'),
          variant,
          size,
          shape,
          iconOnly,
          accessibilityLabel: iconOnly ? 'Bold' : undefined,
          disabled,
        },
        {
          defaults: { variant: 'default', size: 'default', shape: 'default', iconOnly: false, disabled: false },
          children: iconOnly ? '<ToggleIcon name="letter-b" />' : '<StyledText>Bold</StyledText>',
        },
      )}`,
  }),

  ToggleGroup: definePlayground({
    controls: {
      variant: choice('Variant', ['default', 'outline', 'chip']),
      type: choice('Type', ['single', 'multiple']),
      size: choice('Size', ['sm', 'default', 'lg'], 'default'),
      disabled: toggle('Disabled'),
    },
    render: ({ type, ...look }) =>
      type === 'single' ? <SingleToggleGroupDemo {...look} /> : <MultipleToggleGroupDemo {...look} />,
    code: ({ variant, type, size, disabled }) => {
      const state =
        type === 'single'
          ? 'const [filter, setFilter] = useState<string | undefined>("ready");'
          : 'const [filters, setFilters] = useState<string[]>(["ready"]);'
      const [value, setter] = type === 'single' ? ['filter', 'setFilter'] : ['filters', 'setFilters']
      return `${state}\n\n${jsx(
        'ToggleGroup',
        { type, variant, size, value: raw(value), onValueChange: raw(setter), disabled },
        { defaults: { variant: 'default', size: 'default', disabled: false }, children: TOGGLE_GROUP_CHILDREN },
      )}`
    },
  }),

  SegmentedControl: definePlayground({
    layout: 'fill',
    controls: {
      size: choice('Size', ['md', 'lg']),
      disabled: toggle('Disabled'),
    },
    render: values => <SegmentedControlDemo {...values} />,
    code: ({ size, disabled }) =>
      `const [view, setView] = useState("List");\n\n${jsx(
        'SegmentedControl',
        { values: raw('["List", "Grid", "Map"]'), value: raw('view'), onValueChange: raw('setView'), size, disabled },
        { defaults: { size: 'md', disabled: false } },
      )}`,
  }),

  Tabs: definePlayground({
    layout: 'fill',
    controls: {
      variant: choice('Variant', ['underline', 'pill']),
      size: choice('Size', ['sm', 'md'], 'md'),
    },
    render: values => <TabsDemo {...values} />,
    code: ({ variant, size }) =>
      `const [tab, setTab] = useState("day");\n\n${jsx(
        'Tabs',
        { value: raw('tab'), onValueChange: raw('setTab'), variant, size },
        { defaults: { variant: 'underline', size: 'md' }, children: TABS_CHILDREN },
      )}`,
  }),

  Accordion: definePlayground({
    layout: 'fill',
    controls: {
      type: choice('Type', ['single', 'multiple']),
      collapsible: toggle('Collapsible', true),
      disabled: toggle('Disabled'),
    },
    render: ({ type, collapsible, disabled }) =>
      type === 'single' ? (
        <Accordion key="single" type="single" collapsible={collapsible} defaultValue="billing" disabled={disabled}>
          {ACCORDION_ITEMS}
        </Accordion>
      ) : (
        <Accordion key="multiple" type="multiple" defaultValue={['billing']} disabled={disabled}>
          {ACCORDION_ITEMS}
        </Accordion>
      ),
    code: ({ type, collapsible, disabled }) =>
      jsx(
        'Accordion',
        {
          type,
          collapsible: type === 'single' ? collapsible : undefined,
          defaultValue: type === 'single' ? 'billing' : raw('["billing"]'),
          disabled,
        },
        { defaults: { collapsible: false, disabled: false }, children: ACCORDION_CHILDREN },
      ),
  }),

  ThemeSelector: definePlayground({
    layout: 'fill',
    controls: {
      showLabels: toggle('Show labels'),
      disabled: toggle('Disabled'),
    },
    render: ({ showLabels, disabled }) => (
      <div style={showLabels ? { width: '100%' } : { display: 'flex', justifyContent: 'center' }}>
        <ThemeSelector showLabels={showLabels} disabled={disabled} aria-label="Theme" />
      </div>
    ),
    code: ({ showLabels, disabled }) =>
      jsx('ThemeSelector', { showLabels, disabled }, { defaults: { showLabels: false, disabled: false } }),
  }),

  // ── Display / Feedback / Layout / Typography / Overlay ──────────────────
  Progress: definePlayground({
    layout: 'fill',
    controls: {
      variant: choice('Variant', ['default', 'accent', 'destructive']),
      size: choice('Size', ['sm', 'md', 'lg'], 'md'),
      value: number('Value', { min: 0, max: 100, step: 5 }, 60),
      indeterminate: toggle('Indeterminate'),
    },
    render: ({ variant, size, value, indeterminate }) => (
      <Progress variant={variant} size={size} value={indeterminate ? undefined : value} aria-label="Progress" />
    ),
    code: ({ variant, size, value, indeterminate }) =>
      jsx(
        'Progress',
        { value: indeterminate ? undefined : value, variant, size },
        { defaults: { variant: 'default', size: 'md' } },
      ),
  }),

  Skeleton: definePlayground({
    controls: {
      width: number('Width', { min: 24, max: 280, step: 8 }, 200),
      height: number('Height', { min: 8, max: 96, step: 4 }, 20),
      circle: toggle('Circle'),
    },
    render: ({ width, height, circle }) => (
      <Skeleton width={circle ? height : width} height={height} radius={circle ? 'full' : 'sm'} />
    ),
    code: ({ width, height, circle }) =>
      jsx('Skeleton', { width: circle ? undefined : width, height, circle }, { defaults: { height: 20, circle: false } }),
  }),

  EmptyState: definePlayground({
    layout: 'fill',
    controls: {
      icon: choice('Icon', ['inbox', 'search', 'folder']),
      title: text('Title', 'No results yet'),
      actionLabel: text('Action', 'Clear search'),
    },
    render: ({ icon, title, actionLabel }) => (
      <EmptyState
        icon={icon}
        title={title}
        description="Try a different search."
        action={actionLabel ? <Button preset="outline" size="sm">{actionLabel}</Button> : undefined}
      />
    ),
    code: ({ icon, title, actionLabel }) =>
      jsx('EmptyState', {
        icon,
        title,
        description: 'Try a different search.',
        actionLabel: actionLabel || undefined,
        onAction: actionLabel ? raw('clearSearch') : undefined,
      }),
  }),

  Avatar: definePlayground({
    controls: {
      size: choice('Size', ['sm', 'md', 'lg'], 'md'),
      shape: choice('Shape', ['circle', 'square']),
      name: text('Name', 'Sample user'),
      image: toggle('Image'),
    },
    render: ({ size, shape, name, image }) => (
      <Avatar size={size} shape={shape} name={name || undefined} src={image ? square : undefined} />
    ),
    code: ({ size, shape, name, image }) =>
      jsx(
        'Avatar',
        {
          source: image ? raw('require("@/assets/media/square.jpg")') : undefined,
          name: name || undefined,
          size,
          shape,
        },
        { defaults: { size: 'md', shape: 'circle' } },
      ),
  }),

  Card: definePlayground({
    layout: 'fill',
    controls: {
      variant: choice('Variant', ['default', 'outline', 'ghost']),
      pressable: toggle('Pressable'),
      disabled: toggle('Disabled'),
    },
    render: ({ variant, pressable, disabled }) => (
      <Card variant={variant} onClick={pressable ? () => {} : undefined} disabled={disabled}>
        <CardHeader>
          <CardTitle>Weekly report</CardTitle>
          <CardDescription>Updated every Monday</CardDescription>
        </CardHeader>
        <CardContent>
          <Text>Sample text for the body of the card.</Text>
        </CardContent>
      </Card>
    ),
    code: ({ variant, pressable, disabled }) =>
      jsx(
        'Card',
        { variant, onPress: pressable ? raw('openReport') : undefined, disabled: pressable ? disabled : undefined },
        {
          defaults: { variant: 'default', disabled: false },
          children: [
            '<CardHeader>',
            '  <CardTitle>Weekly report</CardTitle>',
            '  <CardDescription>Updated every Monday</CardDescription>',
            '</CardHeader>',
            '<CardContent>',
            '  <BodyText>Sample text for the body of the card.</BodyText>',
            '</CardContent>',
          ].join('\n'),
        },
      ),
  }),

  Item: definePlayground({
    layout: 'fill',
    controls: {
      pressable: toggle('Pressable', true),
      disabled: toggle('Disabled'),
    },
    render: ({ pressable, disabled }) => (
      <Item onClick={pressable ? () => {} : undefined} disabled={disabled}>
        <ItemMedia>
          <Icon name="bell" size={18} />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>Notifications</ItemTitle>
          <ItemDescription>Push and email alerts</ItemDescription>
        </ItemContent>
        {pressable && (
          <ItemActions>
            <Icon name="chevron-right" size={18} />
          </ItemActions>
        )}
      </Item>
    ),
    code: ({ pressable, disabled }) => {
      const children = [
        '<ItemMedia icon="bell" />',
        '<ItemContent>',
        '  <ItemTitle>Notifications</ItemTitle>',
        '  <ItemDescription>Push and email alerts</ItemDescription>',
        '</ItemContent>',
        ...(pressable
          ? [
              '<ItemActions>',
              '  <Icon name="chevron-right" size={18} color="mutedForeground" />',
              '</ItemActions>',
            ]
          : []),
      ]
      return jsx(
        'Item',
        { onPress: pressable ? raw('openNotifications') : undefined, disabled: pressable ? disabled : undefined },
        { defaults: { disabled: false }, children: children.join('\n') },
      )
    },
  }),

  SectionHeader: definePlayground({
    layout: 'fill',
    controls: {
      align: choice('Align', ['leading', 'center']),
      title: text('Title', 'Recent activity'),
      description: text('Description', 'The last seven days.'),
    },
    render: ({ align, title, description }) => (
      <SectionHeader align={align} title={title} description={description || undefined} />
    ),
    code: ({ align, title, description }) =>
      jsx('SectionHeader', { title, description: description || undefined, align }, { defaults: { align: 'leading' } }),
  }),

  Separator: definePlayground({
    layout: 'fill',
    controls: {
      orientation: choice('Orientation', ['horizontal', 'vertical']),
    },
    render: ({ orientation }) =>
      orientation === 'vertical' ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, height: 32 }}>
          <Text size="base">Inbox</Text>
          <Separator orientation="vertical" />
          <Text size="base">Archive</Text>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Text size="base">Inbox</Text>
          <Separator />
          <Text size="base">Archive</Text>
        </div>
      ),
    code: ({ orientation }) =>
      jsx('Separator', { orientation }, { defaults: { orientation: 'horizontal' } }),
  }),

  StatCard: definePlayground({
    layout: 'fill',
    controls: {
      label: text('Label', 'Sample figure'),
      value: text('Value', '1,240'),
      unit: text('Unit', 'items'),
      change: toggle('Change'),
      direction: choice('Direction', ['up', 'down', 'neutral']),
    },
    render: ({ label, value, unit, change, direction }) => (
      <StatCard
        label={label}
        value={value}
        unit={unit || undefined}
        change={change ? { value: '+12 (sample)', direction } : undefined}
      />
    ),
    code: ({ label, value, unit, change, direction }) =>
      jsx('StatCard', {
        label,
        value,
        unit: unit || undefined,
        change: change ? raw(`{ value: "+12 (sample)", direction: "${direction}" }`) : undefined,
      }),
  }),

  Icon: definePlayground({
    controls: {
      name: choice('Name', ['heart', 'star', 'clock', 'mail', 'bell', 'calendar']),
      size: number('Size', { min: 12, max: 48, step: 2 }, 24),
      color: choice('Color', ['text', 'primary', 'mutedForeground', 'destructive', 'success']),
    },
    render: ({ name, size, color }) => {
      const cssColor =
        color === 'mutedForeground'
          ? 'var(--c-muted-foreground)'
          : `var(--c-${color})`
      return <Icon name={name} size={size} style={{ color: cssColor }} />
    },
    code: ({ name, size, color }) =>
      jsx('Icon', { name, size, color }, { defaults: { size: 24, color: 'text' } }),
  }),

  StyledText: definePlayground({
    controls: {
      semantic: choice('Semantic', ['title', 'heading', 'subheading', 'body', 'caption', 'label', 'eyebrow'], 'heading'),
      variant: choice('Font', ['sansSerif', 'serif', 'mono']),
      text: text('Text', 'Sample text'),
      italic: toggle('Italic'),
    },
    render: ({ semantic, variant, text: content, italic }) => (
      <Text
        semantic={semantic}
        family={variant === 'sansSerif' ? 'sans' : variant}
        style={italic ? { fontStyle: 'italic' } : undefined}
      >
        {content}
      </Text>
    ),
    code: ({ semantic, variant, text: content, italic }) =>
      jsx('StyledText', { semantic, variant, italic }, { defaults: { variant: 'sansSerif', italic: false }, children: content }),
  }),

  Label: definePlayground({
    controls: {
      size: choice('Size', ['sm', 'md', 'lg'], 'md'),
      text: text('Text', 'Email'),
      required: toggle('Required'),
      error: toggle('Error'),
      disabled: toggle('Disabled'),
    },
    render: ({ size, text: content, required, error, disabled }) => (
      <Label
        required={required}
        disabled={disabled}
        style={{
          fontSize: size === 'sm' ? '0.75rem' : size === 'lg' ? '1rem' : '0.875rem',
          color: error ? 'var(--c-destructive)' : undefined,
        }}
      >
        {content}
      </Label>
    ),
    code: ({ size, text: content, required, error, disabled }) =>
      jsx(
        'Label',
        { size, required, error, disabled },
        { defaults: { size: 'md', required: false, error: false, disabled: false }, children: content },
      ),
  }),

  AnimatedView: definePlayground({
    controls: {
      type: choice('Type', ['fade', 'fadeSlideUp', 'fadeSlideDown', 'scale'], 'fadeSlideUp'),
      enterDuration: number('Duration', { min: 100, max: 1000, step: 50 }, 200),
    },
    render: ({ type, enterDuration }) => (
      <AnimatedView key={`${type}-${enterDuration}`} type={type} enterDuration={enterDuration}>
        <Badge variant="secondary" text="Saved" />
      </AnimatedView>
    ),
    code: ({ type, enterDuration }) =>
      jsx(
        'AnimatedView',
        { type, enterDuration },
        { defaults: { type: 'fade', enterDuration: 200 }, children: '<Badge variant="secondary" text="Saved" />' },
      ),
  }),

  Image: definePlayground({
    layout: 'fill',
    controls: {
      fit: choice('Fit', ['cover', 'contain', 'fill', 'none', 'scale-down']),
      aspectRatio: choice('Ratio', ['1:1', '4:3', '16:9', '3:1']),
      radius: choice('Radius', ['none', 'sm', 'md', 'lg', 'full'], 'md'),
    },
    render: ({ fit, aspectRatio, radius }) => (
      <Image source={landscape} alt="Color bars" fit={fit} aspectRatio={aspectRatio} radius={radius} />
    ),
    code: ({ fit, aspectRatio, radius }) =>
      jsx(
        'Image',
        { source: raw('require("@/assets/media/landscape.jpg")'), alt: 'Color bars', fit, aspectRatio, radius },
        { defaults: { fit: 'cover', radius: 'none' } },
      ),
  }),

  Carousel: definePlayground({
    layout: 'fill',
    controls: {
      itemWidth: number('Slide width', { min: 0.5, max: 1, step: 0.05 }, 0.85),
      showDots: toggle('Dots', true),
      snap: toggle('Snap', true),
    },
    render: ({ itemWidth, showDots, snap }) => (
      <Carousel label="Sample slides" itemWidth={round2(itemWidth)} showDots={showDots} snap={snap} contentPadding={0} gap={8}>
        {CAROUSEL_SLIDES.map(slide => (
          <Card key={slide}>
            <CardContent>
              <Text>{slide}</Text>
            </CardContent>
          </Card>
        ))}
      </Carousel>
    ),
    code: ({ itemWidth, showDots, snap }) =>
      jsx(
        'Carousel',
        { itemWidth: round2(itemWidth), showDots, snap, contentPadding: 0, gap: raw('spacing.sm') },
        {
          defaults: { itemWidth: 0.85, showDots: true, snap: true },
          children: [
            '{slides.map((slide) => (',
            '  <Card key={slide.id}>',
            '    <CardContent>',
            '      <BodyText>{slide.title}</BodyText>',
            '    </CardContent>',
            '  </Card>',
            '))}',
          ].join('\n'),
        },
      ),
  }),

  Tooltip: definePlayground({
    controls: {
      variant: choice('Variant', ['default', 'dark', 'light']),
      side: choice('Side', ['top', 'bottom']),
      align: choice('Align', ['center', 'start', 'end']),
    },
    render: ({ variant, side, align }) => (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button preset="outline" size="sm">Copy link</Button>
        </TooltipTrigger>
        <TooltipContent variant={variant} side={side} align={align}>
          Anyone with the link can view
        </TooltipContent>
      </Tooltip>
    ),
    code: ({ variant, side, align }) =>
      jsx('Tooltip', {}, {
        children: [
          '<TooltipTrigger asChild>',
          '  <Button preset="outline" size="sm" text="Copy link" onPress={copyLink} />',
          '</TooltipTrigger>',
          jsx(
            'TooltipContent',
            { variant, side, align },
            {
              defaults: { variant: 'default', side: 'top', align: 'center' },
              children: '<StyledText size="sm">Anyone with the link can view</StyledText>',
            },
          ),
        ].join('\n'),
      }),
  }),

  Popover: definePlayground({
    controls: {
      side: choice('Side', ['bottom', 'top']),
      align: choice('Align', ['center', 'start', 'end']),
    },
    render: ({ side, align }) => (
      <Popover>
        <PopoverTrigger asChild>
          <Button preset="outline" size="sm">Filters</Button>
        </PopoverTrigger>
        <PopoverContent side={side} align={align}>
          <PopoverBody>
            <PopoverCheckbox />
          </PopoverBody>
        </PopoverContent>
      </Popover>
    ),
    code: ({ side, align }) =>
      `const [unreadOnly, setUnreadOnly] = useState(false);\n\n${jsx('Popover', {}, {
        children: [
          '<PopoverTrigger asChild>',
          '  <Button preset="outline" size="sm" text="Filters" />',
          '</PopoverTrigger>',
          jsx(
            'PopoverContent',
            { side, align },
            {
              defaults: { side: 'bottom', align: 'center' },
              children: [
                '<PopoverBody>',
                indent(jsx('Checkbox', { checked: raw('unreadOnly'), onCheckedChange: raw('setUnreadOnly'), label: 'Only unread' })),
                '</PopoverBody>',
              ].join('\n'),
            },
          ),
        ].join('\n'),
      })}`,
  }),

  Drawer: definePlayground({
    controls: {
      side: choice('Side', ['left', 'right']),
      width: number('Width', { min: 200, max: 400, step: 20 }, 300),
      closeOnBackdropPress: toggle('Backdrop closes', true),
    },
    render: ({ side, width, closeOnBackdropPress }) => (
      <Drawer side={side} width={width} closeOnBackdropPress={closeOnBackdropPress}>
        <Drawer.Trigger asChild>
          <Button preset="outline" size="sm">Open drawer</Button>
        </Drawer.Trigger>
        <Drawer.Content>
          <Drawer.Header title="Menu" />
          <Drawer.Body>
            <Text>Sample content for the drawer.</Text>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close asChild>
              <Button preset="outline" size="sm">Close</Button>
            </Drawer.Close>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    ),
    code: ({ side, width, closeOnBackdropPress }) =>
      jsx(
        'Drawer',
        { side, width, closeOnBackdropPress },
        {
          defaults: { side: 'left', width: 300, closeOnBackdropPress: true },
          children: [
            '<Drawer.Trigger asChild>',
            '  <Button preset="outline" size="sm" text="Open drawer" />',
            '</Drawer.Trigger>',
            '<Drawer.Content>',
            '  <Drawer.Header title="Menu" />',
            '  <Drawer.Body>',
            '    <BodyText>Sample content for the drawer.</BodyText>',
            '  </Drawer.Body>',
            '  <Drawer.Footer>',
            '    <Drawer.Close asChild>',
            '      <Button preset="outline" size="sm" text="Close" />',
            '    </Drawer.Close>',
            '  </Drawer.Footer>',
            '</Drawer.Content>',
          ].join('\n'),
        },
      ),
  }),
}

export function getPlayground(id: string): AnyPlayground | null {
  return PLAYGROUNDS[id] ?? null
}
