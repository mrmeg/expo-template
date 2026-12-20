/**
 * `/looks/$id`: one look in full (`client/showcase/LookDetailScreen.tsx`).
 *
 * The whole app takes this look on `<html data-look>` while the page is open,
 * and restores the visitor's app style on leave (`lookSession.ts`). All
 * reference values come from `client/showcase/lookReference.ts`.
 */
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import {
  getDemoLook,
  lookButtonShadow,
  lookColorRows,
  lookFontRows,
  lookShapeRows,
  lookSnippet,
  lookTreatmentRows,
  neighbourLooks,
} from '@/client/showcase/lookReference'
import type { DemoLook } from '@/client/showcase/looks'
import { LookDisplayContext, type SampleScreen } from '@/client/showcase/looks/context'
import type { FontVariant } from '@mrmeg/expo-ui/constants'
import { defaultShapeRadius, defaultTreatments, refinedLook } from '@mrmeg/expo-ui/state'

import { setThemePreference, useResolvedScheme } from '@mrmeg/web-ui/ssr'
import {
  Badge,
  Button,
  cx,
  EmptyState,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  SegmentedControl,
  StackHeader,
  Text,
  type TextFamily,
  type TextSemantic,
} from '@mrmeg/web-ui'

import { CodeSnippet } from './CodeSnippet'
import { HomeSample } from './HomeSample'
import styles from './LookDetailPage.module.css'
import { claimPreviewLook } from './lookSession'
import { SettingsSample } from './SettingsSample'

const SCREENS: readonly SampleScreen[] = ['home', 'settings']
const SCREEN_LABELS: Record<SampleScreen, string> = { home: 'Home', settings: 'Settings' }
const SCHEMES = ['Light', 'Dark']

const ROLES: readonly { semantic: TextSemantic; sample: string }[] = [
  { semantic: 'title', sample: 'Quarterly overview' },
  { semantic: 'heading', sample: 'Recent activity' },
  { semantic: 'body', sample: 'The quick brown fox jumps over the lazy dog.' },
  { semantic: 'label', sample: 'Account settings' },
  { semantic: 'caption', sample: 'Updated 2 hours ago' },
  { semantic: 'eyebrow', sample: 'This week' },
]

const VARIANT_LABELS: Record<FontVariant, string> = { sansSerif: 'Sans serif', serif: 'Serif', mono: 'Mono' }
const VARIANT_FAMILY: Record<FontVariant, TextFamily> = { sansSerif: 'sans', serif: 'serif', mono: 'mono' }

/** The corner swatch is a 28px square, so a pill clamps to a quarter circle. */
const CORNER_PREVIEW = 28

export function LookDetailPage({ id }: { id: string }) {
  const demo = getDemoLook(id)

  useEffect(() => (demo ? claimPreviewLook(demo) : undefined), [demo])

  if (!demo) return <MissingLook id={id} />
  return <LookDetail demo={demo} />
}

function MissingLook({ id }: { id?: string }) {
  return (
    <div className={styles.screen} data-testid="look-detail-missing">
      <StackHeader title="Look" backTo="/looks" />
      <div className={styles.missing}>
        <EmptyState
          icon="search"
          title="No such look"
          description={id ? `"${id}" isn't in the looks list.` : 'No look was requested.'}
          action={(
            <Button asChild data-testid="look-detail-back">
              <Link to="/looks">Back to looks</Link>
            </Button>
          )}
        />
      </div>
    </div>
  )
}

function LookDetail({ demo }: { demo: DemoLook }) {
  const scheme = useResolvedScheme()
  const [screen, setScreen] = useState<SampleScreen>('home')

  const { look } = demo
  const neighbours = neighbourLooks(look.id)

  return (
    <div className={styles.screen} data-testid="look-detail" data-screen-glow="off">
      <StackHeader title={look.name} backTo="/looks" />

      <div className={styles.scrollContent}>
        <div className={styles.column}>
          <div className={styles.gutter}>
            <div className={styles.nameRow}>
              <Text semantic="title" as="h2">{look.name}</Text>
              {look.id === refinedLook.id && <Badge variant="secondary">Default</Badge>}
            </div>
            {look.description !== undefined && look.description !== '' && (
              <Text size="base" tone="dim">{look.description}</Text>
            )}
            <Text size="sm" tone="dim" data-testid="look-detail-note">
              The whole app takes this look while this page is open.
            </Text>
          </div>

          <ItemGroup title="Preview">
            <div className={styles.previewControls}>
              <SegmentedControl
                aria-label="Preview color scheme"
                values={SCHEMES}
                value={scheme === 'dark' ? 'Dark' : 'Light'}
                onValueChange={value => setThemePreference(value === 'Dark' ? 'dark' : 'light')}
              />
              <div className={styles.narrowOnly}>
                <SegmentedControl
                  aria-label="Sample screen"
                  values={SCREENS.map(key => SCREEN_LABELS[key])}
                  value={SCREEN_LABELS[screen]}
                  onValueChange={value => setScreen(value === 'Settings' ? 'settings' : 'home')}
                />
              </div>
            </div>
          </ItemGroup>
        </div>

        <LookDisplayContext value={demo.display}>
          <div className={styles.samples}>
            <HomeSample
              className={cx(styles.sampleItem, screen !== 'home' && styles.hiddenOnNarrow)}
              onNavigate={setScreen}
            />
            <SettingsSample
              className={cx(styles.sampleItem, screen !== 'settings' && styles.hiddenOnNarrow)}
              onNavigate={setScreen}
            />
          </div>
        </LookDisplayContext>

        <div className={styles.column}>
          <ColorsSection demo={demo} />
          <TypeSection demo={demo} />
          <ShapeSection demo={demo} />
          <TreatmentsSection demo={demo} />

          <ItemGroup title="Use it">
            <div className={styles.gutter}>
              <CodeSnippet label="Snippet" code={lookSnippet(demo)} testId="look-detail-snippet" />
            </div>
          </ItemGroup>

          {neighbours !== undefined && (
            <ItemGroup title="More looks">
              {[neighbours.previous, neighbours.next].map((other, index) => (
                <Item
                  key={other.look.id}
                  asChild
                  data-testid={index === 0 ? 'look-detail-previous' : 'look-detail-next'}
                >
                  <Link
                    to="/looks/$id"
                    params={{ id: other.look.id }}
                    aria-label={`${index === 0 ? 'Previous' : 'Next'} look, ${other.look.name}`}
                  >
                    <ItemContent>
                      <ItemTitle>{other.look.name}</ItemTitle>
                      <ItemDescription>{index === 0 ? 'Previous' : 'Next'}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <ItemChevron />
                    </ItemActions>
                  </Link>
                </Item>
              ))}
            </ItemGroup>
          )}
        </div>
      </div>
    </div>
  )
}

