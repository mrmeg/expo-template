/**
 * What the first render has to know about the visitor: scheme, contrast, the
 * preference behind each (`system` or a fixed choice), look, language, rail
 * state, onboarding state, and viewport width.
 *
 * The server reads them from the page request's cookies and stamps them on
 * `<html>` (`lang`, `data-rail`, `data-server-theme`, `data-server-contrast`,
 * `data-server-look`, and the `data-*-preference` attributes). The browser's
 * first render reads those stamps back, never its own storage, so the tree it
 * hydrates is the tree the server drew.
 *
 * Cookie names match the Expo web build (`color-scheme`, `nav-rail-collapsed`,
 * `has-seen-onboarding`, `mrmeg-vw`), so one origin serving either build reads
 * the same preferences.
 */
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'

export type SsrColorScheme = 'light' | 'dark'

/** Matches `AppStyle`, `APP_STYLE_STORAGE_KEY` and `DEFAULT_APP_STYLE` in `client/features/app/appStyleStore.ts`. */
export type AppStyle = 'refined' | 'lumen' | 'lumen-lit'
export const DEFAULT_APP_STYLE: AppStyle = 'lumen'
export const APP_STYLE_VALUES: readonly AppStyle[] = ['refined', 'lumen', 'lumen-lit']

export const COLOR_SCHEME_COOKIE = 'color-scheme'
export const LOOK_COOKIE = 'app-style'
export const LANGUAGE_COOKIE = 'lang'
export const CONTRAST_COOKIE = 'contrast'
export const NAV_RAIL_COOKIE = 'nav-rail-collapsed'
export const ONBOARDING_SEEN_COOKIE = 'has-seen-onboarding'
export const VIEWPORT_COOKIE = 'mrmeg-vw'
/** What the visitor chose, as opposed to what it resolved to: Settings draws its controls from these. */
export const THEME_PREFERENCE_COOKIE = 'theme-preference'
export const CONTRAST_PREFERENCE_COOKIE = 'contrast-preference'

export const SSR_VIEWPORT = {
  MOBILE: 390,
  TABLET: 820,
  DESKTOP: 1280,
} as const

const MIN_PLAUSIBLE_WIDTH = 200
const MAX_PLAUSIBLE_WIDTH = 10000
const TABLET_UA_PATTERN = /\b(iPad|Android(?!.*Mobile)|Tablet|Tab)\b/i
const MOBILE_UA_PATTERN = /\b(Mobi|iPhone|iPod|Android.*Mobile)\b/i

export type Language = 'en' | 'es'
export const LANGUAGES: readonly Language[] = ['en', 'es']
export const FALLBACK_LANGUAGE: Language = 'en'

export type Contrast = 'standard' | 'more'
export type ThemePreference = 'system' | 'light' | 'dark'
export type ContrastPreference = 'system' | 'standard' | 'more'

function themePreference(value: string | undefined): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system'
}

function contrastPreference(value: string | undefined): ContrastPreference {
  return value === 'standard' || value === 'more' ? value : 'system'
}

export function isAppStyle(value: string | undefined): value is AppStyle {
  return value === 'refined' || value === 'lumen' || value === 'lumen-lit'
}

function appStyle(value: string | undefined): AppStyle {
  return isAppStyle(value) ? value : DEFAULT_APP_STYLE
}

export interface RequestHints {
  /** The scheme the server drew with. Absent on a first visit: CSS then follows the OS. */
  scheme: SsrColorScheme | undefined
  /** The contrast level the server drew with. Absent on a first visit: CSS then follows the OS. */
  contrast: Contrast | undefined
  /** `system` unless the visitor fixed one. */
  themePreference: ThemePreference
  contrastPreference: ContrastPreference
  /** The app look the server drew with (`lumen` by default, matching Expo). */
  look: AppStyle
  language: Language
  railCollapsed: boolean
  /** Whether the visitor has completed onboarding (`has-seen-onboarding=1` cookie). */
  hasSeenOnboarding: boolean
  /** Viewport width detected from `mrmeg-vw` cookie or User-Agent. */
  viewportWidth: number
}

