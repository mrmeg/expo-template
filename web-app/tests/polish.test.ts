import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { decodeBlurHash } from '@mrmeg/web-ui/kit/blurhash'
import { decodeThumbHash } from '@mrmeg/web-ui/kit/thumbhash'
import Constants from '@mrmeg/web-ui/platform/expo-constants'

import { buildLiveThemeOverrideCss } from '../src/features/looks/liveThemeOverride'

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

describe('thumbhash decoder', () => {
  test('decodes the reference landscape thumbhash into expected dimensions and opaque RGBA pixels', () => {
    // Reference opaque landscape ThumbHash from Evan Wallace's corpus (21 bytes).
    const decoded = decodeThumbHash('3OcRJYB4d3h/iIeHeEh3eIhw+j2w')
    expect(decoded).not.toBeNull()
    expect(decoded!.width).toBe(32)
    expect(decoded!.height).toBeLessThan(32)
    expect(decoded!.height).toBeGreaterThan(0)
    expect(decoded!.rgba.length).toBe(decoded!.width * decoded!.height * 4)
    // Opaque image: every alpha byte is 255.
    for (let i = 3; i < decoded!.rgba.length; i += 4) {
      expect(decoded!.rgba[i]).toBe(255)
    }
  })

  test('decodes a thumbhash with an alpha channel and URL-safe base64 characters', () => {
    // Minimal synthetic valid alpha ThumbHash: hasAlpha=1, isLandscape=1, rawDim=3 -> lx=5, ly=3.
    // Nibbles needed: l(5x3 triangular)=9, p(3x3)=5, q(3x3)=5, a(5x5)=14 => 33 nibbles => 17 bytes + 6 header = 23 bytes.
    const bytes = new Uint8Array(23)
    // header24: l_dc=32, p_dc=32, q_dc=32, l_scale=0, hasAlpha=1 -> bit 23 set
    bytes[0] = 32
    bytes[1] = 8
    bytes[2] = 0x80
    // header16: rawDim=3 (bits 0..2), isLandscape=1 (bit 15)
    bytes[3] = 3
    bytes[4] = 0x80
    // alpha byte: a_dc=7 (~0.47 alpha), a_scale=0
    bytes[5] = 7
    const b64 = Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

    const decoded = decodeThumbHash(b64)
    expect(decoded).not.toBeNull()
    expect(decoded!.width).toBe(32)
    expect(decoded!.height).toBe(19)
    // Semi-transparent alpha preserved (7/15 * 255 ≈ 119).
    expect(decoded!.rgba[3]).toBeGreaterThan(100)
    expect(decoded!.rgba[3]).toBeLessThan(140)
  })

  test('returns null for empty, malformed, or truncated thumbhashes', () => {
    expect(decodeThumbHash('')).toBeNull()
    expect(decodeThumbHash('not valid base64!!!')).toBeNull()
    expect(decodeThumbHash('AAAA')).toBeNull()
    // Valid header length but truncated AC payload.
    expect(decodeThumbHash('3OcRJYB4')).toBeNull()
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

describe('kit contracts (InputOTP, MediaViewer, Image)', () => {
  const kitDir = resolve(import.meta.dir, '../packages/web-ui/src/kit')

  test('InputOTP implements autoFocus, readOnly, ref forwarding, prop passthrough, and label/slotLabel i18n props', () => {
    const source = readFileSync(resolve(kitDir, 'InputOTP.tsx'), 'utf8')
    expect(source).toContain('readOnly?: boolean')
    expect(source).toContain('slotLabel?: (position: number, length: number) => string')
    expect(source).toContain('label?: string')
    expect(source).toContain('focusInputOTP(wrapperRef.current)')
    expect(source).toContain('{...rest}')
  })

  test('MediaViewer and Video expose translatable label props and MediaLibrary passes them', () => {
    const viewerSource = readFileSync(resolve(kitDir, 'MediaViewer.tsx'), 'utf8')
    const videoSource = readFileSync(resolve(kitDir, 'Video.tsx'), 'utf8')
    const librarySource = readFileSync(resolve(import.meta.dir, '../src/features/media/MediaLibrary.tsx'), 'utf8')
    expect(viewerSource).toContain('export interface MediaViewerLabels extends VideoLabels')
    expect(viewerSource).toContain('labels?: MediaViewerLabels')
    expect(videoSource).toContain('export interface VideoLabels')
    expect(videoSource).toContain('labels?: VideoLabels')
    expect(librarySource).toContain('labels={viewerLabels}')
  })

  test('Image loads both blurhash and thumbhash decoders lazily via dynamic import()', () => {
    const imageSource = readFileSync(resolve(kitDir, 'Image.tsx'), 'utf8')
    expect(imageSource).toContain("import('./blurhash')")
    expect(imageSource).toContain("import('./thumbhash')")
    expect(imageSource).not.toMatch(/^import .* from ['"]\.\/(blurhash|thumbhash)['"]/m)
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
