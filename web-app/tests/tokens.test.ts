/**
 * Stylesheets read tokens by name, and a misspelt `var(--…)` fails silently:
 * the declaration is dropped and the element falls back to whatever it
 * inherits. This checks every name a stylesheet reads against what is defined.
 */
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

import { getTokenCss } from '../src/kit/tokens'

const source = resolve(import.meta.dir, '../src')

function files(directory: string, extensions: readonly string[]): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return files(path, extensions)
    return extensions.some(extension => entry.name.endsWith(extension)) ? [path] : []
  })
}

const tokenCss = getTokenCss()
const stylesheets = files(source, ['.css'])
const scripts = files(source, ['.ts', '.tsx'])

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

describe('the token stylesheet', () => {
  test('defines colors for both schemes and both contrast levels', () => {
    expect(tokenCss).toContain('--c-background:')
    expect(tokenCss).toContain('html[data-theme="dark"]')
    expect(tokenCss).toContain('prefers-color-scheme: dark')
    expect(tokenCss).toContain('[data-contrast="more"]')
  })

  test('carries the scales every stylesheet reads', () => {
    for (const name of ['--space-md', '--space-screen-padding', '--radius-md', '--duration-fast', '--ease-enter', '--shadow-soft', '--overlay-border', '--focus-ring', '--font-sans', '--screen-glow', '--chrome-bg', '--lit-card-bg', '--lit-panel-bg', '--shape-button-radius', '--shape-card-radius']) {
      expect(defined.has(name)).toBe(true)
    }
  })

  test('emits rules for every app style and gallery look', () => {
    for (const look of ['lumen', 'lumen-lit', 'classic', 'meridian', 'glass', 'editorial']) {
      expect(tokenCss).toContain(`html[data-look="${look}"]`)
    }
  })
})

describe('every var() a stylesheet reads', () => {
  for (const path of stylesheets) {
    test(relative(source, path), () => {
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