function cookieValue(header: string | null | undefined, name: string): string | undefined {
  if (!header) return undefined
  const match = new RegExp(`(?:^|;)\\s*${name}=([^;]*)`).exec(header)
  return match?.[1]?.trim()
}

function parseColorScheme(header: string | null | undefined): SsrColorScheme | undefined {
  const value = cookieValue(header, COLOR_SCHEME_COOKIE)
  return value === 'light' || value === 'dark' ? value : undefined
}

function parseViewportWidth(header: string | null | undefined, userAgent?: string | null): number {
  const raw = cookieValue(header, VIEWPORT_COOKIE)
  if (raw !== undefined && /^\d+$/.test(raw)) {
    const parsed = Number.parseInt(raw, 10)
    if (Number.isFinite(parsed) && parsed >= MIN_PLAUSIBLE_WIDTH && parsed <= MAX_PLAUSIBLE_WIDTH) {
      return parsed
    }
  }
  const ua = userAgent ?? ''
  if (TABLET_UA_PATTERN.test(ua)) return SSR_VIEWPORT.TABLET
  if (MOBILE_UA_PATTERN.test(ua)) return SSR_VIEWPORT.MOBILE
  return SSR_VIEWPORT.DESKTOP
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

export function hintsFromHeaders(
  cookie: string | null | undefined,
  acceptLanguage: string | null | undefined,
  userAgent?: string | null,
): RequestHints {
  const contrast = cookieValue(cookie, CONTRAST_COOKIE)
  const language = cookieValue(cookie, LANGUAGE_COOKIE)
  return {
    scheme: parseColorScheme(cookie),
    contrast: contrast === 'more' || contrast === 'standard' ? contrast : undefined,
    themePreference: themePreference(cookieValue(cookie, THEME_PREFERENCE_COOKIE)),
    contrastPreference: contrastPreference(cookieValue(cookie, CONTRAST_PREFERENCE_COOKIE)),
    look: appStyle(cookieValue(cookie, LOOK_COOKIE)),
    language: isLanguage(language) ? language : languageFromAcceptHeader(acceptLanguage) ?? FALLBACK_LANGUAGE,
    railCollapsed: cookieValue(cookie, NAV_RAIL_COOKIE) === '1',
    hasSeenOnboarding: cookieValue(cookie, ONBOARDING_SEEN_COOKIE) === '1',
    viewportWidth: parseViewportWidth(cookie, userAgent),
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
  const { serverTheme: theme, serverContrast: contrast, serverLook: look, rail, onboardingSeen, viewportWidth } = root.dataset
  const parsedWidth = viewportWidth ? Number.parseInt(viewportWidth, 10) : Number.NaN
  return {
    scheme: theme === 'light' || theme === 'dark' ? theme : undefined,
    contrast: contrast === 'more' || contrast === 'standard' ? contrast : undefined,
    themePreference: themePreference(root.dataset.themePreference),
    contrastPreference: contrastPreference(root.dataset.contrastPreference),
    look: appStyle(look),
    language: isLanguage(root.lang) ? root.lang : FALLBACK_LANGUAGE,
    railCollapsed: rail === 'collapsed',
    hasSeenOnboarding: onboardingSeen === '1',
    viewportWidth: Number.isFinite(parsedWidth) && parsedWidth > 0 ? parsedWidth : SSR_VIEWPORT.DESKTOP,
  }
}

/**
 * This render's hints: from the request on the server, from the stamps in the
 * browser. Call it once per router, which is once per request on the server.
 */
export const readRequestHints = createIsomorphicFn()
  .server((): RequestHints =>
    hintsFromHeaders(getRequestHeader('cookie'), getRequestHeader('accept-language'), getRequestHeader('user-agent')),
  )
  .client((): RequestHints => hintsFromDocument(document.documentElement))
