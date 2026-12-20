/**
 * `/looks/surface-lab`: surface ramp and shadow treatment tuning bench, ported
 * from Expo's `client/showcase/SurfaceLabScreen.tsx`.
 *
 * Imports the shared candidate ramps and shadow presets directly from
 * `client/showcase/surfaceLabCandidates.ts` and `surfaceLabShadows.ts`, pushes
 * the picked light/dark ramps into the live document while mounted, and
 * clears the override on unmount. Sets `data-screen-glow="off"` to match
 * Expo's `backdrop={null}` so surface tiers stay un-tinted.
 */
import { Fragment, useEffect, useLayoutEffect, useReducer, useRef, type CSSProperties, type ReactNode } from 'react'

import {
  DARK_CANDIDATES,
  DEFAULT_DARK_CANDIDATE,
  DEFAULT_LIGHT_CANDIDATE,
  LIGHT_CANDIDATES,
  SURFACE_TIERS,
  findCandidate,
  oklabLightness,
  rampToColors,
  type SurfaceCandidate,
} from '@/client/showcase/surfaceLabCandidates'
import {
  DEFAULT_SHADOW_TREATMENT,
  SHADOW_TREATMENTS,
  findTreatment,
  previousShadow,
  type ShadowPreset,
  type ShadowTreatment,
} from '@/client/showcase/surfaceLabShadows'

import { useResolvedScheme } from '@mrmeg/web-ui/ssr'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  cx,
  Icon,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  SectionHeader,
  SegmentedControl,
  Separator,
  Switch,
  Text,
  TextInput,
  type IconName,
} from '@mrmeg/web-ui'

import { LabThemeToggle } from './LabThemeToggle'
import {
  applyLiveThemeOverride,
  claimLiveThemeOverride,
  releaseLiveThemeOverride,
} from './liveThemeOverride'
import styles from './SurfaceLabPage.module.css'

const PRINCIPLES: readonly { title: string; body: string }[] = [
  {
    title: 'Dark mode: higher is lighter',
    body: 'Each elevation step adds a little light. Shadows only help once the base is lifted off near-black; on a very dark base the 1px border and tier step do the work instead.',
  },
  {
    title: 'Even steps in a perceptual space',
    body: 'Define the ramp in OKLCH lightness with roughly equal steps, then emit hex. Hex picked by eye bunches up.',
  },
  {
    title: 'A trace of hue',
    body: 'Chroma of 0.004 to 0.012 toward a cool hue reads as material instead of gray plastic, and stays quiet enough for the accent to own color.',
  },
  {
    title: 'Hairline cards, layered overlays',
    body: 'Cards take the 1px border (plus a faint 1px shadow in light, none in dark). Menus and toasts keep dual-layer shadows, with a 1px inset top highlight in dark. elevation: "layered" gives cards the dual-layer shadow back.',
  },
  {
    title: 'Light mode: canvas and paper',
    body: 'An off-white background with white cards lifts them without heavier shadows; white on white leans on border and shadow instead.',
  },
  {
    title: "Contrast floors don't move",
    body: 'Text stays at 12:1 or better and dim text at 7:1 (6:1 on muted). Every candidate here passes the package floors.',
  },
]

const FEED: readonly { title: string; body: string; tag: string }[] = [
  { title: 'Weekly summary', body: 'Revenue is up 12% on last week across every channel.', tag: 'Report' },
  { title: 'Comment on Atlas', body: 'Maya replied to your design review thread.', tag: 'Mention' },
  { title: 'Deploy finished', body: 'Build 4.18.2 is live in all regions.', tag: 'Release' },
]

const CHIPS = ['Editor', 'Billing', 'Read only'] as const

const MENU_ROWS: readonly { icon: IconName; label: string; destructive?: boolean }[] = [
  { icon: 'pencil', label: 'Rename' },
  { icon: 'copy', label: 'Duplicate' },
  { icon: 'trash', label: 'Delete', destructive: true },
]

type LabState = {
  dark: string
  light: string
  shadow: ShadowTreatment
  email: string
  push: boolean
}

type LabAction =
  | { type: 'darkChanged'; dark: string }
  | { type: 'lightChanged'; light: string }
  | { type: 'shadowChanged'; shadow: ShadowTreatment }
  | { type: 'emailChanged'; email: string }
  | { type: 'pushChanged'; push: boolean }

const INITIAL_LAB_STATE: LabState = {
  dark: DEFAULT_DARK_CANDIDATE,
  light: DEFAULT_LIGHT_CANDIDATE,
  shadow: DEFAULT_SHADOW_TREATMENT,
  email: '',
  push: true,
}

function labReducer(state: LabState, action: LabAction): LabState {
  switch (action.type) {
    case 'darkChanged':
      return { ...state, dark: action.dark }
    case 'lightChanged':
      return { ...state, light: action.light }
    case 'shadowChanged':
      return { ...state, shadow: action.shadow }
    case 'emailChanged':
      return { ...state, email: action.email }
    case 'pushChanged':
      return { ...state, push: action.push }
  }
}

