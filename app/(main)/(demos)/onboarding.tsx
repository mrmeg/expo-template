import React from "react";
import { View, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OnboardingFlow, type OnboardingPage } from "@/client/features/onboarding/OnboardingFlow";
import { useOnboardingStore } from "@/client/features/onboarding/onboardingStore";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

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

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const setHasSeenOnboarding = useOnboardingStore((s) => s.setHasSeenOnboarding);

  const handleComplete = () => {
    setHasSeenOnboarding(true);
    router.back();
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <OnboardingFlow
        pages={PAGES}
        onComplete={handleComplete}
        onSkip={handleComplete}
        doneLabel="Get started"
      />
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
  });

const themedStyles = createThemedStyles(createStyles);
