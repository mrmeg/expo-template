/**
 * The visitor's theme, contrast, and look preference on the web, synchronized
 * between localStorage, `<html data-theme data-contrast data-look>`, and SSR
 * cookies so first paint matches without hydration drift.
 */
import { useSyncExternalStore } from 'react'

import {
  APP_STYLE_VALUES,
  COLOR_SCHEME_COOKIE,
  CONTRAST_COOKIE,
  CONTRAST_PREFERENCE_COOKIE,
  DEFAULT_APP_STYLE,
  isAppStyle,
  LOOK_COOKIE,
  THEME_PREFERENCE_COOKIE,
  type AppStyle,
  type Contrast,
  type ContrastPreference,
  type ThemePreference,
} from './hints'
import { useHints } from './hintsContext'

export type { AppStyle, Contrast, ContrastPreference, ThemePreference } from './hints'

/** Matches `THEME_STORAGE_KEY`, `CONTRAST_STORAGE_KEY`, and `APP_STYLE_STORAGE_KEY`. */
const THEME_KEY = 'user-theme-preference'
const CONTRAST_KEY = 'user-contrast-preference'
const LOOK_KEY = LOOK_COOKIE
const YEAR = 60 * 60 * 24 * 365

/** Runs before first paint. Plain ES5: it is not compiled. */
export const THEME_BOOT_SCRIPT
  = '(function(){try{var r=document.documentElement,m=window.matchMedia;'
  + `var t=localStorage.getItem("${THEME_KEY}");`
  + 'var s=(t==="dark"||(t!=="light"&&m("(prefers-color-scheme:dark)").matches))?"dark":"light";'
  + `r.dataset.theme=s;document.cookie="${COLOR_SCHEME_COOKIE}="+s+"; path=/; max-age=${YEAR}; SameSite=Lax";`
  + `document.cookie="${THEME_PREFERENCE_COOKIE}="+(t==="light"||t==="dark"?t:"system")+"; path=/; max-age=${YEAR}; SameSite=Lax";`
  + `var c=localStorage.getItem("${CONTRAST_KEY}");`
  + 'var k=(c==="more"||(c!=="standard"&&m("(prefers-contrast:more)").matches))?"more":"standard";'
  + `r.dataset.contrast=k;document.cookie="${CONTRAST_COOKIE}="+k+"; path=/; max-age=${YEAR}; SameSite=Lax";`
  + `document.cookie="${CONTRAST_PREFERENCE_COOKIE}="+(c==="more"||c==="standard"?c:"system")+"; path=/; max-age=${YEAR}; SameSite=Lax";`
  + `var l=localStorage.getItem("${LOOK_KEY}");`
  + 'var d=r.dataset.look;'
  + `var v=(l==="refined"||l==="lumen"||l==="lumen-lit")?l:(l===null&&(d==="refined"||d==="lumen"||d==="lumen-lit")?d:"${DEFAULT_APP_STYLE}");`
  + `r.dataset.look=v;document.cookie="${LOOK_COOKIE}="+v+"; path=/; max-age=${YEAR}; SameSite=Lax";`
  + '}catch(e){}})()'

type Listener = () => void
const listeners = new Set<Listener>()
let listening = false
/** Temporary look claimed by `/looks/$id`; never persisted to storage or cookies. */
let previewLook: string | null = null

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return (allowed as readonly string[]).includes(value ?? '') ? (value as T) : fallback
  } catch {
    return fallback
  }
}

export function getThemePreference(): ThemePreference {
  return read(THEME_KEY, ['system', 'light', 'dark'], 'system')
}

export function getContrastPreference(): ContrastPreference {
  return read(CONTRAST_KEY, ['system', 'standard', 'more'], 'system')
}

export function getLookPreference(): AppStyle {
  try {
    const value = localStorage.getItem(LOOK_KEY)
    if (value !== null) {
      return (APP_STYLE_VALUES as readonly string[]).includes(value) ? (value as AppStyle) : DEFAULT_APP_STYLE
    }
  } catch {
    // Fall through to the server's stamp when storage is blocked.
  }
  const stamped = typeof document !== 'undefined' ? document.documentElement.dataset.serverLook : undefined
  return isAppStyle(stamped) ? stamped : DEFAULT_APP_STYLE
}

