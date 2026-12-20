/**
 * `/looks/material-lab`: Material Lab (`client/showcase/MaterialLabScreen.tsx`).
 *
 * Glass on a screen built the way the Daylight boards build it: an ambient
 * sky glow at the top taking the listing's start-time color, flat content
 * (photos, titles, times), and `Glass` only on what floats over that content:
 * the back and share buttons, the title capsule, the photo chips and the buy
 * bar. Controls below the first photo switch the sky, material thickness, blur
 * and appearance.
 */
import { useRouter } from '@tanstack/react-router'
import { useState, type CSSProperties } from 'react'

import landscapePhoto from '@/assets/media/landscape.jpg?url'
import portraitPhoto from '@/assets/media/portrait.jpg?url'
import squarePhoto from '@/assets/media/square.jpg?url'
import { SKIES, SKY_INK_ON_FILL, type Sky } from '@/client/showcase/materialLabSkies'
import type { GlassMaterial } from '@mrmeg/expo-ui/constants'

import { setThemePreference, useThemePreference, type ThemePreference } from '@mrmeg/web-ui/ssr'
import {
  AmbientGlow,
  cx,
  Glass,
  Icon,
  Image,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  SegmentedControl,
  Switch,
  Text,
  type IconName,
} from '@mrmeg/web-ui'

import styles from './MaterialLabPage.module.css'

const MATERIALS: readonly { value: GlassMaterial; label: string }[] = [
  { value: 'thin', label: 'Thin' },
  { value: 'regular', label: 'Regular' },
  { value: 'thick', label: 'Thick' },
]