function ColorsSection({ demo }: { demo: DemoLook }) {
  const rows = lookColorRows(demo.look)
  return (
    <ItemGroup
      title="Colors"
      description="Every semantic token, light and dark. Tokens the look does not set take the package value."
      data-testid="look-detail-colors"
    >
      {rows.map(row => (
        <Item key={row.token} data-testid={`look-color-${row.token}`}>
          <ItemContent>
            <ItemTitle>{row.token}</ItemTitle>
            <ItemDescription>{`Light ${row.light} · Dark ${row.dark}`}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <div className={styles.swatchPair} aria-hidden="true">
              <span className={styles.swatch} style={{ backgroundColor: row.light }} />
              <span className={styles.swatch} style={{ backgroundColor: row.dark }} />
            </div>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  )
}

function TypeSection({ demo }: { demo: DemoLook }) {
  const fonts = lookFontRows(demo.look)
  return (
    <ItemGroup title="Type" data-testid="look-detail-type">
      {fonts.map(({ variant, family }) => (
        <Item key={variant} data-testid={`look-font-${variant}`}>
          <ItemContent>
            <ItemTitle>{VARIANT_LABELS[variant]}</ItemTitle>
            <ItemDescription>{family}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Text as="span" size="xl" family={VARIANT_FAMILY[variant]}>Aa</Text>
          </ItemActions>
        </Item>
      ))}
      <div className={styles.roles} data-testid="look-detail-roles">
        {ROLES.map(({ semantic, sample }) => (
          <div key={semantic} className={styles.role}>
            <Text as="span" size="xs" tone="dim">{semantic}</Text>
            <Text as="p" semantic={semantic}>{sample}</Text>
          </div>
        ))}
      </div>
    </ItemGroup>
  )
}

function ShapeSection({ demo }: { demo: DemoLook }) {
  const rows = lookShapeRows(demo.look)
  const shadow = lookButtonShadow(demo.look)
  return (
    <ItemGroup title="Shape" description="Corner radius per slot, in points." data-testid="look-detail-shape">
      {rows.map(row => (
        <Item key={row.slot} data-testid={`look-shape-${row.slot}`}>
          <ItemContent>
            <ItemTitle>{row.slot}</ItemTitle>
            <ItemDescription>
              {row.radius === 'platform' ? 'Drawn by the platform' : `Radius ${row.radius}`}
              {row.changed ? ` · package ${String(defaultShapeRadius[row.slot])}` : ''}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            {typeof row.radius === 'number' && (
              <span
                aria-hidden="true"
                className={styles.corner}
                style={{ borderTopLeftRadius: Math.min(row.radius, CORNER_PREVIEW) }}
              />
            )}
          </ItemActions>
        </Item>
      ))}
      <Item data-testid="look-shape-buttonShadow">
        <ItemContent>
          <ItemTitle>button shadow</ItemTitle>
          <ItemDescription>{shadow ? 'On for the default preset' : 'Off'}</ItemDescription>
        </ItemContent>
      </Item>
    </ItemGroup>
  )
}

function TreatmentsSection({ demo }: { demo: DemoLook }) {
  const rows = lookTreatmentRows(demo.look)
  return (
    <ItemGroup title="Treatments" data-testid="look-detail-treatments">
      {rows.map(row => (
        <Item key={row.name} data-testid={`look-treatment-${row.name}`}>
          <ItemContent>
            <ItemTitle>{row.name}</ItemTitle>
            <ItemDescription>
              {row.changed ? `${row.value} · package ${defaultTreatments[row.name]}` : row.value}
            </ItemDescription>
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  )
}
