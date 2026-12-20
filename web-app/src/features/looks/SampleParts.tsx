/**
 * Building blocks for the Home and Settings look-preview samples
 * (`client/showcase/looks/parts.tsx`).
 *
 * Scheme-specific demo values (Glass's orb colors, panel border and tab bar)
 * ride as CSS custom properties so SSR and hydration never branch on scheme.
 */
import { useState, type CSSProperties, type ReactNode } from 'react'

import { useLookDisplay, type SampleScreen } from '@/client/showcase/looks/context'
import type { FontVariant } from '@mrmeg/expo-ui/constants'

import { Button, Card, cx, Icon, Text, type IconName, type TextFamily, type TextSize, type TextWeight } from '@mrmeg/web-ui'

import styles from './SampleParts.module.css'

const STEP_PX: Partial<Record<TextSize, number>> = { xl: 22, xxl: 28, display: 34 }

function mapFamily(variant: FontVariant | undefined): TextFamily | undefined {
  if (variant === 'serif') return 'serif'
  if (variant === 'mono') return 'mono'
  if (variant === 'sansSerif') return 'sans'
  return undefined
}

const ORBS: Record<SampleScreen, readonly { size: number; left?: number; right?: number; top: number }[]> = {
  home: [
    { size: 300, right: -110, top: 96 },
    { size: 190, left: -70, top: 300 },
  ],
  settings: [
    { size: 260, left: -90, top: 60 },
    { size: 200, right: -80, top: 470 },
  ],
}

export function SampleFrame({
  screen,
  className,
  children,
}: {
  screen: SampleScreen
  className?: string
  children: ReactNode
}) {
  const display = useLookDisplay()
  const orbs = display.orbs

  return (
    <div className={cx(styles.frame, className)}>
      {orbs !== undefined && ORBS[screen].map((orb, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={styles.orb}
          style={{
            'width': orb.size,
            'height': orb.size,
            'left': orb.left,
            'right': orb.right,
            'top': orb.top,
            '--orb-light': orbs.light[index],
            '--orb-dark': orbs.dark[index],
          } as CSSProperties}
        />
      ))}
      <div className={styles.frameContent}>{children}</div>
    </div>
  )
}

export function SectionLabel({ children }: { children: string }) {
  return (
    <Text as="h3" semantic="eyebrow" tone="dim">
      {children}
    </Text>
  )
}

export function ScreenHeader({
  title,
  trailing,
}: {
  title: string
  trailing?: ReactNode
}) {
  const { title: titleSpec } = useLookDisplay()
  const size = titleSpec.size as TextSize
  const px = STEP_PX[size] ?? 28
  return (
    <div className={styles.header}>
      <div className={styles.headerText}>
        <Text
          as="h2"
          size={size}
          weight={titleSpec.weight as TextWeight}
          family={mapFamily(titleSpec.variant)}
          style={{ letterSpacing: `${titleSpec.tracking * px}px` }}
        >
          {title}
        </Text>
      </div>
      {trailing}
    </div>
  )
}

export function ListPanel({ children }: { children: ReactNode }) {
  const display = useLookDisplay()
  if (!display.glass) return <>{children}</>
  return (
    <div
      className={styles.glassListPanel}
      style={{
        '--panel-border-light': display.glass.panelBorder.light,
        '--panel-border-dark': display.glass.panelBorder.dark,
        '--panel-backdrop': display.glass.backdropFilter,
      } as CSSProperties}
    >
      {children}
    </div>
  )
}

export function useGlassCardStyle(): CSSProperties | undefined {
  const { glass } = useLookDisplay()
  if (!glass) return undefined
  return {
    backdropFilter: glass.backdropFilter,
    WebkitBackdropFilter: glass.backdropFilter,
  }
}

