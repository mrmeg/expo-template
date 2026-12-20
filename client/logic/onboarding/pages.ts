/**
 * Framework-free onboarding pages shared by Expo's onboarding gate, Expo's
 * `/onboarding` demo, NitroUI, and Web's onboarding gate and `/onboarding` page.
 */

export type OnboardingStepId = "components" | "screens" | "wiring";

export type OnboardingStepIcon = "layers" | "panels-top-left" | "server";

export interface OnboardingStep {
  /** Stable identifier (also the key under `web.onboarding.pages`). */
  id: OnboardingStepId;
  /** Icon name (in the shared icon tables). */
  icon: OnboardingStepIcon;
  /** Default English title. */
  title: string;
  /** Default English description. */
  description: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: "components",
    icon: "layers",
    title: "A component library",
    description:
      "Buttons, forms, lists, dialogs and navigation, built on one set of design tokens, with light and dark themes.",
  },
  {
    id: "screens",
    icon: "panels-top-left",
    title: "Screens to start from",
    description:
      "Templates for sign-in, settings, pricing, dashboards and lists. Copy one into your app and change its content.",
  },
  {
    id: "wiring",
    icon: "server",
    title: "Auth, billing and media wired in",
    description:
      "Sign-in, Stripe checkout and file uploads work once you add your keys. Without keys, each one stays off.",
  },
];
