import { describe, expect, test } from 'bun:test'

import { hintsFromHeaders, languageFromAcceptHeader } from '../src/app/hints'

describe('hintsFromHeaders', () => {
  test('a first visit knows only the language the browser asked for', () => {
    expect(hintsFromHeaders(null, 'es-MX,es;q=0.9,en;q=0.8')).toEqual({
      scheme: undefined,
      contrast: undefined,
      themePreference: 'system',
      contrastPreference: 'system',
      language: 'es',
      railCollapsed: false,
    })
  })

  test('reads every cookie the client writes', () => {
    const cookie = 'color-scheme=dark; contrast=more; theme-preference=dark; contrast-preference=more; lang=es; nav-rail-collapsed=1'
    expect(hintsFromHeaders(cookie, 'en')).toEqual({
      scheme: 'dark',
      contrast: 'more',
      themePreference: 'dark',
      contrastPreference: 'more',
      language: 'es',
      railCollapsed: true,
    })
  })

  test('a cookie with a value it does not know is ignored, not trusted', () => {
    const hints = hintsFromHeaders('color-scheme=sepia; contrast=max; theme-preference=<script>; lang=xx', undefined)
    expect(hints.scheme).toBeUndefined()
    expect(hints.contrast).toBeUndefined()
    expect(hints.themePreference).toBe('system')
    expect(hints.language).toBe('en')
  })

  test('the language cookie wins over Accept-Language', () => {
    expect(hintsFromHeaders('lang=en', 'es').language).toBe('en')
  })
})

describe('languageFromAcceptHeader', () => {
  test('follows the q values, not the order written', () => {
    expect(languageFromAcceptHeader('en;q=0.5, es;q=0.9')).toBe('es')
  })

  test('skips languages the app has no translation for', () => {
    expect(languageFromAcceptHeader('fr-CA, de;q=0.9, es;q=0.1')).toBe('es')
  })

  test('a language refused with q=0 is never chosen', () => {
    expect(languageFromAcceptHeader('es;q=0, fr')).toBeUndefined()
  })

  test('nothing supported, or no header, is undefined', () => {
    expect(languageFromAcceptHeader('fr, de')).toBeUndefined()
    expect(languageFromAcceptHeader(null)).toBeUndefined()
  })
})
