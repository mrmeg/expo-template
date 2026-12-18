/**
 * What the server drew this page with (`hints.ts`), for a hook that has to
 * hydrate as drawn before it follows the browser's own state. The root route
 * provides it; outside one (a test, a story) a hook sees a first visit.
 */
import { createContext, useContext } from 'react'

import type { RequestHints } from './hints'

const FIRST_VISIT: RequestHints = {
  scheme: undefined,
  contrast: undefined,
  themePreference: 'system',
  contrastPreference: 'system',
  language: 'en',
  railCollapsed: false,
}

export const HintsContext = createContext<RequestHints>(FIRST_VISIT)

export function useHints(): RequestHints {
  return useContext(HintsContext)
}
