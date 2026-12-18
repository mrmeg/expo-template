/**
 * An icon by name, drawn from the same glyph tables the Expo and NitroUI apps
 * draw from: the kit's builtins and the app's `client/icons.json` set. Add a
 * name there and run `bun run gen` at the repository root; every app gets it.
 *
 * The icon takes its color from the text around it (`currentColor`). An icon
 * beside text that says the same thing needs no label and is hidden from
 * assistive tech; one that stands alone takes `label`.
 */
import { createElement, type SVGAttributes } from 'react'

import { appIcons } from '@/client/icons.generated'
import { BUILTIN_ICONS } from '@mrmeg/expo-ui/components/iconBuiltins.generated'

import { cx } from './cx'
import styles from './Icon.module.css'

const GLYPHS = { ...BUILTIN_ICONS, ...appIcons }

export type IconName = keyof typeof GLYPHS

/** Every name the glyph tables hold, in alphabetical order: the kit's builtins and the app's set. */
export const ICON_NAMES: readonly IconName[] = (Object.keys(GLYPHS) as IconName[]).sort()

/** Whether a runtime value (a registry entry, a server payload) names an icon. */
export function isIconName(value: unknown): value is IconName {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(GLYPHS, value)
}

export interface IconProps extends Omit<SVGAttributes<SVGSVGElement>, 'name'> {
  name: IconName
  /** Width and height in px. @default 20 */
  size?: number
  /** What the icon means, when no text beside it says so. */
  label?: string
}

export function Icon({ name, size = 20, label, className, ...rest }: IconProps) {
  const glyph: ReadonlyArray<readonly [string, Readonly<Record<string, string>>]> = GLYPHS[name]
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