export function ActionButton({
  text,
  preset = 'default',
  tone,
  onClick,
  size = 'md',
  fullWidth,
}: {
  text: string
  preset?: 'default' | 'outline' | 'ghost'
  tone?: 'destructive'
  onClick?: () => void
  size?: 'sm' | 'md'
  fullWidth?: boolean
}) {
  return (
    <Button
      preset={preset}
      size={size}
      fullWidth={fullWidth}
      className={tone === 'destructive' ? styles.destructiveText : undefined}
      onClick={onClick}
    >
      {text}
    </Button>
  )
}

export function StatTile({
  label,
  value,
  unit,
  change,
}: {
  label: string
  value: string
  unit?: string
  change: { value: string; direction: 'up' | 'down' }
}) {
  const display = useLookDisplay()
  const figure = display.figure
  const size = (figure?.size as TextSize | undefined) ?? 'xxl'
  const px = STEP_PX[size] ?? 28
  const tone = change.direction === 'up' ? 'success' : 'destructive'
  return (
    <Card>
      <div className={styles.tile}>
        <Text semantic="caption" tone="dim" className={styles.tileLabel}>
          {label}
        </Text>
        <div className={styles.figureRow}>
          <Text
            as="span"
            size={size}
            weight={(figure?.weight as TextWeight | undefined) ?? 'bold'}
            family={mapFamily(figure?.variant)}
            className={styles.tabular}
            style={{ letterSpacing: `${(figure?.tracking ?? 0) * px}px` }}
          >
            {value}
          </Text>
          {unit !== undefined && unit !== '' && (
            <Text as="span" size="base" tone="dim" className={styles.unit}>
              {unit}
            </Text>
          )}
        </div>
        <div className={styles.changeRow}>
          <Icon
            name={change.direction === 'up' ? 'trending-up' : 'trending-down'}
            size={16}
            className={tone === 'success' ? styles.success : styles.destructive}
          />
          <Text as="span" size="sm" tone={tone}>
            {change.value}
          </Text>
        </div>
      </div>
    </Card>
  )
}

const TABS: readonly { key: string; label: string; icon: IconName; screen?: SampleScreen }[] = [
  { key: 'explore', label: 'Explore', icon: 'compass', screen: 'home' },
  { key: 'library', label: 'Library', icon: 'image' },
  { key: 'profile', label: 'Profile', icon: 'user' },
  { key: 'settings', label: 'Settings', icon: 'settings', screen: 'settings' },
]

export function MockTabBar({
  active,
  onNavigate,
}: {
  active: SampleScreen
  onNavigate?: (screen: SampleScreen) => void
}) {
  const display = useLookDisplay()
  const [selected, setSelected] = useState(active === 'home' ? 'explore' : 'settings')
  const glass = display.glass
  const floating = display.chrome === 'glass'

  const tabBarStyle = floating && glass
    ? ({
        '--tabbar-border-light': glass.panelBorder.light,
        '--tabbar-border-dark': glass.panelBorder.dark,
        '--tabbar-bg-light': glass.tabBar.light,
        '--tabbar-bg-dark': glass.tabBar.dark,
        '--tabbar-backdrop': glass.backdropFilter,
      } as CSSProperties)
    : undefined

  return (
    <div
      role="tablist"
      className={cx(styles.tabBar, floating ? styles.tabBarFloating : styles.tabBarPlain)}
      style={tabBarStyle}
    >
      {TABS.map((tab) => {
        const on = tab.key === selected
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={on}
            aria-label={tab.label}
            className={cx(styles.tab, on && styles.tabActive)}
            onClick={() => {
              setSelected(tab.key)
              if (tab.screen !== undefined) onNavigate?.(tab.screen)
            }}
          >
            <Icon name={tab.icon} size={24} />
            <Text as="span" size="xs" weight={on ? 'semibold' : 'medium'} tone="inherit">
              {tab.label}
            </Text>
            {on && display.tabDot && <span aria-hidden="true" className={styles.tabDot} />}
          </button>
        )
      })}
    </div>
  )
}
