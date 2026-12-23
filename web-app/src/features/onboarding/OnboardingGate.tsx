/**
 * First-visit onboarding gate rendered inline at the root (`__root.tsx`), over
 * the shared `client/features/onboarding/onboardingStore.ts`. The Expo app shows
 * its gate on phones only, so the store knows nothing of the server: the cookie
 * and whether storage has been read are kept here.
 *
 * On SSR and during client hydration, `useOnboardingGateSeen` returns the
 * server's cookie hint (`hints.hasSeenOnboarding`) so the hydrated tree matches
 * the server HTML with no flash and no hydration warning. After mount,
 * `loadOnboarding()` reconciles against `localStorage` (`has-seen-onboarding`)
 * and keeps the `has-seen-onboarding=1` cookie in sync.
 */
import { useEffect, useState } from 'react'

import { ONBOARDING_SEEN_COOKIE } from '@mrmeg/web-ui/ssr'
import { useOnboardingStore } from '@/client/features/onboarding/onboardingStore'

import { OnboardingFlow } from './OnboardingFlow'

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 year

/** Tells the next server render, and this document, what storage says. */
function syncOnboardingHints(seen: boolean): void {
  if (typeof document === 'undefined') return
  document.cookie = `${ONBOARDING_SEEN_COOKIE}=${seen ? '1' : ''}; path=/; max-age=${seen ? COOKIE_MAX_AGE : 0}; SameSite=Lax`
  if (seen) document.documentElement.dataset.onboardingSeen = '1'
  else delete document.documentElement.dataset.onboardingSeen
}

/** Marks onboarding complete in localStorage and the SSR cookie. */
export function markOnboardingSeen(): void {
  useOnboardingStore.getState().setHasSeenOnboarding(true)
  syncOnboardingHints(true)
}

/**
 * Whether the visitor has completed onboarding.
 *
 * Returns `serverHint` until `loadOnboarding()` finishes reading `localStorage`
 * after mount, so SSR and client hydration always agree and never leak state
 * between server requests.
 */
export function useOnboardingGateSeen(serverHint: boolean): boolean {
  const hasSeenOnboarding = useOnboardingStore(state => state.hasSeenOnboarding)
  const [hasLoaded, setHasLoaded] = useState(false)

  useEffect(() => {
    void useOnboardingStore.getState().loadOnboarding().then(() => {
      syncOnboardingHints(useOnboardingStore.getState().hasSeenOnboarding)
      setHasLoaded(true)
    })
  }, [])

  return hasSeenOnboarding || (!hasLoaded && serverHint)
}

export function OnboardingGate() {
  return (
    <main id="content" tabIndex={-1}>
      <OnboardingFlow
        fullViewport
        onComplete={markOnboardingSeen}
        onSkip={markOnboardingSeen}
        testId="onboarding-gate"
      />
    </main>
  )
}
