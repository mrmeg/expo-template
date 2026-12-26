import React from "react";
import { useRouter } from "expo-router";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { goBackOr } from "@/client/features/navigation/backBehavior";
import { OnboardingFlow, type OnboardingPage } from "@/client/features/onboarding/OnboardingFlow";
import { useOnboardingStore } from "@/client/features/onboarding/onboardingStore";
import { routeMetadata } from "@/client/lib/pageSeo";

const PAGES: OnboardingPage[] = [
  {
    icon: "layers",
    title: "A component library",
    description:
      "Buttons, forms, lists, dialogs and navigation, built on one set of design tokens, with light and dark themes.",
  },
  {
    icon: "panels-top-left",
    title: "Screens to start from",
    description:
      "Templates for sign-in, settings, pricing, dashboards and lists. Copy one into your app and change its content.",
  },
  {
    icon: "server",
    title: "Auth, billing and media wired in",
    description:
      "Sign-in, Stripe checkout and file uploads work once you add your keys. Without keys, each one stays off.",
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
