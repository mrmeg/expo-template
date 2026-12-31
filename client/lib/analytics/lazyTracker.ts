/**
 * A tracker that loads late and loses nothing said before it arrives. The app
 * passes `load` (`./index.ts`); this holds the waiting, the retry and the
 * sign-out.
 */
import { Platform } from "react-native";
import type { TrackArgs, Tracker } from "@mrmeg/expo-analytics";

import type { ClientEvents } from "@/core/analytics/events";

import { createQueueOwner, type QueueOwner } from "./queueOwner";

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
  load: (context: LoadContext) => Promise<AppTracker>;
}

export interface LoadContext {
  /** The first route reported. */
  landingRoute: string | undefined;
  /** For the tracker's `headers`, and its storage when it has one. */
  owner: QueueOwner;
}

export function createLazyTracker({ isEnabled, load }: LazyTrackerOptions) {
  let scheduled = false;
  let started = false;
  let loading: Promise<void> | null = null;
  let tracker: AppTracker | null = null;
  let waiting: ((tracker: AppTracker) => void)[] = [];
  let landingRoute: string | undefined;
  /** Somebody left before the tracker loaded: what an earlier launch stored was theirs. */
  let discardOnLoad = false;
  const owner = createQueueOwner(() => discard());

  function begin(): Promise<void> {
    started = true;
    if (tracker) return Promise.resolve();
    loading ??= (async () => {
      try {
        const loaded = await load({ landingRoute, owner });
        tracker = loaded;
        // First, so that it drops none of the calls below.
        if (discardOnLoad) void loaded.discard();
        discardOnLoad = false;
        owner.open();
        const calls = waiting;
        waiting = [];
        for (const call of calls) call(loaded);
      } catch (error) {
        // The chunk is a request and can fail; the next event tries again.
        if (__DEV__) console.warn("Analytics did not load:", error);
      } finally {
        loading = null;
      }
    })();
    return loading;
  }

  function withTracker(call: (tracker: AppTracker) => void): void {
    if (!isEnabled()) return;
    if (tracker) {
      call(tracker);
      return;
    }
    if (waiting.length < MAX_WAITING) waiting.push(call);
    if (started) void begin();
  }

  /** Synchronous in memory, so what the next person does right after it is kept. */
  function discard(): Promise<void> {
    if (!isEnabled()) return Promise.resolve();
    if (tracker) return tracker.discard();
    waiting = [];
    discardOnLoad = true;
    // Only the tracker knows what it stored, so load it to clear that now.
    return begin();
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
      withTracker((loaded) => loaded.track(name, ...args));
    },

    /** A page view on web, a screen on native. `pattern` is from `routePattern`, never an address. */
    route(pattern: string): void {
      landingRoute ??= pattern;
      withTracker((loaded) => (Platform.OS === "web" ? loaded.page(pattern) : loaded.screen(pattern)));
    },

    /**
     * Send what is queued as the person signing out, then drop what could not
     * be sent. Never rejects, and never takes long.
     */
    async reset(): Promise<void> {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, RESET_TIMEOUT_MS);
      });
      if (tracker) await Promise.race([tracker.reset().catch(() => {}), timeout]);
      await Promise.race([discard(), timeout]);
      clearTimeout(timer);
    },

    /**
     * Who is signed in, or null once it is known that nobody is. Drops what
     * somebody else left unsent. Do not call it while the session cannot be read.
     */
    setUser: owner.setUser,

    /** Drop what is not sent yet, in memory and stored by an earlier launch. Never rejects. */
    discard,
  };
}
