/**
 * Whose events the queue holds. On native the queue outlives the app, and so
 * must this: the user id is stored in the same value as the events, on the
 * device only, and is never sent. It decides two things:
 *
 * - A different user, or a session known to be over, drops the queue.
 * - An owned queue goes out with its owner's token or waits. A token that could
 *   not be read (offline, throttled) must not turn those events anonymous.
 *
 * One value, so that a write or a removal that fails, or an app closed halfway,
 * never leaves one person's events under the next one's name.
 */
import type { KeyValueStorage } from "@mrmeg/expo-analytics";

import { tokenSubject } from "./tokenSubject";

/** Where the package keeps the queue (its default `storageKey`). */
export const QUEUE_KEY = "expo-analytics:queue";

/** A stored owner that could not be read: matches nobody, so the queue is dropped once the user is known. */
const UNREADABLE = "";

/** What `QUEUE_KEY` holds. `queue` is the package's own string, or null when nothing waits. */
interface Stored {
  owner: string | null;
  queue: string | null;
}

export interface QueueOwner {
  /**
   * Read the stored owner, and get the storage to give the tracker: it puts the
   * owner beside the queue in every write.
   */
  restore(storage: KeyValueStorage): Promise<KeyValueStorage>;
  /** Await before attaching the token: rejects, which the tracker takes as "try again", unless the token is the owner's. */
  authorize(token: string | undefined): Promise<void>;
}

function parse(value: string | null): Stored {
  if (value === null) return { owner: null, queue: null };
  try {
    const stored = JSON.parse(value) as Partial<Stored> | null;
    if (stored && (typeof stored.owner === "string" || stored.owner === null)) {
      return { owner: stored.owner, queue: typeof stored.queue === "string" ? stored.queue : null };
    }
  } catch {
    // Below.
  }
  // Nobody can say whose these are.
  return { owner: UNREADABLE, queue: null };
}

/** `discard` empties the queue, in memory at once, and resolves when storage is empty too. */
export function createQueueOwner(discard: () => Promise<void>) {
  /** Undefined until read. Null is nobody: anonymous events. */
  let owner: string | null | undefined;
  /** Undefined until the session has been read; null is signed out. */
  let user: string | null | undefined;
  let opened = false;
  let markOpen = () => {};
  const whenOpen = new Promise<void>((resolve) => (markOpen = resolve));

  function settle(): void {
    if (owner === undefined || user === undefined || owner === user) return;
    // The queue is empty in memory when the owner changes, and the tracker reads
    // it in the same step as it writes it, so no write can mix the two.
    if (owner !== null) void discard();
    owner = user;
  }

  /** The owner stays on disk without a queue: the next launch's events are theirs until the session is read. */
  function write(storage: KeyValueStorage, queue: string | null): Promise<void> {
    if (queue === null && !owner) return storage.removeItem(QUEUE_KEY);
    return storage.setItem(QUEUE_KEY, JSON.stringify({ owner: owner ?? null, queue } satisfies Stored));
  }

  return {
    async restore(storage: KeyValueStorage): Promise<KeyValueStorage> {
      try {
        owner = parse(await storage.getItem(QUEUE_KEY)).owner;
      } catch {
        owner = UNREADABLE;
      }
      return {
        getItem: async (key) => {
          const value = await storage.getItem(key);
          return key === QUEUE_KEY ? parse(value).queue : value;
        },
        setItem: (key, value) => (key === QUEUE_KEY ? write(storage, value) : storage.setItem(key, value)),
        removeItem: (key) => (key === QUEUE_KEY ? write(storage, null) : storage.removeItem(key)),
      };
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

    async authorize(token: string | undefined): Promise<void> {
      await whenOpen;
      // The token's own subject: the provider can hold the next person's session
      // before the store knows them.
      if (owner !== null && (owner !== user || !token || tokenSubject(token) !== owner)) {
        throw new Error("These events wait for the user they belong to.");
      }
    },
  };
}
