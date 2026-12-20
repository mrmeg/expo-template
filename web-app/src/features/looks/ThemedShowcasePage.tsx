/**
 * `/looks/themed-showcase`: live brand palette and shape preset tester, ported
 * from Expo's `client/showcase/ThemedShowcaseScreen.tsx`.
 *
 * Injects color and shape overrides globally into the document while mounted
 * (re-skinning the navigation shell and every component on the page) and
 * restores defaults on unmount.
 */
import { useEffect, useLayoutEffect, useReducer, useRef, type ReactNode } from 'react'

import { spacing, type ThemeColors } from '@mrmeg/expo-ui/constants'
import type { ShapeOverrides } from '@mrmeg/expo-ui/state'

import { useResolvedScheme } from '@mrmeg/web-ui/ssr'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  Progress,
  Separator,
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

import { LabThemeToggle } from './LabThemeToggle'
import {
  applyLiveThemeOverride,
  claimLiveThemeOverride,
  releaseLiveThemeOverride,
} from './liveThemeOverride'
import styles from './ThemedShowcasePage.module.css'

type BrandPalette = {
  label: string
  light: Partial<ThemeColors>
  dark: Partial<ThemeColors>
}

const SHAPES: Record<string, { label: string; overrides: ShapeOverrides } | null> = {
  default: null,
  rounded: {
    label: 'Rounded',
    overrides: {
      button: { borderRadius: spacing.radiusFull },
      input: { borderRadius: spacing.radiusXl },
      card: { borderRadius: spacing.radius2xl },
      sheet: { borderRadius: spacing.radius2xl },
      badge: { borderRadius: spacing.radiusFull },
      dialog: { borderRadius: spacing.radius2xl },
    },
  },
  square: {
    label: 'Square',
    overrides: {
      button: { borderRadius: spacing.radiusXs, withShadow: false },
      input: { borderRadius: spacing.radiusXs },
      card: { borderRadius: spacing.radiusXs },
      sheet: { borderRadius: 0 },
      badge: { borderRadius: spacing.radiusXs },
      dialog: { borderRadius: spacing.radiusXs },
    },
  },
}
const SHAPE_ORDER = Object.keys(SHAPES)

const PALETTES: Record<string, BrandPalette | null> = {
  default: null,
  violet: {
    label: 'Violet',
    light: {
      primary: '#6d28d9',
      primaryForeground: '#ffffff',
      secondary: '#ede9fe',
      secondaryForeground: '#5b21b6',
      accent: '#f59e0b',
      accentForeground: '#ffffff',
      muted: '#f5f3ff',
      mutedForeground: '#7c3aed',
      ring: '#8b5cf6',
      border: '#ddd6fe',
      input: '#ddd6fe',
    },
    dark: {
      primary: '#a78bfa',
      primaryForeground: '#2e1065',
      secondary: '#4c1d95',
      secondaryForeground: '#ede9fe',
      accent: '#fbbf24',
      accentForeground: '#1f2937',
      muted: '#3b0764',
      mutedForeground: '#c4b5fd',
      ring: '#a78bfa',
      border: '#5b21b6',
      input: '#5b21b6',
    },
  },
  rose: {
    label: 'Rose',
    light: {
      primary: '#e11d48',
      primaryForeground: '#ffffff',
      secondary: '#ffe4e6',
      secondaryForeground: '#9f1239',
      accent: '#0ea5e9',
      accentForeground: '#ffffff',
      muted: '#fff1f2',
      mutedForeground: '#be123c',
      ring: '#fb7185',
      border: '#fecdd3',
      input: '#fecdd3',
    },
    dark: {
      primary: '#fb7185',
      primaryForeground: '#4c0519',
      secondary: '#881337',
      secondaryForeground: '#ffe4e6',
      accent: '#38bdf8',
      accentForeground: '#082f49',
      muted: '#4c0519',
      mutedForeground: '#fda4af',
      ring: '#fb7185',
      border: '#9f1239',
      input: '#9f1239',
    },
  },
}

