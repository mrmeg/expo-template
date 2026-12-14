/** The profile avatar's icon reads against its circle in every look and scheme (3:1, WCAG's floor for icons). */
import React from "react";
import { StyleSheet, type ViewStyle } from "react-native";
import { cleanup, render, screen, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { applyLook, lumenLook, refinedLook, useThemeStore } from "@mrmeg/expo-ui/state";

import ProfileRoute from "@/app/(main)/(tabs)/profile";
import { DEMO_LOOKS } from "@/client/showcase/looks";

// `gcTime` leaves a five-minute timer behind, which keeps Jest from exiting.
const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });

const LOOKS = [...DEMO_LOOKS.map((demo) => demo.look), lumenLook];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(LOOKS.map((look) => [look.id, look] as const))("profile avatar, %s", (_id, look) => {
  afterEach(async () => {
    await cleanup();
    applyLook(refinedLook);
  });

  it.each(["light", "dark"] as const)("keeps 3:1 in %s", async (scheme) => {
    applyLook(look);
    useThemeStore.setState({ userTheme: scheme, userContrast: "standard", hasLoadedTheme: true });
    await render(
      <QueryClientProvider client={queryClient}>
        <ProfileRoute />
      </QueryClientProvider>,
    );

    const icon = within(screen.getByTestId("profile-avatar")).getByTestId("icon-user", { includeHiddenElements: true });
    const circle = StyleSheet.flatten(icon.parent?.props.style as ViewStyle);
    expect(contrast(String(icon.props.color), String(circle?.backgroundColor))).toBeGreaterThanOrEqual(3);
  });
});
