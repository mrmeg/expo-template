/**
 * `/onboarding`: the Expo app's onboarding demo route
 * (`app/(main)/(demos)/onboarding.tsx`). Shares `OnboardingFlow` with the
 * first-visit gate (`OnboardingGate.tsx`); finishing or skipping marks
 * onboarding seen and returns to the previous page, or to Explore when opened
 * directly.
 */
import { useCanGoBack, useRouter } from '@tanstack/react-router'

import { OnboardingFlow } from './OnboardingFlow'
import { markOnboardingSeen } from './OnboardingGate'

export function OnboardingPage() {
  const router = useRouter()
  const canGoBack = useCanGoBack()

  const handleComplete = () => {
    markOnboardingSeen()
    if (canGoBack) router.history.back()
    else void router.navigate({ to: '/' })
  }

  return (
    <OnboardingFlow
      onComplete={handleComplete}
      onSkip={handleComplete}
      testId="onboarding-page"
    />
  )
}