const PALETTE_ORDER = ['default', 'violet', 'rose'] as const

const SWATCH_KEYS: readonly { key: keyof ThemeColors; cssVar: string }[] = [
  { key: 'primary', cssVar: 'var(--c-primary)' },
  { key: 'secondary', cssVar: 'var(--c-secondary)' },
  { key: 'accent', cssVar: 'var(--c-accent)' },
  { key: 'muted', cssVar: 'var(--c-muted)' },
  { key: 'border', cssVar: 'var(--c-border)' },
  { key: 'ring', cssVar: 'var(--c-ring)' },
]

type ShowcaseState = {
  palette: string
  shape: string
  switchOn: boolean
  checked: boolean
  tab: string
  name: string
}

type ShowcaseAction =
  | { type: 'paletteChanged'; palette: string }
  | { type: 'shapeChanged'; shape: string }
  | { type: 'switchChanged'; switchOn: boolean }
  | { type: 'checkedChanged'; checked: boolean }
  | { type: 'tabChanged'; tab: string }
  | { type: 'nameChanged'; name: string }

const INITIAL_SHOWCASE_STATE: ShowcaseState = {
  palette: 'violet',
  shape: 'default',
  switchOn: true,
  checked: true,
  tab: 'buttons',
  name: '',
}

function showcaseReducer(state: ShowcaseState, action: ShowcaseAction): ShowcaseState {
  switch (action.type) {
    case 'paletteChanged':
      return { ...state, palette: action.palette }
    case 'shapeChanged':
      return { ...state, shape: action.shape }
    case 'switchChanged':
      return { ...state, switchOn: action.switchOn }
    case 'checkedChanged':
      return { ...state, checked: action.checked }
    case 'tabChanged':
      return { ...state, tab: action.tab }
    case 'nameChanged':
      return { ...state, name: action.name }
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <Separator />
      <Text as="h2" family="serif" size="xl" className={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </section>
  )
}

function SubSection({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className={styles.subSection}>
      {label !== undefined && (
        <Text semantic="caption" tone="dim" className={styles.subSectionLabel}>
          {label}
        </Text>
      )}
      {children}
    </div>
  )
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

export function ThemedShowcasePage() {
  const scheme = useResolvedScheme() ?? 'light'
  const [state, dispatch] = useReducer(showcaseReducer, INITIAL_SHOWCASE_STATE)
  const { palette, shape, switchOn, checked, tab, name } = state
  const ownerRef = useRef<number | null>(null)

  useIsomorphicLayoutEffect(() => {
    const owner = claimLiveThemeOverride()
    ownerRef.current = owner
    return () => {
      releaseLiveThemeOverride(owner)
      if (ownerRef.current === owner) ownerRef.current = null
    }
  }, [])

  useIsomorphicLayoutEffect(() => {
    if (ownerRef.current === null) return
    const selectedPalette = PALETTES[palette]
    const selectedShape = SHAPES[shape]
    applyLiveThemeOverride(ownerRef.current, {
      light: selectedPalette?.light,
      dark: selectedPalette?.dark,
      shape: selectedShape?.overrides,
    })
  }, [palette, shape])

  return (
    <div className={styles.screen} data-testid="themed-showcase-page">
      <div className={styles.content}>
        <div className={styles.header}>
          <LabThemeToggle />
        </div>

        <Section title="Injected palette">
          <SubSection label="Choose a brand palette (applied via setColors)">
            <ToggleGroup
              type="single"
              aria-label="Brand palette"
              value={palette}
              onValueChange={(val) => {
                if (val) dispatch({ type: 'paletteChanged', palette: val })
              }}
            >
              {PALETTE_ORDER.map(key => (
                <ToggleGroupItem key={key} value={key}>
                  {PALETTES[key]?.label ?? 'Package default'}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </SubSection>

          <SubSection label="Choose a shape preset (applied via setShape)">
            <ToggleGroup
              type="single"
              aria-label="Shape preset"
              value={shape}
              onValueChange={(val) => {
                if (val) dispatch({ type: 'shapeChanged', shape: val })
              }}
            >
              {SHAPE_ORDER.map(key => (
                <ToggleGroupItem key={key} value={key}>
                  {SHAPES[key]?.label ?? 'Package default'}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </SubSection>

          <SubSection label={`Active tokens (${scheme} scheme)`}>
            <div className={styles.swatchRow}>
              {SWATCH_KEYS.map(({ key, cssVar }) => (
                <div key={key} className={styles.swatch}>
                  <div className={styles.swatchChip} style={{ backgroundColor: cssVar }} />
                  <Text size="xs" tone="dim" className={styles.swatchLabel}>
                    {key}
                  </Text>
                </div>
              ))}
            </div>
          </SubSection>
        </Section>

        <Section title="Buttons">
          <div className={styles.row}>
            <Button preset="default">Default</Button>
            <Button preset="secondary">Secondary</Button>
            <Button preset="outline" className={styles.outlineButton}>Outline</Button>
            <Button preset="ghost" className={styles.ghostButton}>Ghost</Button>
            <Button preset="link" className={styles.linkButton}>Link</Button>
            <Button preset="destructive">Destructive</Button>
          </div>
        </Section>

        <Section title="Badges">
          <SubSection label="default uses primary; the override re-skins it">
            <div className={styles.row}>
              <Badge text="Default" />
              <Badge variant="secondary" text="Secondary" />
              <Badge variant="outline" text="Outline" />
              <Badge variant="destructive" text="Destructive" />
            </div>
          </SubSection>
        </Section>

        <Section title="Form controls">
          <SubSection label="Text input (border and focus ring follow the palette)">
            <TextInput
              label="Display name"
              placeholder="Type to focus and see the ring color"
              value={name}
              onChange={event => dispatch({ type: 'nameChanged', name: event.target.value })}
            />
          </SubSection>
          <SubSection label="Switch & Checkbox">
            <div className={styles.controlRow}>
              <Switch
                aria-label="Sample switch"
                checked={switchOn}
                onCheckedChange={value => dispatch({ type: 'switchChanged', switchOn: value })}
              />
              <Checkbox
                aria-label="Sample checkbox"
                checked={checked}
                onCheckedChange={value => dispatch({ type: 'checkedChanged', checked: value })}
              />
              <Text>Toggles use the active primary color</Text>
            </div>
          </SubSection>
        </Section>

        <Section title="Progress">
          <div className={styles.progressStack}>
            <Progress aria-label="Default progress" value={40} variant="default" />
            <Progress aria-label="Accent progress" value={65} variant="accent" />
            <Progress aria-label="Destructive progress" value={90} variant="destructive" />
          </div>
        </Section>

        <Section title="Tabs">
          <Tabs value={tab} onValueChange={value => dispatch({ type: 'tabChanged', tab: value })}>
            <TabsList>
              <TabsTrigger value="buttons">Overview</TabsTrigger>
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
            </TabsList>
            <TabsContent value="buttons">
              <Text>The active tab indicator follows the injected palette.</Text>
            </TabsContent>
            <TabsContent value="details">
              <Text>Details content.</Text>
            </TabsContent>
            <TabsContent value="activity">
              <Text>Activity content.</Text>
            </TabsContent>
          </Tabs>
        </Section>

        <Section title="Card & Separator">
          <Card>
            <CardHeader>
              <CardTitle>Branded card</CardTitle>
              <CardDescription>Surfaces, borders, and text all resolve from one palette.</CardDescription>
            </CardHeader>
            <CardContent>
              <Text>This card and the button below render with whichever palette is injected.</Text>
              <Separator className={styles.primarySeparator} />
              <Text tone="dim">The separator uses the primary token.</Text>
            </CardContent>
            <CardFooter>
              <Button preset="default" size="sm">Primary action</Button>
            </CardFooter>
          </Card>
        </Section>
      </div>
    </div>
  )
}
