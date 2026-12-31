/**
 * The app's event tracker, for screens: views and interactions, typed with
 * `ClientEvents` (`core/analytics/events.ts`). What happened to the data is
 * counted on the server (`server/analytics/track.ts`), never here.
 *
 * Off unless `EXPO_PUBLIC_ANALYTICS_ENABLED` is true. A server render sends
 * nothing: every call comes from an effect or a press. The tracker loads after
 * the root layout has mounted, once the browser is idle, so it costs a first
 * paint nothing; calls made before that wait in memory. If the server has no
 * database it answers 404, and the tracker turns itself off.
 *
 * On web it is cookieless: nothing is stored in the browser.
 */
import { createLazyTracker } from "./lazyTracker";

export function isAnalyticsEnabled(): boolean {
  // Static property access: Expo inlines only `process.env.EXPO_PUBLIC_*` it can read.
  const flag = process.env.EXPO_PUBLIC_ANALYTICS_ENABLED?.trim().toLowerCase();
  return flag === "true" || flag === "1";
}

const lazyTracker = createLazyTracker({
  isEnabled: isAnalyticsEnabled,
  load: async () => (await import("./createTracker")).createAppTracker(),
});

/** Call once from the root layout, in an effect. */
export const startAnalytics = lazyTracker.start;

/** Report a view or an interaction. A server event's name does not type-check. */
export const track = lazyTracker.track;

/** The route now on screen. Native only: the web tracker reads the browser's history itself. */
export const trackRoute = lazyTracker.screen;

/** Call at sign-out, while the person's token still works. */
export const resetAnalytics = lazyTracker.reset;
