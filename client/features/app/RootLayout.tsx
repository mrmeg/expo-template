import "@/client/lib/gesture-handler";

// Initialize Reactotron in development mode
if (__DEV__) {
  require("@/client/lib/devtools/ReactotronConfig");
}

import { useEffect, useState, type ErrorInfo } from "react";
import { StyleSheet } from "react-native";
import { Stack, ThemeProvider, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { colors } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { useResources } from "@mrmeg/expo-ui/hooks";
import { newsreaderFontMap } from "@/client/lib/fonts/newsreaderFonts";
import { InitialSchemeProvider, syncThemeFromEnvironment, SsrViewportContext } from "@mrmeg/expo-ui/state";
import { startColorSchemeCookieSync, useSsrColorScheme } from "@/client/features/app/colorSchemeCookie";
import { UIProvider } from "@mrmeg/expo-ui/components/UIProvider";
import { registerIcons } from "@mrmeg/expo-ui/components/Icon";
import { appIcons } from "@/client/icons.generated";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@/client/lib/queryClient";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { KeyboardDismissBoundary, KeyboardProvider } from "@/client/features/keyboard/platform";
import { ErrorBoundary } from "@mrmeg/expo-ui/components/ErrorBoundary";
import { ErrorScreen } from "@/client/components/ErrorScreen";
import { ScreenGlow } from "@/client/components/ScreenGlow";
import { ensureI18nInitialized, initI18n } from "@/client/features/i18n";
import Config from "@/client/config";
import { recordPathname } from "@/client/lib/clientNavigation";
import { validateClientEnv } from "@/client/lib/validateEnv";
import { captureException, setupSentry } from "@/client/lib/sentry";
import { useAppStartup, OnboardingGate } from "@/client/features/app";
import { useSafariThemeColorSync } from "@/client/features/app/safariThemeColor";
import { useAppStyle } from "@/client/features/app/appStyleStore";
import { SsrStyleFlush } from "@/client/features/app/SsrStyleFlush";
import {
  resolveSsrInitialMetrics,
  resolveSsrViewportWidthForRender,
} from "@/client/features/app/ssrViewportMetrics";
import { StartupGate } from "@/client/features/app/StartupGate";
import { statusBarOptions } from "@/client/features/app/statusBarOptions";
import { UpdateRequiredGate } from "@/client/features/app/UpdateRequiredGate";
import { registerApiTokenGetter } from "@/client/features/auth/provider/apiTokenGetter";
import { useHasSeenOnboarding } from "@/client/features/onboarding/onboardingStore";

// Surface partial-feature env config (e.g. only one Cognito var set) at
// startup. Always warns, never throws — the template stays runnable when
// optional features are disabled.
validateClientEnv();

// Initialize Sentry — no-op if EXPO_PUBLIC_SENTRY_DSN is not set
setupSentry();

// Give the API client its bearer-token source before any screen can issue a
// request (no token when auth is disabled). client/lib/api never imports auth.
registerApiTokenGetter();

// Make the app's icons (client/icons.json → `bun run icons`) drawable by name
// before any route renders, on the server as well as the client.
registerIcons(appIcons);

function reportBoundaryError(error: Error, errorInfo: ErrorInfo) {
  captureException(error, {
    contexts: {
      react: {
        componentStack: errorInfo.componentStack ?? undefined,
      },
    },
  });
}

// Stable element reference so `ScreenBackdropContext` never triggers extra
// subtree re-renders when `RootLayoutContent` updates.
const SCREEN_BACKDROP = <ScreenGlow />;

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

/**
 * The scheme the first render paints, from the `color-scheme` cookie the
 * server and the browser both read (see shared/ssrColorScheme.ts). Wrapped
 * around the whole layout — not just `UIProvider` — because the layout itself
 * reads the theme below for the navigation `ThemeProvider`; a hint that only
 * covered the app subtree would leave the navigator light.
 */
export default function RootLayout() {
  const initialScheme = useSsrColorScheme();
  return (
    <InitialSchemeProvider scheme={initialScheme}>
      <RootLayoutContent />
    </InitialSchemeProvider>
  );
}

function RootLayoutContent() {
  // Initialize English synchronously, during render, so i18next is ready for
  // the very first render of any screen (effects run too late, and web's HTML
  // shell is rendered in Node at export time where effects never run at all).
  // Without this a screen's `t()` emits raw keys on that first pass.
  // Idempotent; the locale upgrade still happens in the initI18n() effect
  // below.
  ensureI18nInitialized();

  const [queryClient] = useState(createQueryClient);
  const { scheme } = useTheme();
  // The kit's serif preset: Newsreader instead of single-face Georgia. Native
  // registers the five files from client/lib/fonts; web gets the stylesheet
  // (pre-linked in app/+html.tsx so useResources finds it already there).
  const { loaded: fontsLoaded } = useResources({ serif: "newsreader", serifFonts: newsreaderFontMap });
  // Web-only inside (no-op elsewhere): keeps <meta name="theme-color"> — the
  // Safari/Chrome chrome tint — tracking the active theme after hydration.
  useSafariThemeColorSync();
  // Settings → Style: Refined, or Lumen (glass chrome over an ambient glow).
  useAppStyle();
  const [i18nReady, setI18nReady] = useState(false);
  // Store state on every platform: web reads localStorage in an effect (see
  // useAppStartup), so returning visitors see the gate for the first frames
  // and then the app shell. See client/features/onboarding/onboardingStore.ts.
  const hasSeenOnboarding = useHasSeenOnboarding();
  const { ready } = useAppStartup({ fontsLoaded, i18nReady });

  // Seed web SSR with a real viewport instead of letting SafeAreaProvider fall
  // back to react-native-web's server-side Dimensions ({width: 0, height: 0}).
  // At width 0 the SSR HTML ships negative header max-widths and collapsed
  // centered containers, then jumps at hydration (React #418). Both values are
  // derived from the cookie/UA — the one signal the server and the browser both
  // have — so the first renders agree. Lazy state, so the resolve happens once
  // per mount during render and is never recomputed into a mismatch; a
  // module-scope constant would leak one request's width into another's layout.
  // See client/features/app/ssrViewportMetrics.ts.
  const [ssrInitialMetrics] = useState(resolveSsrInitialMetrics);
  const [ssrViewportWidth] = useState(resolveSsrViewportWidthForRender);

  // Initialize i18n
  useEffect(() => {
    initI18n().then(() => setI18nReady(true));
  }, []);

  // Read persisted theme + start the OS color-scheme listener after the
  // first commit. Deferring keeps the first render identical to the HTML
  // shell built at export time — see packages/ui/src/state/themeStore.ts.
  useEffect(() => {
    return syncThemeFromEnvironment();
  }, []);

  // Keep the `color-scheme` cookie on the resolved scheme so the NEXT server
  // render paints the visitor's theme (client/features/app/colorSchemeCookie.ts).
  useEffect(() => startColorSchemeCookieSync(), []);

  // Hide splash screen once the full startup gate has resolved — fonts, i18n,
  // onboarding persistence, and (when configured) auth bootstrap.
  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  // StartupGate holds the app on native until startup completes, so the splash
  // stays visible and we don't flash an unstyled tree, but mounts the auth
  // provider immediately: Clerk loads inside it and startup waits on that. On
  // web it renders through so the first paint has content (fonts/i18n come in
  // via useEffect after mount).
  return (
    <StartupGate ready={ready}>
      <QueryClientProvider client={queryClient}>
        {/* FIRST child: it records the entry pathname during render, and every
            screen that reads that record renders below it. */}
        <RouteIdentityObserver />
        <SafeAreaProvider initialMetrics={ssrInitialMetrics}>
          {/* Same width the frame above was built from, so useDimensions'
              responsive branches agree with the safe-area layout instead of
              falling back to the package's 1280 default. */}
          <SsrViewportContext.Provider value={ssrViewportWidth}>
          <ThemeProvider value={{
            dark: colors[scheme ?? "light"].dark,
            colors: colors[scheme ?? "light"].navigation,
            fonts: colors[scheme ?? "light"].fonts,
          }}>
            <KeyboardProvider>
              {/* No root keyboard avoidance: an animated KeyboardAvoidingView
                  around the whole app resized every screen, header and tab bar
                  on each keyboard frame. Screens with text input own it —
                  KeyboardAwareScrollView, or DismissKeyboard's own avoiding
                  view — and dialogs and sheets already handle theirs. */}
              {/* Haptics on: light impact on presses, selection ticks on
                  toggles, success on saves — the kit's default is "selection",
                  and the template demos primary actions, so it opts into all.
                  Reduce-motion and web are respected by the kit. */}
              {/* Web document scrolling: the browser scrolls the page, so
                  mobile browsers collapse their toolbars on scroll down
                  (docs/server-guide.md, "Web Document Scrolling"). Native
                  ignores it. */}
              <UIProvider keyboardAvoiding={false} haptics="all" webDocumentScroll screenBackdrop={SCREEN_BACKDROP}>
                <KeyboardDismissBoundary style={styles.keyboardDismissScope}>
                  <ErrorBoundary
                    catchErrors={Config.catchErrors}
                    FallbackComponent={ErrorScreen}
                    onError={reportBoundaryError}
                  >
                    {hasSeenOnboarding ? (
                      <Stack
                        screenOptions={{
                          headerShown: false,
                          // Theme-aware backdrop so the white default doesn't
                          // flash through on screen transitions.
                          contentStyle: { backgroundColor: colors[scheme ?? "light"].colors.background },
                          ...statusBarOptions(scheme ?? "light"),
                        }}
                      >
                        <Stack.Screen name="(main)" />
                        <Stack.Screen name="+not-found" />
                      </Stack>
                    ) : (
                      <OnboardingGate />
                    )}
                  </ErrorBoundary>
                  {/* Covers everything above once the server refuses this
                      app version (`update_required`); renders nothing before. */}
                  <UpdateRequiredGate />
                </KeyboardDismissBoundary>
              </UIProvider>
            </KeyboardProvider>
          </ThemeProvider>
          </SsrViewportContext.Provider>
        </SafeAreaProvider>
        {/* Must stay the LAST child so it renders after the app subtree and
            captures every RNW rule registered during this render pass. */}
        <SsrStyleFlush />
      </QueryClientProvider>
    </StartupGate>
  );
}

/**
 * Feeds the current pathname to `client/lib/clientNavigation.ts`, which lets a
 * screen tell "the visitor arrived here" (must render exactly what the exported
 * HTML shell did) from "the visitor navigated here" (free to defer expensive
 * work).
 *
 * Its own component, rendering nothing, for one reason: `usePathname()`
 * subscribes to expo-router's route store, so calling it in `RootLayoutContent`
 * would re-render every provider in this file — `ThemeProvider`'s inline `value`
 * object included — on every navigation. Isolated in a childless leaf, a
 * navigation re-renders this and nothing else.
 *
 * The render-body `recordPathname()` call is load-bearing, not a shortcut: it is
 * what guarantees the entry pathname is recorded before any leaf screen renders,
 * including a late selective-hydration pass. The effect only latches the
 * "we have navigated away" half. See clientNavigation.ts for why the previous
 * effect-only version was wrong.
 */
function RouteIdentityObserver() {
  const pathname = usePathname();

  // Idempotent, first-write-wins: safe to call on every render, and the only
  // placement that beats a late-hydrating leaf.
  recordPathname(pathname);

  useEffect(() => {
    recordPathname(pathname);
  }, [pathname]);

  return null;
}

const styles = StyleSheet.create({
  keyboardDismissScope: {
    flex: 1,
    position: "relative",
  },
});
