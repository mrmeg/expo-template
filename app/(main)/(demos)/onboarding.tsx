import React from "react";
import { useRouter } from "expo-router";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { goBackOr } from "@/client/features/navigation/backBehavior";
import { OnboardingFlow } from "@/client/features/onboarding/OnboardingFlow";
import { useOnboardingStore } from "@/client/features/onboarding/onboardingStore";
import { routeMetadata } from "@/client/lib/pageSeo";
import { ONBOARDING_STEPS } from "@/client/logic/onboarding/pages";

export const generateMetadata = routeMetadata;

export default function OnboardingScreen() {
  const router = useRouter();
  const setHasSeenOnboarding = useOnboardingStore((s) => s.setHasSeenOnboarding);

  const handleComplete = () => {
    setHasSeenOnboarding(true);
    goBackOr(router, "/(main)/(tabs)");
  };

  // Headerless and full-bleed. The glow is the screen's own backdrop, so it
  // also covers the status-bar inset above the flow.
  return (
    <Screen edges={["top", "bottom"]} padded={false}>
      <OnboardingFlow
        pages={ONBOARDING_STEPS}
        onComplete={handleComplete}
        onSkip={handleComplete}
        doneLabel="Get started"
      />
    </Screen>
  );
}
