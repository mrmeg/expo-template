/**
 * An icon by name, drawn from the kit's builtin glyph table plus any glyphs
 * the host app registers at startup via `registerIcons(appIcons)`.
 *
 * The icon takes its color from the text around it (`currentColor`). An icon
 * beside text that says the same thing needs no label and is hidden from
 * assistive tech; one that stands alone takes `label`.
 */
import { createElement, type SVGAttributes } from 'react'

import type { IconGlyph, IconName as ExpoIconName } from '@mrmeg/expo-ui/components/Icon'
import { BUILTIN_ICONS } from '@mrmeg/expo-ui/components/iconBuiltins.generated'

import { cx } from './cx'
import styles from './Icon.module.css'

export type { IconGlyph }

/**
 * Every icon name registered in `@mrmeg/expo-ui/components/Icon`'s `IconRegistry`
 * (the kit's builtins plus whatever the host app's `icons.generated.ts` augments).
 */
export type IconName = ExpoIconName

const registry = new Map<string, IconGlyph>(Object.entries(BUILTIN_ICONS) as [string, IconGlyph][])

/**
 * Live sorted list of every currently registered icon name, kept in sync when
 * `registerIcons` is called.
 */
export const ICON_NAMES: IconName[] = (Array.from(registry.keys()) as IconName[]).sort()

/** Returns the sorted list of all registered icon names. */
export function getIconNames(): readonly IconName[] {
  return ICON_NAMES
}

/**
 * Make app-level glyphs drawable by name. Call once at module scope in the
 * app's root route (`registerIcons(appIcons)`) before any route renders.
 * Idempotent; a later call wins for any repeated name.
 */
export function registerIcons(icons: Readonly<Record<string, IconGlyph>>): void {
  let changed = false
  for (const [name, glyph] of Object.entries(icons)) {
    if (!registry.has(name)) changed = true
    registry.set(name, glyph)
  }
  if (changed) {
    const sorted = (Array.from(registry.keys()) as IconName[]).sort()
    ICON_NAMES.splice(0, ICON_NAMES.length, ...sorted)
  }
}

/** Whether a runtime value (a registry entry, a server payload) names a registered icon. */
export function isIconName(value: unknown): value is IconName {
  return typeof value === 'string' && registry.has(value)
}

export interface IconProps extends Omit<SVGAttributes<SVGSVGElement>, 'name'> {
  name: IconName
  /** Width and height in px. @default 20 */
  size?: number
  /** What the icon means, when no text beside it says so. */
  label?: string
}

export function Icon({ name, size = 20, label, className, ...rest }: IconProps) {
  const glyph = registry.get(name)
  if (!glyph) return null
  return (
    <svg
      className={cx(styles.icon, className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...(label === undefined ? { 'aria-hidden': true } : { 'role': 'img', 'aria-label': label })}
      {...rest}
    >
      {glyph.map(([tag, attributes], index) => createElement(tag, { key: index, ...attributes }))}
    </svg>
  )
}