const THEME_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const EVENTS = [
  { id: 'walk', title: 'Christmas Walk at Fowler Park', venue: 'Fowler Park', photo: landscapePhoto },
  { id: 'market', title: 'Winter Market on the Square', venue: 'Downtown', photo: portraitPhoto },
  { id: 'show', title: 'Holiday Lights Drive-Through', venue: 'Fairgrounds', photo: squarePhoto },
] as const

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace(/^#/, '')
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function MaterialLabPage() {
  const router = useRouter()
  const themePreference = useThemePreference()
  const [skyId, setSkyId] = useState(SKIES[1]!.id)
  const [material, setMaterial] = useState<GlassMaterial>('regular')
  const [blur, setBlur] = useState(true)
  const sky = SKIES.find(entry => entry.id === skyId) ?? SKIES[0]!

  const skyVars = {
    '--sky-time-light': sky.ink,
    '--sky-time-dark': sky.color,
  } as CSSProperties

  function handleBack() {
    if (typeof window !== 'undefined' && window.history.length > 1 && router.history.canGoBack()) {
      router.history.back()
      return
    }
    void router.navigate({ to: '/looks' })
  }

  return (
    <div className={styles.scene} style={skyVars} data-screen-glow="off" data-testid="material-lab-scroll">
      <div className={styles.glowWrap} aria-hidden="true">
        <AmbientGlow colors={sky.glow} className={styles.glow} />
      </div>

      <div className={styles.edgeFade} aria-hidden="true" />

      <div className={styles.floatingTop}>
        <div className={styles.floatingRow}>
          <GlassButton icon="arrow-left" label="Back" blur={blur} onClick={handleBack} />
          <Glass material={material} blur={blur} className={styles.capsule}>
            <Text as="span" semantic="label" truncate>Material lab</Text>
          </Glass>
          <GlassButton icon="share" label="Share" blur={blur} />
        </div>
      </div>

      <div className={styles.column}>
        <div className={styles.header}>
          <Text semantic="caption" tone="dim">Friday, December 4</Text>
          <Text as="h1" size="display" weight="bold">{sky.label}</Text>
          <Text as="p" size="xxl" weight="bold" className={styles.timeText}>{sky.time}</Text>
        </div>

        <EventCard event={EVENTS[0]} sky={sky} material={material} blur={blur} />

        <ItemGroup title="Material" data-testid="material-lab-controls">
          <Item>
            <ItemContent>
              <ItemTitle>Sky</ItemTitle>
              <ItemDescription>The start time&apos;s color: the glow, the dot, the action</ItemDescription>
            </ItemContent>
          </Item>
          <div role="radiogroup" aria-label="Sky" className={styles.swatches}>
            {SKIES.map((entry) => {
              const selected = entry.id === sky.id
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${entry.label}, ${entry.time}`}
                  className={styles.swatchCell}
                  onClick={() => setSkyId(entry.id)}
                >
                  <span className={cx(styles.swatchRing, selected && styles.swatchRingSelected)}>
                    <span className={styles.swatch} style={{ backgroundColor: entry.color }} />
                  </span>
                  <Text as="span" size="sm" tone={selected ? 'default' : 'dim'} truncate>
                    {entry.label}
                  </Text>
                </button>
              )
            })}
          </div>

          <Item>
            <ItemContent>
              <ItemTitle id="material-thickness">Thickness</ItemTitle>
              <ItemDescription>Thin for chips on photos, regular for bars, thick for panels</ItemDescription>
            </ItemContent>
          </Item>
          <div className={styles.segment}>
            <SegmentedControl
              aria-labelledby="material-thickness"
              values={MATERIALS.map(entry => entry.label)}
              value={MATERIALS.find(entry => entry.value === material)?.label}
              onValueChange={label => setMaterial(MATERIALS.find(entry => entry.label === label)?.value ?? material)}
            />
          </div>

          <Item>
            <ItemContent>
              <ItemTitle id="material-blur">Blur</ItemTitle>
              <ItemDescription>Off shows the solid fill old Android and Reduce Transparency get</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Switch
                aria-labelledby="material-blur"
                checked={blur}
                onCheckedChange={setBlur}
              />
            </ItemActions>
          </Item>

          <Item>
            <ItemContent>
              <ItemTitle id="material-appearance">Appearance</ItemTitle>
            </ItemContent>
            <ItemActions>
              <SegmentedControl
                size="lg"
                aria-labelledby="material-appearance"
                values={THEME_OPTIONS.map(option => option.label)}
                value={THEME_OPTIONS.find(option => option.value === themePreference)?.label}
                onValueChange={(label) => {
                  const next = THEME_OPTIONS.find(option => option.label === label)
                  if (next) setThemePreference(next.value)
                }}
              />
            </ItemActions>
          </Item>
        </ItemGroup>

        {EVENTS.slice(1).map(event => (
          <EventCard key={event.id} event={event} sky={sky} material={material} blur={blur} />
        ))}
      </div>

      <div className={styles.floatingBottom}>
        <div className={styles.floatingRow}>
          <Glass material={material} blur={blur} className={styles.buyBar}>
            <div className={styles.buyBarText}>
              <Text as="span" size="lg" weight="bold" truncate>Free to $15</Text>
              <Text as="span" semantic="caption" tone="dim" truncate>{`Fri & Sat · ${sky.time}`}</Text>
            </div>
            <button
              type="button"
              className={styles.action}
              style={{ backgroundColor: sky.color, color: SKY_INK_ON_FILL }}
            >
              Get tickets
            </button>
          </Glass>
        </div>
      </div>
    </div>
  )
}

function GlassButton({
  icon,
  label,
  blur,
  onClick,
}: {
  icon: IconName
  label: string
  blur: boolean
  onClick?: () => void
}) {
  return (
    <Glass variant="control" blur={blur} className={styles.glassButton}>
      <button type="button" className={styles.pressFill} aria-label={label} onClick={onClick}>
        <Icon name={icon} size={24} />
      </button>
    </Glass>
  )
}

function EventCard({
  event,
  sky,
  material,
  blur,
}: {
  event: (typeof EVENTS)[number]
  sky: Sky
  material: GlassMaterial
  blur: boolean
}) {
  return (
    <article className={styles.event}>
      <div
        className={styles.photo}
        style={{ boxShadow: `0px 14px 130px -22px ${hexToRgba(sky.color, 0.16)}` }}
      >
        <Image source={event.photo} alt="" fill fit="cover" />
        <Glass material={material === 'regular' ? 'thin' : material} blur={blur} className={styles.chip}>
          <span
            aria-hidden="true"
            className={styles.dot}
            style={{ backgroundColor: sky.color, boxShadow: `0px 0px 8px ${hexToRgba(sky.color, 0.55)}` }}
          />
          <Text as="span" size="sm" weight="semibold">{`Until ${sky.time}`}</Text>
        </Glass>
      </div>
      <div className={styles.eventText}>
        <Text as="h2" size="lg" weight="semibold">{event.title}</Text>
        <Text semantic="caption" tone="dim">
          <span className={styles.timeText}>{sky.time}</span>
          {` · ${event.venue}`}
        </Text>
      </div>
    </article>
  )
}
