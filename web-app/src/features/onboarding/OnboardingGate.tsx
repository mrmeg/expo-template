/**
 * First-visit onboarding gate rendered inline at the root (`__root.tsx`),
 * matching Expo's `client/features/app/OnboardingGate.tsx` and
 * `client/features/onboarding/onboardingStore.ts`.
 *
 * On SSR and during client hydration, `useOnboardingGateSeen` returns the
 * server's cookie hint (`hints.hasSeenOnboarding`) so the hydrated tree matches
 * the server HTML with no flash and no hydration warning. After mount,
 * `loadOnboarding()` reconciles against `localStorage` (`has-seen-onboarding`)
 * and keeps the `has-seen-onboarding=1` cookie in sync.
 */
import { useEffect } from 'react'

import { useOnboardingStore } from '@/client/features/onboarding/onboardingStore'

import { OnboardingFlow } from './OnboardingFlow'

function syncDocumentOnboardingStamp(seen: boolean): void {
  if (typeof document === 'undefined') return
  if (seen) document.documentElement.dataset.onboardingSeen = '1'
  else delete document.documentElement.dataset.onboardingSeen
}

/** Marks onboarding complete in localStorage and the SSR cookie. */
export function markOnboardingSeen(): void {
  useOnboardingStore.getState().setHasSeenOnboarding(true)
  syncDocumentOnboardingStamp(true)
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
  const hasLoadedOnboarding = useOnboardingStore(state => state.hasLoadedOnboarding)

  useEffect(() => {
    void useOnboardingStore.getState().loadOnboarding().then(() => {
      syncDocumentOnboardingStamp(useOnboardingStore.getState().hasSeenOnboarding)
    })
  }, [])

  return hasLoadedOnboarding ? hasSeenOnboarding : serverHint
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
