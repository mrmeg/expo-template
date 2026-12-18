/**
 * The onboarding demo's pages: the Expo demo's three
 * (`app/(main)/(demos)/onboarding.tsx`), in its order, with its icons. Their
 * words are under `web.onboarding.pages.<id>` (`strings.ts`).
 *
 * The Expo app keeps this list in its route file, which imports `expo-router`,
 * so the web app cannot import it. Moving the list (ids, icons and the copy as
 * translation keys) to `client/logic/onboarding/` would let both apps read one.
 */
import type { IconName } from '~/kit'

export interface OnboardingStep {
  /** A key under `web.onboarding.pages`. */
  id: 'components' | 'screens' | 'wiring'
  icon: IconName
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  { id: 'components', icon: 'layers' },
  { id: 'screens', icon: 'panels-top-left' },
  { id: 'wiring', icon: 'server' },
]
