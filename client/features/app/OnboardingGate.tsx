import React from "react";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import {
  OnboardingFlow,
  type OnboardingPage,
} from "@/client/features/onboarding/OnboardingFlow";
import { useOnboardingStore } from "@/client/features/onboarding/onboardingStore";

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
  // span the width, and the flow draws its own glow (`backdrop={null}`, so
  // the provider's screen backdrop does not stack a second one under it).
  return (
    <Screen edges={["top", "bottom"]} padded={false} backdrop={null} testID="onboarding-gate">
      <OnboardingFlow
        pages={PAGES}
        onComplete={handleComplete}
        onSkip={handleComplete}
        doneLabel="Get started"
      />
    </Screen>
  );
}
