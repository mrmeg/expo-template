/**
 * What the server drew this page with (`hints.ts`), for a hook that has to
 * hydrate as drawn before it follows the browser's own state. The root route
 * provides it; outside one (a test, a story) a hook sees a first visit.
 */
import { createContext, useContext } from 'react'

import { SSR_VIEWPORT } from '@/shared/ssrViewport'

import { DEFAULT_APP_STYLE, type RequestHints } from './hints'

const FIRST_VISIT: RequestHints = {
  scheme: undefined,
  contrast: undefined,
  themePreference: 'system',
  contrastPreference: 'system',
  look: DEFAULT_APP_STYLE,
  language: 'en',
  railCollapsed: false,
  hasSeenOnboarding: false,
  viewportWidth: SSR_VIEWPORT.DESKTOP,
}

export const HintsContext = createContext<RequestHints>(FIRST_VISIT)

export function useHints(): RequestHints {
  return useContext(HintsContext)
}