/** Resolves theme, contrast and look against the OS and stamps `<html>` and the cookies. */
function apply(): void {
  const theme = getThemePreference()
  const scheme = theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme
  const contrastPreference = getContrastPreference()
  const contrast = contrastPreference === 'system'
    ? (matchMedia('(prefers-contrast: more)').matches ? 'more' : 'standard')
    : contrastPreference
  const look = getLookPreference()
  const root = document.documentElement
  root.dataset.theme = scheme
  root.dataset.contrast = contrast
  root.dataset.look = previewLook ?? look
  document.cookie = `${COLOR_SCHEME_COOKIE}=${scheme}; path=/; max-age=${YEAR}; SameSite=Lax`
  document.cookie = `${CONTRAST_COOKIE}=${contrast}; path=/; max-age=${YEAR}; SameSite=Lax`
  document.cookie = `${THEME_PREFERENCE_COOKIE}=${theme}; path=/; max-age=${YEAR}; SameSite=Lax`
  document.cookie = `${CONTRAST_PREFERENCE_COOKIE}=${contrastPreference}; path=/; max-age=${YEAR}; SameSite=Lax`
  document.cookie = `${LOOK_COOKIE}=${look}; path=/; max-age=${YEAR}; SameSite=Lax`
  for (const listener of listeners) listener()
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Private mode: the choice lasts for this page.
  }
  apply()
}

export function setThemePreference(preference: ThemePreference): void {
  write(THEME_KEY, preference)
}

/** Cycles light -> dark -> system -> light, matching Expo's `useTheme().toggleTheme`. */
export function toggleThemePreference(): void {
  const current = getThemePreference()
  if (current === 'light') setThemePreference('dark')
  else if (current === 'dark') setThemePreference('system')
  else setThemePreference('light')
}

export function setContrastPreference(preference: ContrastPreference): void {
  write(CONTRAST_KEY, preference)
}

export function setLookPreference(look: AppStyle): void {
  write(LOOK_KEY, look)
}

/** Temporarily put a gallery look on `<html data-look>` without persisting it. Pass `null` to restore the visitor's app style. */
export function setPreviewLook(lookId: string | null): void {
  previewLook = lookId
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.look = previewLook ?? getLookPreference()
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  if (!listening) {
    listening = true
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply)
    matchMedia('(prefers-contrast: more)').addEventListener('change', apply)
    window.addEventListener('storage', (event) => {
      if (event.key === THEME_KEY || event.key === CONTRAST_KEY || event.key === LOOK_KEY) apply()
    })
  }
  return () => {
    listeners.delete(listener)
  }
}

/** The device's own contrast level, for a control that returns to following it. */
export function getSystemContrast(): Contrast {
  return matchMedia('(prefers-contrast: more)').matches ? 'more' : 'standard'
}

/** The stored theme preference. The server's stamp during hydration, the stored value after. */
export function useThemePreference(): ThemePreference {
  const hints = useHints()
  return useSyncExternalStore(subscribe, getThemePreference, () => hints.themePreference)
}

/** The stored contrast preference. The server's stamp during hydration, the stored value after. */
export function useContrastPreference(): ContrastPreference {
  const hints = useHints()
  return useSyncExternalStore(subscribe, getContrastPreference, () => hints.contrastPreference)
}

/** The stored app look (`refined`, `lumen`, `lumen-lit`). The server's stamp during hydration, the stored value after. */
export function useLookPreference(): AppStyle {
  const hints = useHints()
  return useSyncExternalStore(subscribe, getLookPreference, () => hints.look)
}

/**
 * The scheme the page is drawn with, for the few things CSS cannot do (a
 * canvas, a chart) and for text that names it. `undefined` on a first visit
 * until hydrated: the server had no cookie, and CSS followed the OS.
 */
export function useResolvedScheme(): 'light' | 'dark' | undefined {
  const hints = useHints()
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
    () => hints.scheme,
  )
}

/** The contrast level the page is drawn with. `standard` on a first visit until hydrated. */
export function useResolvedContrast(): Contrast {
  const hints = useHints()
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.contrast === 'more' ? 'more' : 'standard'),
    () => hints.contrast ?? 'standard',
  )
}
