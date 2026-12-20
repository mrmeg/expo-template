import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { buildLiveThemeOverrideCss } from '../src/features/looks/liveThemeOverride'
import { decodeBlurHash } from '../src/kit/blurhash'
import Constants from '../src/platform/expo-constants'

describe('blurhash decoder', () => {
  test('decodes the sample blurhash into RGBA pixels (bright top, dark bottom)', () => {
    const pixels = decodeBlurHash('L6PZfSi_.AyE_3t7t7R**0o#DgR4', 16, 16)
    expect(pixels).not.toBeNull()
    expect(pixels!.length).toBe(16 * 16 * 4)

    // Sample hash has a bright top row and a darker bottom row.
    const topLuma = (pixels![0]! + pixels![1]! + pixels![2]!) / 3
    const bottomOffset = (15 * 16) * 4
    const bottomLuma = (pixels![bottomOffset]! + pixels![bottomOffset + 1]! + pixels![bottomOffset + 2]!) / 3
    expect(topLuma).toBeGreaterThan(bottomLuma)
    expect(pixels![3]).toBe(255)
  })

  test('returns null for invalid blurhash strings', () => {
    expect(decodeBlurHash('')).toBeNull()
    expect(decodeBlurHash('short')).toBeNull()
    expect(decodeBlurHash('not-a-valid-blurhash-string')).toBeNull()
  })
})

describe('expo-constants sdkVersion', () => {
  test('reports the installed Expo major SDK version as <major>.0.0', () => {
    expect(Constants.expoConfig.sdkVersion).toMatch(/^\d+\.0\.0$/)
  })
})

describe('liveThemeOverride CSS builder', () => {
  test('emits light, dark, RGB triplets, and shape tokens', () => {
    const css = buildLiveThemeOverrideCss({
      light: { primary: '#6d28d9' },
      dark: { primary: '#a78bfa' },
      shape: { button: { borderRadius: 9999, withShadow: false } },
    })
    expect(css).toContain('--c-primary: #6d28d9; --c-primary-rgb: 109, 40, 217;')
    expect(css).toContain('--c-primary: #a78bfa; --c-primary-rgb: 167, 139, 250;')
    expect(css).toContain('--shape-button-radius: 9999px;')
    expect(css).toContain('--button-shadow: none;')
    expect(css).toContain('html[data-theme="dark"]')
  })
})

describe('shell and onboarding look fidelity', () => {
  test('sidebar section titles follow --eyebrow-* tokens and docked rail has no elevated shadow', () => {
    const shellCss = readFileSync(resolve(import.meta.dir, '../src/app/Shell.module.css'), 'utf8')
    const railBlock = /\.rail\s*\{[\s\S]*?\}/.exec(shellCss)?.[0] ?? ''
    const titleBlock = /\.sectionTitle\s*\{[\s\S]*?\}/.exec(shellCss)?.[0] ?? ''
    expect(railBlock).not.toContain('--shadow-elevated')
    expect(titleBlock).toContain('--eyebrow-size')
    expect(titleBlock).toContain('--eyebrow-weight')
    expect(titleBlock).toContain('--eyebrow-transform')
    expect(titleBlock).toContain('--eyebrow-tracking')
  })

  test('onboarding glow follows --screen-glow instead of hard-coding radial gradients', () => {
    const onboardingCss = readFileSync(
      resolve(import.meta.dir, '../src/features/onboarding/OnboardingPage.module.css'),
      'utf8',
    )
    expect(onboardingCss).toContain('var(--screen-glow)')
    expect(onboardingCss).not.toContain('--glow-a-0')
  })
})
