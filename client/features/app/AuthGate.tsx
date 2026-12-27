import React, { Suspense, useState } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { looksSignedOut } from "@/client/features/auth/stores/sessionHint";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { SIGN_IN_VISUAL } from "./firstRun";
import { isAuthEnabled } from "./isAuthEnabled";

/**
 * Protected-surface gate.
 *
 * Wrap a screen or subtree in <AuthGate> to require an authenticated session.
 * When auth is not configured in the environment (see isAuthEnabled), the gate
 * is a no-op so the template stays explorable in development. When auth *is*
 * configured, unauthenticated users see the shared AuthScreen; loading states
 * show a spinner so there's no flash between tabs.
 *
 * On web a visitor who was not signed in last time gets the sign-in screen in
 * the server's HTML, before the session is read: its words are there at once on
 * a slow phone, where the spinner used to stand for seconds. Once shown, the
 * screen stays through "loading", so a session read never takes away what
 * someone is typing.
 *
 * This is intentionally thinner than client/features/auth/AuthWrapper because
 * startup-level auth initialization is owned by useAppStartup. AuthGate only
 * reads the already-resolved auth state.
 *
 * The AuthScreen is a lazy `import()` of the auth components barrel, not a
 * static import: this gate is reachable from the profile tab, so a static
 * import puts the screen and its five forms (~47 kB raw) on the first-render
 * download path of every route — including for signed-in users who never see
 * them. The specifier must stay `@/client/features/auth/components` (the barrel
 * documents why) so this gate, the auth-demo route and the showcase gallery
 * share one async chunk instead of getting hoisted into eager `__common`. The
 * cost is a spinner on the first signed-out render, which is the same
 * loading UI this gate already shows while auth state resolves.
 */
const AuthScreen = React.lazy(async () => ({
  default: (await import("@/client/features/auth/components")).AuthScreen,
}));

interface AuthGateProps {
  children: React.ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const state = useAuthStore((s) => s.state);
  const [showsSignIn, setShowsSignIn] = useState(() => state !== "authenticated" && looksSignedOut());
  if (state !== "loading" && showsSignIn !== (state === "unauthenticated")) {
    setShowsSignIn(state === "unauthenticated");
  }

  if (!isAuthEnabled()) {
    return <>{children}</>;
  }

  const loading = (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color={theme.colors.primary} />
    </View>
  );

  if (state === "loading" && !showsSignIn) {
    return loading;
  }

  if (state !== "authenticated") {
    return (
      <Suspense fallback={loading}>
        <AuthScreen visual={SIGN_IN_VISUAL} />
      </Suspense>
    );
  }

  return <>{children}</>;
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: theme.colors.background,
    },
  });

const themedStyles = createThemedStyles(createStyles);
