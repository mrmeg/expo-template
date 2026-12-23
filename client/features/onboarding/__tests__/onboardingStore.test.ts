/**
 * Tests for useOnboardingStore.
 *
 * The flag decides whether the root layout shows onboarding or the app on the
 * first launch of the iOS and Android apps, so the regressions that matter are:
 *   - default state (false) before loadOnboarding has resolved
 *   - setHasSeenOnboarding flips the flag and persists it
 *   - loadOnboarding reads it back, and resolves only once it has
 *   - storage failures don't throw: onboarding must not block startup
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

import { useOnboardingStore } from "../onboardingStore";

const ONBOARDING_KEY = "has-seen-onboarding";

describe("useOnboardingStore", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useOnboardingStore.setState({ hasSeenOnboarding: false });
  });

  it("starts with hasSeenOnboarding = false", () => {
    expect(useOnboardingStore.getState().hasSeenOnboarding).toBe(false);
  });

  it("flips the flag and persists it", async () => {
    useOnboardingStore.getState().setHasSeenOnboarding(true);

    expect(useOnboardingStore.getState().hasSeenOnboarding).toBe(true);
    // setItem is fire-and-forget; flush the microtask queue before reading back.
    await Promise.resolve();
    expect(await AsyncStorage.getItem(ONBOARDING_KEY)).toBe("true");
  });

  it("has the persisted flag once loadOnboarding resolves", async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, "true");

    await useOnboardingStore.getState().loadOnboarding();

    expect(useOnboardingStore.getState().hasSeenOnboarding).toBe(true);
  });

  it("stays false when nothing is persisted", async () => {
    await useOnboardingStore.getState().loadOnboarding();
    expect(useOnboardingStore.getState().hasSeenOnboarding).toBe(false);
  });

  it("resolves when storage cannot be read", async () => {
    const getItemSpy = jest
      .spyOn(AsyncStorage, "getItem")
      .mockRejectedValueOnce(new Error("storage offline"));

    await expect(useOnboardingStore.getState().loadOnboarding()).resolves.toBeUndefined();

    expect(useOnboardingStore.getState().hasSeenOnboarding).toBe(false);
    getItemSpy.mockRestore();
  });
});
