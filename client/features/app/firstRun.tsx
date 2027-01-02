import type { OnboardingPage } from "@/client/features/onboarding/OnboardingFlow";

/**
 * First-launch pages, on iOS and Android only. Empty means there is no first
 * run: the app opens on its first tab. Add a page once it can show something
 * real, such as a row the app lists or a photo of the place:
 *
 *   { visual: <LanesToday />, title: "Free lanes, hour by hour", description: "Pick a session to book a lane." }
 *
 * What the sign-in screen shows is in `client/features/auth/signInFace.tsx`.
 */
export const FIRST_RUN_PAGES: OnboardingPage[] = [];
