/**
 * Whose events the queue holds. On native the queue outlives the app, and so
 * must this: the user id is stored beside it, on the device only, and is never
 * sent. It decides two things:
 *
 * - A different user, or a session known to be over, drops the queue.
 * - An owned queue goes out with its owner's token or waits. A token that could
 *   not be read (offline, throttled) must not turn those events anonymous.
 */
import type { KeyValueStorage } from "@mrmeg/expo-analytics";

/** Beside the package's own `expo-analytics:queue`. */
export const OWNER_KEY = "expo-analytics:owner";

/** Stored owner that could not be read: matches nobody, so the queue is dropped once the user is known. */
const UNREADABLE = "";

export interface QueueOwner {
  /** Read the stored owner. A tracker that keeps nothing passes null. */
  restore(storage: KeyValueStorage | null): Promise<void>;
  /** Await before attaching the token: rejects, which the tracker takes as "try again", unless the owner is asking. */
  authorize(hasToken: boolean): Promise<void>;
}

/** `discard` empties the queue, in memory at once, and resolves when storage is empty too. */
export function createQueueOwner(discard: () => Promise<void>) {
  /** Undefined until read. Null is nobody: anonymous events. */
  let owner: string | null | undefined;
  /** Undefined until the session has been read; null is signed out. */
  let user: string | null | undefined;
  let storage: KeyValueStorage | null = null;
  let writes: Promise<void> = Promise.resolve();
  let opened = false;
  let markOpen = () => {};
  const whenOpen = new Promise<void>((resolve) => (markOpen = resolve));

  function settle(): void {
    if (owner === undefined || user === undefined || owner === user) return;
    const next = user;
    const dropped = owner === null ? undefined : discard();
    owner = next;
    const target = storage;
    if (!target) return;
    // After the old queue has left storage: closed in between, the app must not
    // find one user's events under the next one's name.
    writes = writes
      .then(() => dropped)
      .then(() => (next === null ? target.removeItem(OWNER_KEY) : target.setItem(OWNER_KEY, next)))
      .catch(() => {});
  }

  return {
    async restore(from: KeyValueStorage | null): Promise<void> {
      storage = from;
      try {
        owner = (await from?.getItem(OWNER_KEY)) ?? null;
      } catch {
        owner = UNREADABLE;
      }
    },

    /** The tracker can discard now. Call it before the tracker is given any event. */
    open(): void {
      if (owner === undefined) owner = null;
      opened = true;
      settle();
      markOpen();
    },

    /** The signed-in user's id, or null once it is known that nobody is signed in. */
    setUser(next: string | null): void {
      const before = user;
      user = next;
      if (opened) settle();
      else if (before && before !== next) void discard();
    },

    async authorize(hasToken: boolean): Promise<void> {
      await whenOpen;
      if (owner !== null && (owner !== user || !hasToken)) {
        throw new Error("These events wait for the user they belong to.");
      }
    },
  };
}
