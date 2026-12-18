/**
 * The visitor's theme and contrast preference.
 *
 * The preference (`system`, `light`, `dark`; `system`, `standard`, `more`)
 * lives in localStorage under the keys the Expo app uses. What the page is
 * drawn with is the resolved value on `<html data-theme data-contrast>`: every
 * color is a `--c-*` variable those attributes switch (`src/kit/tokens.ts`),
 * so a change repaints through CSS and no component reads the scheme. Never
 * branch markup on it: the server may not know it (a first visit), and the tree
 * must hydrate as drawn.
 *
 * Three writers keep it right:
 *  - the server stamps the scheme the request's `color-scheme` cookie names;
 *  - `THEME_BOOT_SCRIPT` runs in the head before first paint, resolves the
 *    stored preference against the OS and corrects the stamp and the cookies;
 *  - `setThemePreference` / `setContrastPreference` and the OS listeners below
 *    do the same while the page is open.
 */
import { useSyncExternalStore } from 'react'

import { colorSchemeCookieString } from '@/shared/ssrColorScheme'

import { CONTRAST_COOKIE } from './hints'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ContrastPreference = 'system' | 'standard' | 'more'

/** The kit's keys (`THEME_STORAGE_KEY`, `CONTRAST_STORAGE_KEY` in `packages/ui/src/state/themeStore.ts`). */
const THEME_KEY = 'user-theme-preference'
const CONTRAST_KEY = 'user-contrast-preference'
const YEAR = 60 * 60 * 24 * 365

/** Runs before first paint. Plain ES5: it is not compiled. */
export const THEME_BOOT_SCRIPT
  = '(function(){try{var r=document.documentElement,m=window.matchMedia;'
  + `var t=localStorage.getItem("${THEME_KEY}");`
  + 'var s=(t==="dark"||(t!=="light"&&m("(prefers-color-scheme:dark)").matches))?"dark":"light";'
  + 'r.dataset.theme=s;document.cookie="color-scheme="+s+"; path=/; max-age=31536000; SameSite=Lax";'
  + `var c=localStorage.getItem("${CONTRAST_KEY}");`
  + 'var k=(c==="more"||(c!=="standard"&&m("(prefers-contrast:more)").matches))?"more":"standard";'
  + `r.dataset.contrast=k;document.cookie="${CONTRAST_COOKIE}="+k+"; path=/; max-age=31536000; SameSite=Lax";`
  + '}catch(e){}})()'

type Listener = () => void
const listeners = new Set<Listener>()
let listening = false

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

/** Resolves both preferences against the OS and stamps `<html>` and the cookies. */
function apply(): void {
  const theme = getThemePreference()
  const scheme = theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme
  const contrastPreference = getContrastPreference()
  const contrast = contrastPreference === 'system'
    ? (matchMedia('(prefers-contrast: more)').matches ? 'more' : 'standard')
    : contrastPreference
  const root = document.documentElement
  root.dataset.theme = scheme
  root.dataset.contrast = contrast
  document.cookie = colorSchemeCookieString(scheme)
  document.cookie = `${CONTRAST_COOKIE}=${contrast}; path=/; max-age=${YEAR}; SameSite=Lax`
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

export function setContrastPreference(preference: ContrastPreference): void {
  write(CONTRAST_KEY, preference)
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  if (!listening) {
    listening = true
    // The OS setting changed, or another tab changed the preference.
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply)
    matchMedia('(prefers-contrast: more)').addEventListener('change', apply)
    window.addEventListener('storage', (event) => {
      if (event.key === THEME_KEY || event.key === CONTRAST_KEY) apply()
    })
  }
  return () => {
    listeners.delete(listener)
  }
}

/** The stored theme preference. `system` on the server and during hydration, the stored value after. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getThemePreference, () => 'system')
}

/** The stored contrast preference. `system` on the server and during hydration, the stored value after. */
export function useContrastPreference(): ContrastPreference {
  return useSyncExternalStore(subscribe, getContrastPreference, () => 'system')
}

/** The scheme the page is drawn with, for the few things CSS cannot do (a canvas, a chart). `undefined` until hydrated. */
export function useResolvedScheme(): 'light' | 'dark' | undefined {
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
    () => undefined,
  )
}
