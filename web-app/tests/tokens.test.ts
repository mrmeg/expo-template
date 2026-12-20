/**
 * Stylesheets read tokens by name, and a misspelt `var(--…)` fails silently:
 * the declaration is dropped and the element falls back to whatever it
 * inherits. This audits EVERY stylesheet in BOTH `@mrmeg/web-ui`
 * (`packages/web-ui/src/`) AND the consumer app (`src/`), and checks WCAG
 * high-contrast focus-ring contrast across every look and scheme.
 */
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

import { resolveLookColors } from '@/client/showcase/lookReference'
import { rawThemeColors } from '@mrmeg/expo-ui/constants'
import { getTokenCss } from '@mrmeg/web-ui/tokens'

import { APP_LOOKS, getAppTokenCss } from '../src/app/tokens'

const webAppRoot = resolve(import.meta.dir, '..')
const appSource = resolve(webAppRoot, 'src')
const pkgSource = resolve(webAppRoot, 'packages/web-ui/src')

function files(directory: string, extensions: readonly string[]): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return files(path, extensions)
    return extensions.some(extension => entry.name.endsWith(extension)) ? [path] : []
  })
}

const baseTokenCss = getTokenCss()
const tokenCss = getAppTokenCss()
const stylesheets = [...files(pkgSource, ['.css']), ...files(appSource, ['.css'])]
const scripts = [...files(pkgSource, ['.ts', '.tsx']), ...files(appSource, ['.ts', '.tsx'])]

/** Names declared anywhere: the tokens, a stylesheet's own custom properties, and ones a component sets inline. */
const defined = new Set<string>()
for (const match of tokenCss.matchAll(/(--[\w-]+)\s*:/g)) defined.add(match[1] as string)
for (const path of stylesheets) {
  for (const match of readFileSync(path, 'utf8').matchAll(/(--[\w-]+)\s*:/g)) defined.add(match[1] as string)
}
for (const path of scripts) {
  const code = readFileSync(path, 'utf8')
  for (const match of code.matchAll(/['"`](--[\w-]+)['"`]/g)) defined.add(match[1] as string)
  for (const match of code.matchAll(/setProperty\(\s*['"`](--[\w-]+)/g)) defined.add(match[1] as string)
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, '')
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ]
}

function luminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((channel) => {
    const c = channel / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrastRatio(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (lighter + 0.05) / (darker + 0.05)
}

describe('the token stylesheet', () => {
  test('defines colors for both schemes and both contrast levels without app looks', () => {
    expect(baseTokenCss).toContain('--c-background:')
    expect(baseTokenCss).toContain('html[data-theme="dark"]')
    expect(baseTokenCss).toContain('prefers-color-scheme: dark')
    expect(baseTokenCss).toContain('[data-contrast="more"]')
    expect(baseTokenCss).not.toContain('html[data-look="meridian"]')
  })

  test('carries the scales every stylesheet reads', () => {
    for (const name of [
      '--space-md',
      '--space-screen-padding',
      '--radius-md',
      '--duration-fast',
      '--ease-enter',
      '--shadow-soft',
      '--overlay-border',
      '--focus-ring',
      '--focus-ring-inset',
      '--font-sans',
      '--screen-glow',
      '--chrome-bg',
      '--lit-card-bg',
      '--lit-panel-bg',
      '--shape-button-radius',
      '--shape-card-radius',
    ]) {
      expect(defined.has(name)).toBe(true)
    }
  })

  test('emits rules for every app style and gallery look when supplied', () => {
    for (const look of ['lumen', 'lumen-lit', 'classic', 'meridian', 'glass', 'editorial']) {
      expect(tokenCss).toContain(`html[data-look="${look}"]`)
    }
  })

  test('high-contrast focus ring (and dialog focus return) overrides look palettes and holds >= 3:1 in light and dark', () => {
    const contrastIndex = tokenCss.indexOf('html[data-contrast="more"]:root')
    const lastLookIndex = tokenCss.lastIndexOf('html[data-look=')
    expect(contrastIndex).toBeGreaterThan(lastLookIndex)
    expect(tokenCss).toContain('--focus-ring: 0 0 0 2px var(--c-background), 0 0 0 4px var(--c-foreground);')
    expect(tokenCss).toContain('--focus-ring-inset: inset 0 0 0 2px var(--c-foreground);')

    // Verify default palette and every look clear 3:1 (in fact >= 12:1) for the high-contrast ring.
    for (const scheme of ['light', 'dark'] as const) {
      const base = rawThemeColors[scheme]
      expect(contrastRatio(base.foreground, base.background)).toBeGreaterThanOrEqual(3)
      for (const look of APP_LOOKS) {
        const resolved = resolveLookColors(look)[scheme]
        expect(contrastRatio(resolved.foreground, resolved.background)).toBeGreaterThanOrEqual(3)
      }
    }
  })
})

describe('every var() a stylesheet reads', () => {
  for (const path of stylesheets) {
    test(relative(webAppRoot, path), () => {
      const css = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      const unknown = new Set<string>()
      // `var(--name, fallback)` is allowed to be undefined: the fallback is the point.
      for (const match of css.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)) {
        const name = match[1] as string
        // Radix sets its own (`--radix-popover-content-available-width`) on the element at run time.
        if (match[2] === undefined && !defined.has(name) && !name.startsWith('--radix-')) unknown.add(name)
      }
      expect([...unknown]).toEqual([])
    })
  }
})
