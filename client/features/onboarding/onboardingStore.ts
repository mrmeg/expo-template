import { Platform } from "react-native";
import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";

const ONBOARDING_KEY = "has-seen-onboarding";

export type OnboardingStore = {
  hasSeenOnboarding: boolean;
  setHasSeenOnboarding: (seen: boolean) => void;
  loadOnboarding: () => Promise<void>;
};

/**
 * Whether this install has been through the first-launch onboarding, which
 * `RootLayout` shows in the iOS and Android apps. Web never shows it, so nothing
 * here has to agree with the server's HTML.
 */
export const useOnboardingStore = create<OnboardingStore>((set) => ({
  hasSeenOnboarding: false,

  setHasSeenOnboarding: (seen) => {
    set({ hasSeenOnboarding: seen });
    AsyncStorage.setItem(ONBOARDING_KEY, JSON.stringify(seen)).catch(() => {});
  },

  loadOnboarding: () =>
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then((saved) => {
        if (saved !== null) {
          set({ hasSeenOnboarding: JSON.parse(saved) });
        }
      })
      .catch(() => {}),
}));

// Read storage as early as possible on native, where the splash screen waits for
// it. This module also loads in the web server, which has no storage to read.
if (Platform.OS !== "web") {
  useOnboardingStore.getState().loadOnboarding();
}
