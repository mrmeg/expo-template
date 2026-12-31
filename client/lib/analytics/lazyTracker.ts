/**
 * A tracker that loads late and loses nothing said before it arrives. The app
 * passes `load` (`./index.ts`); this holds the waiting, the retry and the
 * sign-out.
 */
import type { TrackArgs, Tracker } from "@mrmeg/expo-analytics";

import type { ClientEvents } from "@/core/analytics/events";

/** Typed with the client's events alone, so a domain event's name does not type-check. */
export type AppTracker = Tracker<ClientEvents>;

/** Calls kept until the tracker has loaded. */
export const MAX_WAITING = 50;
/** The latest the idle load may start. */
const IDLE_TIMEOUT_MS = 2_000;
/** Signing out waits this long for the last events, then goes on without them. */
export const RESET_TIMEOUT_MS = 1_500;

export interface LazyTrackerOptions {
  /** Read at every call. */
  isEnabled: () => boolean;
  /** Imports the tracker and creates it. Called again at a later event if it rejects. */
  load: () => Promise<AppTracker>;
}

export function createLazyTracker({ isEnabled, load }: LazyTrackerOptions) {
  let scheduled = false;
  let started = false;
  let loading = false;
  let tracker: AppTracker | null = null;
  let waiting: ((tracker: AppTracker) => void)[] = [];

  async function begin(): Promise<void> {
    started = true;
    if (tracker || loading) return;
    loading = true;
    try {
      const loaded = await load();
      tracker = loaded;
      const calls = waiting;
      waiting = [];
      for (const call of calls) call(loaded);
    } catch (error) {
      // The chunk is a request and can fail; the next event tries again.
      if (__DEV__) console.warn("Analytics did not load:", error);
    } finally {
      loading = false;
    }
  }

  function use(call: (tracker: AppTracker) => void): void {
    if (!isEnabled()) return;
    if (tracker) {
      call(tracker);
      return;
    }
    if (waiting.length < MAX_WAITING) waiting.push(call);
    if (started) void begin();
  }

  return {
    /** Load once the browser is idle. Call it from the root layout, in an effect; later calls do nothing. */
    start(): void {
      if (scheduled || !isEnabled()) return;
      scheduled = true;
      if (typeof requestIdleCallback === "function") {
        requestIdleCallback(() => void begin(), { timeout: IDLE_TIMEOUT_MS });
      } else {
        setTimeout(() => void begin(), 0);
      }
    },

    track<Name extends keyof ClientEvents>(name: Name, ...args: TrackArgs<ClientEvents, Name>): void {
      use((loaded) => loaded.track(name, ...args));
    },

    screen(pathname: string): void {
      use((loaded) => loaded.screen(pathname));
    },

    /** Send what is queued as the person signing out. Never rejects, and never takes long. */
    async reset(): Promise<void> {
      // Without a tracker nobody can send these now, and they are not the next person's.
      waiting = [];
      if (!tracker) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, RESET_TIMEOUT_MS);
      });
      await Promise.race([tracker.reset().catch(() => {}), timeout]);
      clearTimeout(timer);
    },
  };
}
