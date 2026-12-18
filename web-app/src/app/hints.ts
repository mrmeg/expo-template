/**
 * What the first render has to know about the visitor: scheme, contrast, the
 * preference behind each (`system` or a fixed choice), language, and whether
 * the rail is collapsed.
 *
 * The server reads them from the page request's cookies and stamps them on
 * `<html>` (`lang`, `data-rail`, `data-server-theme`, `data-server-contrast`
 * and the two `data-*-preference`). The browser's
 * first render reads those stamps back, never its own storage, so the tree it
 * hydrates is the tree the server drew. After that the client owns each one
 * (`theme.ts`, `i18n.ts`, the shell) and rewrites the cookie for the next
 * request. The cookie names are the Expo web build's (`shared/ssr*.ts`), so one
 * origin serving either build reads the same preferences.
 */
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'

import { parseColorSchemeCookie, type SsrColorScheme } from '@/shared/ssrColorScheme'
import { parseNavRailCollapsedCookie } from '@/shared/ssrNavRail'

export type Language = 'en' | 'es'
export const LANGUAGES: readonly Language[] = ['en', 'es']
export const FALLBACK_LANGUAGE: Language = 'en'

export const LANGUAGE_COOKIE = 'lang'
export const CONTRAST_COOKIE = 'contrast'
/** What the visitor chose, as opposed to what it resolved to: Settings draws its controls from these. */
export const THEME_PREFERENCE_COOKIE = 'theme-preference'
export const CONTRAST_PREFERENCE_COOKIE = 'contrast-preference'

export type Contrast = 'standard' | 'more'
export type ThemePreference = 'system' | 'light' | 'dark'
export type ContrastPreference = 'system' | 'standard' | 'more'

function themePreference(value: string | undefined): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system'
}

function contrastPreference(value: string | undefined): ContrastPreference {
  return value === 'standard' || value === 'more' ? value : 'system'
}

export interface RequestHints {
  /** The scheme the server drew with. Absent on a first visit: CSS then follows the OS. */
  scheme: SsrColorScheme | undefined
  /** The contrast level the server drew with. Absent on a first visit: CSS then follows the OS. */
  contrast: Contrast | undefined
  /** `system` unless the visitor fixed one. */
  themePreference: ThemePreference
  contrastPreference: ContrastPreference
  language: Language
  railCollapsed: boolean
}

function cookieValue(header: string | null | undefined, name: string): string | undefined {
  if (!header) return undefined
  const match = new RegExp(`(?:^|;)\\s*${name}=([^;]*)`).exec(header)
  return match?.[1]?.trim()
}

function isLanguage(value: string | undefined): value is Language {
  return value !== undefined && (LANGUAGES as readonly string[]).includes(value)
}

/** The first supported language of an `Accept-Language` header, in the header's own order of preference. */
export function languageFromAcceptHeader(header: string | null | undefined): Language | undefined {
  if (!header) return undefined
  const ranked = header
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().split(';')
      const quality = params.map(param => /^\s*q=([0-9.]+)\s*$/.exec(param)?.[1]).find(value => value !== undefined)
      return { primary: tag.split('-')[0]?.toLowerCase(), quality: quality === undefined ? 1 : Number(quality) }
    })
    .filter(entry => Number.isFinite(entry.quality) && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality)
  for (const entry of ranked) if (isLanguage(entry.primary)) return entry.primary
  return undefined
}

export function hintsFromHeaders(cookie: string | null | undefined, acceptLanguage: string | null | undefined): RequestHints {
  const contrast = cookieValue(cookie, CONTRAST_COOKIE)
  const language = cookieValue(cookie, LANGUAGE_COOKIE)
  return {
    scheme: parseColorSchemeCookie(cookie),
    contrast: contrast === 'more' || contrast === 'standard' ? contrast : undefined,
    themePreference: themePreference(cookieValue(cookie, THEME_PREFERENCE_COOKIE)),
    contrastPreference: contrastPreference(cookieValue(cookie, CONTRAST_PREFERENCE_COOKIE)),
    language: isLanguage(language) ? language : languageFromAcceptHeader(acceptLanguage) ?? FALLBACK_LANGUAGE,
    railCollapsed: parseNavRailCollapsedCookie(cookie),
  }
}

/**
 * The hints the server stamped on `<html>`, read back for the browser's first
 * render. The scheme and contrast come from `data-server-*`, not from
 * `data-theme` and `data-contrast`: the boot script corrects those two before
 * React hydrates, and a hook that hydrated from the corrected value would
 * draw text the server never sent.
 */
export function hintsFromDocument(root: HTMLElement): RequestHints {
  const { serverTheme: theme, serverContrast: contrast, rail } = root.dataset
  return {
    scheme: theme === 'light' || theme === 'dark' ? theme : undefined,
    contrast: contrast === 'more' || contrast === 'standard' ? contrast : undefined,
    themePreference: themePreference(root.dataset.themePreference),
    contrastPreference: contrastPreference(root.dataset.contrastPreference),
    language: isLanguage(root.lang) ? root.lang : FALLBACK_LANGUAGE,
    railCollapsed: rail === 'collapsed',
  }
}

/**
 * This render's hints: from the request on the server, from the stamps in the
 * browser. Call it once per router (`src/router.tsx`), which is once per
 * request on the server.
 */
export const readRequestHints = createIsomorphicFn()
  .server((): RequestHints => hintsFromHeaders(getRequestHeader('cookie'), getRequestHeader('accept-language')))
  .client((): RequestHints => hintsFromDocument(document.documentElement))
