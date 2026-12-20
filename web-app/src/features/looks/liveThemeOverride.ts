/**
 * Applies temporary runtime color and shape overrides to `<head>` while a
 * Looks lab screen (`/looks/themed-showcase` or `/looks/surface-lab`) is
 * mounted, mirroring `@mrmeg/expo-ui`'s `useThemeStore().setColors` and
 * `useThemeStore().setShape`.
 *
 * Uses a single `<style>` element with high-specificity `:root` selectors so
 * overrides beat both base tokens and active `html[data-look="..."]` rules,
 * switch instantaneously between light and dark schemes, and leave the rest of
 * the app untouched once removed on unmount.
 */
import type { ThemeColors } from '@mrmeg/expo-ui/constants'
import type { ShapeOverrides } from '@mrmeg/expo-ui/state'

const STYLE_ID = 'web-app-live-theme-override'

function kebab(name: string): string {
  return name.replace(/([a-z])([A-Z0-9])/g, '$1-$2').replace(/([0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

function toRgbTriplet(value: string): string | null {
  const rgbaMatch = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value)
  if (rgbaMatch) return `${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}`
  let hex = value.replace(/^#/, '')
  if (hex.length === 3) hex = `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`
  const match = /^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!match) return null
  return `${Number.parseInt(match[1] as string, 16)}, ${Number.parseInt(match[2] as string, 16)}, ${Number.parseInt(match[3] as string, 16)}`
}

function colorLines(colors: Partial<ThemeColors> | undefined): string[] {
  if (!colors) return []
  const lines: string[] = []
  for (const [token, value] of Object.entries(colors)) {
    if (typeof value !== 'string') continue
    const name = `--c-${kebab(token)}`
    const rgb = toRgbTriplet(value)
    lines.push(`${name}: ${value};${rgb ? ` ${name}-rgb: ${rgb};` : ''}`)
  }
  return lines
}

function shapeLines(shape: ShapeOverrides | undefined): string[] {
  if (!shape) return []
  const lines: string[] = []
  if (shape.button?.borderRadius !== undefined) {
    lines.push(`--shape-button-radius: ${shape.button.borderRadius}px;`)
  }
  if (shape.button?.withShadow === false) {
    lines.push('--button-shadow: none;')
  }
  if (shape.input?.borderRadius !== undefined) {
    lines.push(`--shape-input-radius: ${shape.input.borderRadius}px;`)
  }
  if (shape.card?.borderRadius !== undefined) {
    lines.push(`--shape-card-radius: ${shape.card.borderRadius}px;`)
  }
  if (shape.sheet?.borderRadius !== undefined) {
    lines.push(`--shape-sheet-radius: ${shape.sheet.borderRadius}px;`)
  }
  if (shape.badge?.borderRadius !== undefined) {
    lines.push(`--shape-badge-radius: ${shape.badge.borderRadius}px;`)
  }
  if (shape.dialog?.borderRadius !== undefined) {
    lines.push(`--shape-dialog-radius: ${shape.dialog.borderRadius}px;`)
  }
  return lines
}

export interface LiveThemeOverride {
  light?: Partial<ThemeColors>
  dark?: Partial<ThemeColors>
  shape?: ShapeOverrides
}

export function buildLiveThemeOverrideCss(override: LiveThemeOverride): string {
  const baseLines = [...shapeLines(override.shape), ...colorLines(override.light)]
  const darkLines = colorLines(override.dark)
  const blocks: string[] = []

  if (baseLines.length > 0) {
    // Specificity (0, 3, 1) appended at the end of <head> beats `html[data-look="..."]:root`.
    blocks.push(`html:root:root:root {\n  ${baseLines.join('\n  ')}\n}`)
  }

  if (darkLines.length > 0) {
    // Specificity (0, 4, 1) beats `html[data-look="..."][data-theme="dark"]:root`.
    blocks.push(
      `@media (prefers-color-scheme: dark) {\n  html:not([data-theme]):root:root:root {\n    ${darkLines.join('\n    ')}\n  }\n}`,
    )
    blocks.push(`html[data-theme="dark"]:root:root:root {\n  ${darkLines.join('\n  ')}\n}`)
  }

  return blocks.join('\n')
}

let activeOwner = 0

/** Claims the document override slot; returns an owner id for `update` / `release`. */
export function claimLiveThemeOverride(): number {
  activeOwner += 1
  return activeOwner
}

export function applyLiveThemeOverride(owner: number, override: LiveThemeOverride): void {
  if (typeof document === 'undefined' || owner !== activeOwner) return
  const css = buildLiveThemeOverrideCss(override)
  let element = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (css === '') {
    element?.remove()
    return
  }
  if (element === null) {
    element = document.createElement('style')
    element.id = STYLE_ID
    document.head.appendChild(element)
  }
  element.textContent = css
}

export function releaseLiveThemeOverride(owner: number): void {
  if (typeof document === 'undefined' || owner !== activeOwner) return
  document.getElementById(STYLE_ID)?.remove()
}
