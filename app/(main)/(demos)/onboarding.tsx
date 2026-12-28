import React from "react";
import { useRouter } from "expo-router";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { goBackOr } from "@/client/features/navigation/backBehavior";
import { OnboardingFlow, type OnboardingPage } from "@/client/features/onboarding/OnboardingFlow";
import { useOnboardingStore } from "@/client/features/onboarding/onboardingStore";
import { routeMetadata } from "@/client/lib/pageSeo";
import { LanesToday, PoolPrices } from "@/client/showcase/samplePool";

const PAGES: OnboardingPage[] = [
  {
    visual: <LanesToday sessions={3} />,
    title: "Free lanes, hour by hour",
    description: "Pick a session to book a lane. Solid lanes are free, faint ones are taken.",
  },
  {
    visual: <PoolPrices />,
    title: "Pay at the desk",
    description: "Booking is free. If you can't come, let the lane go up to an hour before.",
  },
];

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
        pages={PAGES}
        onComplete={handleComplete}
        onSkip={handleComplete}
        doneLabel="Get started"
      />
    </Screen>
  );
}
