/**
 * The app's event tracker, for screens: views and interactions, typed with
 * `ClientEvents` (`core/analytics/events.ts`). What happened to the data is
 * counted on the server (`server/analytics/track.ts`), never here.
 *
 * Off unless `EXPO_PUBLIC_ANALYTICS_ENABLED` is true. A server render sends
 * nothing: every call comes from an effect or a press. The tracker loads after
 * the root layout has mounted, once the browser is idle, so it costs a first
 * paint nothing; calls made before that wait in memory. If the server says it
 * has no database, the tracker turns itself off.
 *
 * On web it is cookieless: nothing is stored in the browser.
 */
import { createLazyTracker, type AppTracker } from "./lazyTracker";

export function isAnalyticsEnabled(): boolean {
  // Static property access: Expo inlines only `process.env.EXPO_PUBLIC_*` it can read.
  const flag = process.env.EXPO_PUBLIC_ANALYTICS_ENABLED?.trim().toLowerCase();
  return flag === "true" || flag === "1";
}

/** Metro picks `createTracker.web.ts` on web; types come from the native file, which needs no landing route. */
type TrackerModule = { createAppTracker: (landingRoute?: string) => AppTracker };

const lazyTracker = createLazyTracker({
  isEnabled: isAnalyticsEnabled,
  load: async (landingRoute) => {
    const { createAppTracker }: TrackerModule = await import("./createTracker");
    return createAppTracker(landingRoute);
  },
});

/** Call once from the root layout, in an effect. */
export const startAnalytics = lazyTracker.start;

/** Report a view or an interaction. A server event's name does not type-check. */
export const track = lazyTracker.track;

/** The route now on screen, as its pattern (`routePattern`), never its address. */
export const trackRoute = lazyTracker.route;

/** Call at sign-out, while the person's token still works. What cannot be sent then is dropped. */
export const resetAnalytics = lazyTracker.reset;

/** Drop what is not sent yet. Call when the signed-in person changes or leaves, so the next one does not send it. */
export const discardAnalytics = lazyTracker.discard;
