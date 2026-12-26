/**
 * Web build of the app-owned Sentry wrapper. Same exports as `sentry.ts`
 * (which native keeps), two differences:
 *
 * 1. `@sentry/react` instead of `@sentry/react-native`. On web the RN SDK is a
 *    wrapper around `@sentry/browser` plus ~200 kB of native-only integrations
 *    (RN tracing, profiling, feedback, replay stubs) that never run in a
 *    browser. The root `package.json` pins `@sentry/react` to the exact
 *    version `@sentry/react-native` depends on (10.78.0 for RN SDK 8.36.x), so
 *    one `@sentry/core` is installed and both platforms report through one
 *    Sentry release. Re-pin it whenever the RN SDK is upgraded.
 *
 * 2. The SDK loads on idle, not at startup. `RootLayout` calls `setupSentry()`
 *    during module evaluation, so the eager version fetched a ~700 kB chunk in
 *    parallel with hydration on every page load. `client/logic/lazyReporter.ts`
 *    does the waiting, keeps what is thrown before the SDK is up, and tries a
 *    failed load again. This file holds only what is this app's: which SDK, and
 *    its `init` options.
 *
 * Both files gate on `EXPO_PUBLIC_SENTRY_DSN` and are no-ops without it. The
 * server render has no `window`, so the whole module is inert there.
 */

import { createLazyReporter } from "@/client/logic/lazyReporter";

type SentryModule = typeof import("@sentry/react");

function getDsn(): string | undefined {
  return process.env.EXPO_PUBLIC_SENTRY_DSN || undefined;
}

const reporter = createLazyReporter<SentryModule>({
  isEnabled: () => !!getDsn() && typeof window !== "undefined" && typeof document !== "undefined",
  load: async () => {
    // Keep the namespace import: see "Bare Imports and Tree Shaking" in docs/bundle-analysis.md.
    const Sentry = await import("@sentry/react");
    Sentry.init({
      dsn: getDsn(),
      debug: __DEV__,
      enabled: true,
      environment: __DEV__ ? "development" : "production",
      tracesSampleRate: __DEV__ ? 1.0 : 0.2,
      // `tracesSampleRate` is inert in the browser SDK without this; it is what
      // the RN SDK's default tracing integration provided on web before.
      integrations: [Sentry.browserTracingIntegration()],
    });
    return Sentry;
  },
  onProblem: (problem) => {
    if (__DEV__) console.warn("Sentry is not reporting:", problem);
  },
});

let noted = false;

export function setupSentry(): void {
  if (__DEV__ && !getDsn() && !noted) {
    noted = true;
    console.log("Sentry disabled - no EXPO_PUBLIC_SENTRY_DSN set");
  }
  reporter.setup();
}

export function captureException(
  error: unknown,
  context?: Parameters<SentryModule["captureException"]>[1]
): void {
  reporter.use((Sentry) => Sentry.captureException(error, context));
}
