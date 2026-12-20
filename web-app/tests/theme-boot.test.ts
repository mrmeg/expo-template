/**
 * The boot script is a string that runs in the head before first paint, so no
 * compiler or type checker ever reads it. This runs it against a stand-in
 * document.
 */
import { expect, test } from 'bun:test'

import { THEME_BOOT_SCRIPT } from '@mrmeg/web-ui/ssr'

interface Visitor {
  storedTheme?: string
  storedContrast?: string
  storedLook?: string
  serverLook?: string
  prefersDark?: boolean
  prefersMoreContrast?: boolean
  storageThrows?: boolean
}

function boot(visitor: Visitor) {
  const dataset: Record<string, string> = {}
  if (visitor.serverLook !== undefined) dataset.look = visitor.serverLook
  const cookies: Record<string, string> = {}
  const stored: Record<string, string | undefined> = {
    'user-theme-preference': visitor.storedTheme,
    'user-contrast-preference': visitor.storedContrast,
    'app-style': visitor.storedLook,
  }
  const document = {
    documentElement: { dataset },
    set cookie(value: string) {
      const [pair = ''] = value.split(';')
      const [name = '', cookieValue = ''] = pair.split('=')
      cookies[name] = cookieValue
    },
  }
  const window = {
    matchMedia: (query: string) => ({
      matches: query.includes('prefers-color-scheme') ? visitor.prefersDark === true : visitor.prefersMoreContrast === true,
    }),
  }
  const localStorage = {
    getItem(key: string) {
      if (visitor.storageThrows) throw new Error('blocked')
      return stored[key] ?? null
    },
  }
  new Function('document', 'window', 'localStorage', THEME_BOOT_SCRIPT)(document, window, localStorage)
  return { dataset, cookies }
}

test('with nothing stored it follows the device and says so to the server', () => {
  const { dataset, cookies } = boot({ prefersDark: true })
  expect(dataset).toEqual({ theme: 'dark', contrast: 'standard', look: 'lumen' })
  expect(cookies).toEqual({
    'color-scheme': 'dark',
    'contrast': 'standard',
    'theme-preference': 'system',
    'contrast-preference': 'system',
    'app-style': 'lumen',
  })
})

test('a stored choice wins over the device and over a stale server look', () => {
  const { dataset, cookies } = boot({
    storedTheme: 'light',
    storedContrast: 'more',
    storedLook: 'lumen-lit',
    serverLook: 'refined',
    prefersDark: true,
  })
  expect(dataset).toEqual({ theme: 'light', contrast: 'more', look: 'lumen-lit' })
  expect(cookies['theme-preference']).toBe('light')
  expect(cookies['contrast-preference']).toBe('more')
  expect(cookies['app-style']).toBe('lumen-lit')
})

test('with no stored look it keeps a valid server-stamped look cookie', () => {
  const { dataset, cookies } = boot({ serverLook: 'refined' })
  expect(dataset.look).toBe('refined')
  expect(cookies['app-style']).toBe('refined')
})

test('a stored value it does not know counts as system / default look', () => {
  const { dataset, cookies } = boot({ storedTheme: 'sepia', storedLook: 'neon', prefersMoreContrast: true })
  expect(dataset).toEqual({ theme: 'light', contrast: 'more', look: 'lumen' })
  expect(cookies['theme-preference']).toBe('system')
  expect(cookies['app-style']).toBe('lumen')
})

test('blocked storage leaves the server\'s stamp alone and does not throw', () => {
  const { dataset, cookies } = boot({ storageThrows: true })
  expect(dataset).toEqual({})
  expect(cookies).toEqual({})
})
