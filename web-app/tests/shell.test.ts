/**
 * Shell structure, header policy, viewport cookie, and destination tests.
 * Port of `client/features/navigation/__tests__/webNavShell.structure.test.ts`
 * adapted for web-app's DOM shell.
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import {
  APP_DESTINATIONS,
  LIBRARY_DESTINATIONS,
  stackHeaderTitleFor,
  WEB_SHELL_ALWAYS_HEADERLESS,
  WEB_SHELL_RAIL_HEADERLESS,
} from '../src/app/destinations'
import { hintsFromHeaders } from '../src/app/hints'
import { WEB_NAV_RAIL_WIDTH, WEB_NAV_TEST_IDS, WEB_TOP_BAR_HEIGHT } from '../src/app/Shell'
import { WEB_STACK_HEADER_ATTRIBUTE } from '../src/app/StackHeader'
import { roundViewportWidth, SCREEN_SIZES, viewportCookieString } from '../src/app/viewport'
import { WEB_TOP_BAR_HIDDEN_ATTRIBUTE } from '../src/app/webPageScroll'

const shellCss = readFileSync(resolve(import.meta.dir, '../src/app/Shell.module.css'), 'utf8')
const shellSource = readFileSync(resolve(import.meta.dir, '../src/app/Shell.tsx'), 'utf8')
const headerSource = readFileSync(resolve(import.meta.dir, '../src/app/StackHeader.tsx'), 'utf8')

describe('WebNavShell geometry and structure contract', () => {
  test('matches Expo rail width, top bar height, and breakpoint constants', () => {
    expect(WEB_NAV_RAIL_WIDTH).toBe(248)
    expect(WEB_TOP_BAR_HEIGHT).toBe(53)
    expect(SCREEN_SIZES.SMALL).toBe(768)
    expect(SCREEN_SIZES.MEDIUM).toBe(1000)
    expect(SCREEN_SIZES.LARGE).toBe(1200)
  })

  test('carries Expo test IDs and sticky stack header attribute', () => {
    expect(WEB_NAV_TEST_IDS.railShell).toBe('web-nav-shell-rail')
    expect(WEB_NAV_TEST_IDS.collapsedShell).toBe('web-nav-shell-collapsed')
    expect(WEB_NAV_TEST_IDS.overlayShell).toBe('web-nav-shell-overlay')
    expect(WEB_NAV_TEST_IDS.rail).toBe('web-nav-rail')
    expect(WEB_NAV_TEST_IDS.topBar).toBe('web-nav-top-bar')
    expect(WEB_NAV_TEST_IDS.pane).toBe('web-nav-pane')
    expect(WEB_STACK_HEADER_ATTRIBUTE).toBe('data-web-stack-header')
    expect(WEB_TOP_BAR_HIDDEN_ATTRIBUTE).toBe('data-web-top-bar')
  })

  test('shell stylesheet pins sticky rail, top bar, stack headers, keyboard focus, and reduced motion', () => {
    expect(shellCss).toContain('width: 248px;')
    expect(shellCss).toContain('height: 100dvh;')
    expect(shellCss).toContain('height: 53px;')
    expect(shellCss).toContain('height: 64px;')
    expect(shellCss).toContain('position: sticky;')
    expect(shellCss).toContain('top: 53px;')
    expect(shellCss).toContain("html[data-web-top-bar='hidden']")
    expect(shellCss).toContain(':not(:has(:focus-visible))')
    expect(shellCss).toContain(':has(:focus-visible)')
    expect(shellCss).toContain('prefers-reduced-motion: reduce')
  })

  test('StackHeader stamps data-web-stack-header="sticky" and Shell mounts it inside pane', () => {
    expect(headerSource).toContain('data-web-stack-header="sticky"')
    expect(shellSource).toContain('<StackHeader title={stackTitle} />')
  })
})

describe('WebMainLayout stack header policy', () => {
  test('tabs and full-bleed routes are headerless at every width', () => {
    for (const path of WEB_SHELL_ALWAYS_HEADERLESS) {
      expect(stackHeaderTitleFor(path, true)).toBeNull()
      expect(stackHeaderTitleFor(path, false)).toBeNull()
    }
  })

  test('gallery index routes are headerless on large screens and titled on narrow screens', () => {
    for (const path of WEB_SHELL_RAIL_HEADERLESS) {
      expect(stackHeaderTitleFor(path, true)).toBeNull()
      expect(stackHeaderTitleFor(path, false)).not.toBeNull()
    }
    expect(stackHeaderTitleFor('/components', false)).toBe('Components')
    expect(stackHeaderTitleFor('/blocks', false)).toBe('Blocks')
    expect(stackHeaderTitleFor('/templates', false)).toBe('Screen templates')
    expect(stackHeaderTitleFor('/looks', false)).toBe('Looks')
  })

  test('component, block, and look detail pages resolve their registry titles at all widths', () => {
    expect(stackHeaderTitleFor('/components/Button', true)).toBe('Button')
    expect(stackHeaderTitleFor('/components/Button', false)).toBe('Button')
    expect(stackHeaderTitleFor('/components/UnknownWidget', true)).toBe('Component')
    expect(stackHeaderTitleFor('/blocks/stat-row', true)).toBe('Stat row')
    expect(stackHeaderTitleFor('/blocks/unknown-block', true)).toBe('Block')
    expect(stackHeaderTitleFor('/looks/meridian', true)).toBe('Meridian')
    expect(stackHeaderTitleFor('/looks/unknown-look', true)).toBe('Look')
  })
})

describe('Library and App sidebar groups', () => {
  test('Library lists Overview, Components 46, Blocks 6, Templates 17, Looks 5', () => {
    expect(LIBRARY_DESTINATIONS.map(d => [d.id, d.to, d.count])).toEqual([
      ['overview', '/', undefined],
      ['components', '/components', 46],
      ['blocks', '/blocks', 6],
      ['templates', '/templates', 17],
      ['looks', '/looks', 5],
    ])
  })

  test('App lists Media, Profile, Settings', () => {
    expect(APP_DESTINATIONS.map(d => [d.label, d.to])).toEqual([
      ['media', '/media'],
      ['profile', '/profile'],
      ['settings', '/settings'],
    ])
  })
})

describe('SSR viewport cookie (mrmeg-vw)', () => {
  test('hintsFromHeaders reads mrmeg-vw cookie and falls back to User-Agent', () => {
    expect(hintsFromHeaders('mrmeg-vw=390', null).viewportWidth).toBe(390)
    expect(hintsFromHeaders('mrmeg-vw=1440', null).viewportWidth).toBe(1440)
    expect(hintsFromHeaders(null, null, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile').viewportWidth).toBe(390)
    expect(hintsFromHeaders(null, null, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)').viewportWidth).toBe(1280)
  })

  test('roundViewportWidth rounds to nearest 10 and writes SameSite=Lax cookie', () => {
    expect(roundViewportWidth(393)).toBe(390)
    expect(roundViewportWidth(1276)).toBe(1280)
    expect(viewportCookieString(393)).toContain('mrmeg-vw=390;')
    expect(viewportCookieString(393)).toContain('SameSite=Lax')
  })
})
