/**
 * The app's event tracker, for screens: views and interactions, typed with
 * `ClientEvents` (`core/analytics/events.ts`). What happened to the data is
 * counted on the server (`server/analytics/track.ts`), never here.
 *
 * Off unless `EXPO_PUBLIC_ANALYTICS_ENABLED` is true, and always off during a
 * server render. The tracker loads after the root layout has mounted, once the
 * browser is idle, so it costs a first paint nothing. Calls made before that
 * wait in memory. If the server has no database it answers 404, and the
 * tracker turns itself off.
 *
 * On web it is cookieless: nothing is stored in the browser.
 */
import type { TrackArgs, Tracker } from "@mrmeg/expo-analytics";

import type { ClientEvents } from "@/core/analytics/events";

export type AppTracker = Tracker<ClientEvents>;

/** Calls kept until the tracker has loaded. */
const MAX_WAITING = 50;
/** The latest the idle load may start on web. */
const IDLE_TIMEOUT_MS = 2_000;
/** Signing out waits this long for the last events, then goes on without them. */
const RESET_TIMEOUT_MS = 1_500;

let started = false;
let loading = false;
let tracker: AppTracker | null = null;
let waiting: ((tracker: AppTracker) => void)[] = [];

export function isAnalyticsEnabled(): boolean {
  // Static property access: Expo inlines only `process.env.EXPO_PUBLIC_*` it can read.
  const flag = process.env.EXPO_PUBLIC_ANALYTICS_ENABLED?.trim().toLowerCase();
  return flag === "true" || flag === "1";
}

async function load(): Promise<void> {
  if (tracker || loading) return;
  loading = true;
  try {
    const { createAppTracker } = await import("./createTracker");
    const created = createAppTracker();
    tracker = created;
    const calls = waiting;
    waiting = [];
    for (const call of calls) call(created);
  } catch (error) {
    // The chunk is a request and can fail; the next event tries again.
    if (__DEV__) console.warn("Analytics did not load:", error);
  } finally {
    loading = false;
  }
}

function use(call: (tracker: AppTracker) => void): void {
  // Views and presses happen in effects and handlers, which a server render never runs.
  if (!isAnalyticsEnabled()) return;
  if (tracker) {
    call(tracker);
    return;
  }
  if (waiting.length < MAX_WAITING) waiting.push(call);
  if (started) void load();
}

/** Call once from the root layout, in an effect. */
export function startAnalytics(): void {
  if (started || !isAnalyticsEnabled()) return;
  const begin = () => {
    started = true;
    void load();
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(begin, { timeout: IDLE_TIMEOUT_MS });
  else setTimeout(begin, 0);
}

/** Report a view or an interaction. A server event's name does not type-check. */
export function track<Name extends keyof ClientEvents>(name: Name, ...args: TrackArgs<ClientEvents, Name>): void {
  use((loaded) => loaded.track(name, ...args));
}

/** The route now on screen. Native only: the web tracker reads the browser's history itself. */
export function trackRoute(pathname: string): void {
  use((loaded) => loaded.screen(pathname));
}

/**
 * Send what is queued as the person signing out. Call it while their token
 * still works. Never rejects.
 */
export async function resetAnalytics(): Promise<void> {
  // Without a tracker there is nobody to send these, and they are not the next person's.
  waiting = [];
  if (!tracker) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, RESET_TIMEOUT_MS);
  });
  await Promise.race([tracker.reset().catch(() => {}), timeout]);
  clearTimeout(timer);
}
