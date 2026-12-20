/**
 * SSR-aware viewport width and breakpoint flags, mirroring `@mrmeg/expo-ui`'s
 * `useDimensions`.
 *
 * The server resolves the width from the `mrmeg-vw` cookie or User-Agent
 * (`shared/ssrViewport.ts`) and stamps it on `<html data-viewport-width>`.
 * `useSyncExternalStore` hydrates with that exact server value so hydration
 * never mismatches, then updates to `window.innerWidth` and persists `mrmeg-vw`
 * (rounded to the nearest 10px, debounced 250ms) so the next request renders at
 * the visitor's real width.
 */
import { useEffect, useSyncExternalStore } from 'react'

import { SSR_VIEWPORT, SSR_VIEWPORT_COOKIE_NAME } from '@/shared/ssrViewport'

import { useHints } from './hintsContext'

/** Expo's `SCREEN_SIZES` (`packages/ui/src/hooks/useDimensions.ts`). */
export const SCREEN_SIZES = {
  SMALL: 768,
  MEDIUM: 1000,
  LARGE: 1200,
} as const

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365
const COOKIE_DEBOUNCE_MS = 250

export function roundViewportWidth(width: number): number {
  return Math.round(width / 10) * 10
}

export function viewportCookieString(width: number): string {
  return `${SSR_VIEWPORT_COOKIE_NAME}=${roundViewportWidth(width)}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`
}

let listeners = new Set<() => void>()
let listening = false
let writtenWidth: number | null = null
let pendingWidth: number | null = null
let timer: ReturnType<typeof setTimeout> | null = null

function flushCookie(): void {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
  if (pendingWidth !== null && typeof document !== 'undefined') {
    const width = pendingWidth
    pendingWidth = null
    writtenWidth = roundViewportWidth(width)
    document.cookie = viewportCookieString(width)
  }
}

function scheduleCookie(width: number): void {
  if (typeof document === 'undefined') return
  const rounded = roundViewportWidth(width)
  if (rounded === writtenWidth) {
    pendingWidth = null
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    return
  }
  pendingWidth = width
  if (timer !== null) clearTimeout(timer)
  timer = setTimeout(flushCookie, COOKIE_DEBOUNCE_MS)
}

function handleResize(): void {
  scheduleCookie(window.innerWidth)
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!listening && typeof window !== 'undefined') {
    listening = true
    window.addEventListener('resize', handleResize)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && listening && typeof window !== 'undefined') {
      listening = false
      window.removeEventListener('resize', handleResize)
      flushCookie()
    }
  }
}

function clientWidth(): number {
  return typeof window === 'undefined' ? SSR_VIEWPORT.DESKTOP : window.innerWidth
}

export interface ViewportInfo {
  width: number
  isSmallScreen: boolean
  isMediumScreen: boolean
  isLargeScreen: boolean
}

export function useViewport(): ViewportInfo {
  const hints = useHints()
  const width = useSyncExternalStore(subscribe, clientWidth, () => hints.viewportWidth)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const current = window.innerWidth
    if (roundViewportWidth(current) !== writtenWidth) {
      writtenWidth = roundViewportWidth(current)
      document.cookie = viewportCookieString(current)
    }
  }, [])

  return {
    width,
    isSmallScreen: width <= SCREEN_SIZES.SMALL,
    isMediumScreen: width > SCREEN_SIZES.SMALL && width <= SCREEN_SIZES.MEDIUM,
    isLargeScreen: width > SCREEN_SIZES.MEDIUM,
  }
}
