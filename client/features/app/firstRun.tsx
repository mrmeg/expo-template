import type { ReactNode } from "react";
import type { OnboardingPage } from "@/client/features/onboarding/OnboardingFlow";

/**
 * What a person sees before they are in: the first launch and the sign-in
 * screen. Both show a real piece of the product or nothing, so both start empty.
 */

/**
 * First-launch pages, on iOS and Android only. Empty means there is no first
 * run: the app opens on its first tab. Add a page once it can show something
 * real, such as a row the app lists or a photo of the place:
 *
 *   { visual: <LanesToday />, title: "Free lanes, hour by hour", description: "Pick a session to book a lane." }
 */
export const FIRST_RUN_PAGES: OnboardingPage[] = [];

/**
 * Shown beside the sign-in and sign-up forms, or under them on a phone, on
 * every platform. Give it a heading that says what it is ("Free lanes today"):
 * rows with no heading look pasted in.
 */
export const SIGN_IN_VISUAL: ReactNode = null;
