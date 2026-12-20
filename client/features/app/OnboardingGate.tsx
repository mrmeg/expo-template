import React from "react";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { OnboardingFlow } from "@/client/features/onboarding/OnboardingFlow";
import { useOnboardingStore } from "@/client/features/onboarding/onboardingStore";
import { ONBOARDING_STEPS } from "@/client/logic/onboarding/pages";

/**
 * First-launch onboarding rendered inline above the main Stack by
 * `app/_layout.tsx`. Owning this at the shell means the user never flashes
 * into the main tabs before the onboarding decision is known.
 *
 * The demo route at `app/(main)/(demos)/onboarding.tsx` continues to use the
 * same OnboardingFlow primitive for showcase purposes.
 */
export function OnboardingGate() {
  const setHasSeenOnboarding = useOnboardingStore((s) => s.setHasSeenOnboarding);

  const handleComplete = () => setHasSeenOnboarding(true);

  // Headerless and full-bleed: the gate owns both safe-area edges, the pages
  // span the width, and the provider's screen backdrop draws the glow behind
  // the whole screen, the status-bar inset included.
  return (
    <Screen edges={["top", "bottom"]} padded={false} testID="onboarding-gate">
      <OnboardingFlow
        pages={ONBOARDING_STEPS}
        onComplete={handleComplete}
        onSkip={handleComplete}
        doneLabel="Get started"
      />
    </Screen>
  );
}