function idForLabel(list: SurfaceCandidate[], label: string): string {
  return list.find(candidate => candidate.label === label)?.id ?? (list[0] as SurfaceCandidate).id
}

function LabSection({
  title,
  description,
  inset = true,
  children,
}: {
  title: string
  description?: string
  inset?: boolean
  children: ReactNode
}) {
  return (
    <section className={styles.section}>
      <div className={cx(styles.gutter, styles.sectionHeader)}>
        <Text as="h2" semantic="heading">
          {title}
        </Text>
        {description !== undefined && description !== '' && (
          <Text semantic="caption" tone="dim">
            {description}
          </Text>
        )}
      </div>
      {inset ? <div className={styles.gutter}>{children}</div> : children}
    </section>
  )
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

export function SurfaceLabPage() {
  const scheme = useResolvedScheme() ?? 'light'
  const [state, dispatch] = useReducer(labReducer, INITIAL_LAB_STATE)
  const { shadow, email, push } = state
  const darkCandidate = findCandidate(DARK_CANDIDATES, state.dark)
  const lightCandidate = findCandidate(LIGHT_CANDIDATES, state.light)
  const activeCandidate = scheme === 'dark' ? darkCandidate : lightCandidate
  const treatment = findTreatment(shadow)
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
    applyLiveThemeOverride(ownerRef.current, {
      light: rampToColors(lightCandidate.ramp),
      dark: rampToColors(darkCandidate.ramp),
    })
  }, [darkCandidate, lightCandidate])

  const surfaceShadow = (preset: ShadowPreset): CSSProperties => ({
    boxShadow: shadow === 'previous'
      ? previousShadow(scheme, preset)
      : `var(--shadow-${preset})`,
  })
  const cardShadow = surfaceShadow('subtle')
  const popoverShadow = surfaceShadow('soft')
  const toastShadow = surfaceShadow('elevated')

  return (
    <div className={styles.screen} data-screen-glow="off" data-testid="surface-lab-page">
      <div className={styles.content}>
        <div className={cx(styles.gutter, styles.stack)}>
          <SectionHeader
            title="Depth you can tune"
            description="Compare surface ramps and shadow treatments on one specimen. Picks re-skin the whole app while this screen is open."
          />
          <div className={styles.principles}>
            {PRINCIPLES.map(principle => (
              <div key={principle.title} className={styles.principle}>
                <Text semantic="label">{principle.title}</Text>
                <Text semantic="caption" tone="dim">{principle.body}</Text>
              </div>
            ))}
          </div>
        </div>

        <LabSection
          title="Candidates"
          description="Dark and light picks are independent. The scheme toggle shows whichever applies."
        >
          <div className={styles.stack}>
            <LabThemeToggle />

            <div className={styles.control}>
              <Text semantic="label">
                {scheme === 'dark' ? 'Dark candidate (active)' : 'Dark candidate'}
              </Text>
              <SegmentedControl
                aria-label="Dark candidate"
                values={DARK_CANDIDATES.map(candidate => candidate.label)}
                value={darkCandidate.label}
                onValueChange={label =>
                  dispatch({ type: 'darkChanged', dark: idForLabel(DARK_CANDIDATES, label) })
                }
              />
              <Text semantic="caption" tone="dim">{darkCandidate.summary}</Text>
            </div>

            <div className={styles.control}>
              <Text semantic="label">
                {scheme === 'light' ? 'Light candidate (active)' : 'Light candidate'}
              </Text>
              <SegmentedControl
                aria-label="Light candidate"
                values={LIGHT_CANDIDATES.map(candidate => candidate.label)}
                value={lightCandidate.label}
                onValueChange={label =>
                  dispatch({ type: 'lightChanged', light: idForLabel(LIGHT_CANDIDATES, label) })
                }
              />
              <Text semantic="caption" tone="dim">{lightCandidate.summary}</Text>
            </div>

            <div className={styles.control}>
              <Text semantic="label">Shadow treatment</Text>
              <SegmentedControl
                aria-label="Shadow treatment"
                values={SHADOW_TREATMENTS.map(item => item.label)}
                value={treatment.label}
                onValueChange={label =>
                  dispatch({
                    type: 'shadowChanged',
                    shadow: SHADOW_TREATMENTS.find(item => item.label === label)?.id ?? DEFAULT_SHADOW_TREATMENT,
                  })
                }
              />
              <Text semantic="caption" tone="dim">{treatment.summary}</Text>
            </div>
          </div>
        </LabSection>

        <LabSection
          title="Tier ladder"
          description={`${activeCandidate.name}. L is OKLab lightness; in dark each tier should add a little light.`}
          inset={false}
        >
          <ItemGroup>
            {SURFACE_TIERS.map(({ token, role }) => {
              const hex = activeCandidate.ramp[token]
              return (
                <Item key={token}>
                  <div className={styles.swatch} style={{ backgroundColor: hex }} />
                  <ItemContent>
                    <ItemTitle>{token}</ItemTitle>
                    <ItemDescription>{`${hex} · ${role}`}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <ItemDescription>{`L ${oklabLightness(hex).toFixed(3)}`}</ItemDescription>
                  </ItemActions>
                </Item>
              )
            })}
          </ItemGroup>
        </LabSection>

        <LabSection
          title="Cards on background"
          description="Collection items: a card is one entry in a feed."
        >
          <div className={styles.cardStack}>
            {FEED.map(entry => (
              <Card key={entry.title} style={cardShadow}>
                <CardHeader>
                  <CardTitle>{entry.title}</CardTitle>
                  <CardDescription>{entry.body}</CardDescription>
                </CardHeader>
                <CardFooter>
                  <Badge variant="secondary" text={entry.tag} />
                </CardFooter>
              </Card>
            ))}
          </div>
        </LabSection>

        <LabSection
          title="Muted on card"
          description="A muted chip and a text input sitting on the card tier."
        >
          <Card style={cardShadow}>
            <CardHeader>
              <CardTitle>Invite a teammate</CardTitle>
              <CardDescription>Pick a role, then send the invite.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className={styles.chipRow}>
                {CHIPS.map(chip => (
                  <span key={chip} className={styles.chip}>
                    <Text as="span" size="sm">{chip}</Text>
                  </span>
                ))}
              </div>
              <TextInput
                label="Email"
                placeholder="teammate@example.com"
                value={email}
                onChange={event => dispatch({ type: 'emailChanged', email: event.target.value })}
              />
            </CardContent>
          </Card>
        </LabSection>

        <LabSection
          title="Popover over card"
          description="A static panel on the popover tier, drawn with the overlay styles so it stays in view. It has to read as a step above the card, not only a hairline."
        >
          <div className={styles.popoverStage}>
            <Card style={cardShadow}>
              <CardHeader>
                <CardTitle>Project Atlas</CardTitle>
                <CardDescription>Last edited two hours ago by Maya.</CardDescription>
              </CardHeader>
              <CardContent>
                <Text semantic="caption" tone="dim">
                  14 files, 3 collaborators, shared with the design team.
                </Text>
              </CardContent>
            </Card>
            <div className={styles.popover} style={popoverShadow}>
              {MENU_ROWS.map((row, index) => (
                <Fragment key={row.label}>
                  {index === MENU_ROWS.length - 1 && <Separator className={styles.menuSeparator} />}
                  <div className={styles.menuRow}>
                    <Icon
                      name={row.icon}
                      size={16}
                      className={row.destructive ? styles.destructive : styles.mutedForeground}
                    />
                    <Text as="span" size="base" className={row.destructive ? styles.destructive : undefined}>
                      {row.label}
                    </Text>
                  </div>
                </Fragment>
              ))}
            </div>
          </div>
        </LabSection>

        <LabSection
          title="Toast"
          description="A Notification-style surface on the popover tier with the strong hairline."
        >
          <div className={styles.toast} style={toastShadow}>
            <div className={styles.toastIcon}>
              <Icon name="circle-check-big" size={18} className={styles.toastSuccessIcon} />
            </div>
            <div className={styles.toastBody}>
              <Text size="base" weight="semibold" className={styles.singleLine}>
                Changes saved
              </Text>
              <Text size="sm" tone="dim" className={styles.twoLines}>
                Your workspace is up to date.
              </Text>
            </div>
            <Icon name="x" size={16} className={styles.mutedForeground} />
          </div>
        </LabSection>

        <LabSection
          title="ItemGroup"
          description="Flat rows on background: hairlines from border, muted media tiles, a switch on the muted track."
          inset={false}
        >
          <ItemGroup footer="Rows carry the 16 pt inset; there is no box around the group.">
            <Item>
              <ItemMedia><Icon name="bell" size={18} /></ItemMedia>
              <ItemContent>
                <ItemTitle>Push notifications</ItemTitle>
                <ItemDescription>Replies and mentions</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Switch
                  aria-label="Push notifications"
                  checked={push}
                  onCheckedChange={value => dispatch({ type: 'pushChanged', push: value })}
                />
              </ItemActions>
            </Item>
            <Item onClick={() => {}}>
              <ItemMedia><Icon name="moon" size={18} /></ItemMedia>
              <ItemContent>
                <ItemTitle>Appearance</ItemTitle>
                <ItemDescription>{scheme === 'dark' ? 'Dark' : 'Light'}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <ItemChevron />
              </ItemActions>
            </Item>
            <Item>
              <ItemMedia><Icon name="eye" size={18} /></ItemMedia>
              <ItemContent>
                <ItemTitle>Visibility</ItemTitle>
              </ItemContent>
              <ItemActions>
                <ItemDescription>Team only</ItemDescription>
              </ItemActions>
            </Item>
          </ItemGroup>
        </LabSection>
      </div>
    </div>
  )
}
