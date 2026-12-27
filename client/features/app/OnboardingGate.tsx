import React from "react";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { OnboardingFlow } from "@/client/features/onboarding/OnboardingFlow";
import { useOnboardingStore } from "@/client/features/onboarding/onboardingStore";
import { FIRST_RUN_PAGES } from "./firstRun";

/**
 * First-launch onboarding rendered inline above the main Stack by
 * `app/_layout.tsx`. Owning this at the shell means the user never flashes
 * into the main tabs before the onboarding decision is known.
 *
 * Its pages are `FIRST_RUN_PAGES` (`firstRun.tsx`); with none, `RootLayout`
 * skips it. `app/(main)/(demos)/onboarding.tsx` shows the flow with sample pages.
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
        pages={FIRST_RUN_PAGES}
        onComplete={handleComplete}
        onSkip={handleComplete}
        doneLabel="Get started"
      />
    </Screen>
  );
}
