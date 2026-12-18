/**
 * The boot script is a string that runs in the head before first paint, so no
 * compiler or type checker ever reads it. This runs it against a stand-in
 * document.
 */
import { expect, test } from 'bun:test'

import { THEME_BOOT_SCRIPT } from '../src/app/theme'

interface Visitor {
  storedTheme?: string
  storedContrast?: string
  prefersDark?: boolean
  prefersMoreContrast?: boolean
  storageThrows?: boolean
}

function boot(visitor: Visitor) {
  const dataset: Record<string, string> = {}
  const cookies: Record<string, string> = {}
  const stored: Record<string, string | undefined> = {
    'user-theme-preference': visitor.storedTheme,
    'user-contrast-preference': visitor.storedContrast,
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
  expect(dataset).toEqual({ theme: 'dark', contrast: 'standard' })
  expect(cookies).toEqual({
    'color-scheme': 'dark',
    'contrast': 'standard',
    'theme-preference': 'system',
    'contrast-preference': 'system',
  })
})

test('a stored choice wins over the device', () => {
  const { dataset, cookies } = boot({ storedTheme: 'light', storedContrast: 'more', prefersDark: true })
  expect(dataset).toEqual({ theme: 'light', contrast: 'more' })
  expect(cookies['theme-preference']).toBe('light')
  expect(cookies['contrast-preference']).toBe('more')
})

test('a stored value it does not know counts as system', () => {
  const { dataset, cookies } = boot({ storedTheme: 'sepia', prefersMoreContrast: true })
  expect(dataset).toEqual({ theme: 'light', contrast: 'more' })
  expect(cookies['theme-preference']).toBe('system')
})

test('blocked storage leaves the server\'s stamp alone and does not throw', () => {
  const { dataset, cookies } = boot({ storageThrows: true })
  expect(dataset).toEqual({})
  expect(cookies).toEqual({})
})
