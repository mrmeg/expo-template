/**
 * What the first render has to know about the visitor: scheme, contrast,
 * language, and whether the rail is collapsed.
 *
 * The server reads them from the page request's cookies and stamps them on
 * `<html>` (`lang`, `data-theme`, `data-contrast`, `data-rail`). The browser's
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

export type Contrast = 'standard' | 'more'

export interface RequestHints {
  /** The scheme the server drew with. Absent on a first visit: CSS then follows the OS. */
  scheme: SsrColorScheme | undefined
  /** The contrast level the server drew with. Absent on a first visit: CSS then follows the OS. */
  contrast: Contrast | undefined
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
    language: isLanguage(language) ? language : languageFromAcceptHeader(acceptLanguage) ?? FALLBACK_LANGUAGE,
    railCollapsed: parseNavRailCollapsedCookie(cookie),
  }
}

/** The hints the server stamped on `<html>`, read back for the browser's first render. */
export function hintsFromDocument(root: HTMLElement): RequestHints {
  const { theme, contrast, rail } = root.dataset
  return {
    scheme: theme === 'light' || theme === 'dark' ? theme : undefined,
    contrast: contrast === 'more' || contrast === 'standard' ? contrast : undefined,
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
