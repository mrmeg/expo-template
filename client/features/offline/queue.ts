/**
 * The app's one offline queue: writes whose definition says `offline: "queue"`
 * go through it (`opQueuedMutation(offlineQueue, definition)`), and wait on the
 * device while the server cannot be reached. `OfflineSync` tells it who is
 * signed in and when to send.
 *
 * Creating it touches no storage, so the server may render a screen that
 * imports it. Load it only from a screen that writes or lazily: it is not part
 * of the first download (`offlineStore.ts`).
 */
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createOfflineQueue, type OfflineState, type QueuedWrite } from "@mrmeg/ops/client";

import { isOnline } from "@/client/lib/connectivity";
import { opsClient } from "@/client/lib/ops/client";
import { QUEUED_OPERATIONS } from "@/client/logic/offline/writes";
import { QUEUE_PREFIX } from "./savedWrites";

type SentListener = (sent: readonly QueuedWrite[]) => Promise<unknown>;
let onSent: SentListener | null = null;

/** Who refetches what sent writes made stale: the query client lives in the tree. */
export function setSentListener(listener: SentListener | null): void {
  onSent = listener;
}

/** Tabs of one browser share the storage. */
const tabLock = <T,>(task: () => Promise<T>): Promise<T> =>
  typeof navigator !== "undefined" && navigator.locks
    ? (navigator.locks.request("offline-queue", task) as Promise<T>)
    : task();

export const offlineQueue = createOfflineQueue({
  client: opsClient,
  storage: AsyncStorage,
  operations: QUEUED_OPERATIONS,
  isOnline,
  onSent: (sent) => onSent?.(sent),
  prefix: QUEUE_PREFIX,
  ...(Platform.OS === "web" ? { lock: tabLock } : {}),
});

const NOTHING: OfflineState = { owner: null, pending: [], failed: [], blocked: null };

/** What waits and what was refused, for the person signed in. Empty in the server's HTML and while hydrating. */
export function useOfflineQueue(): OfflineState {
  return useSyncExternalStore(offlineQueue.subscribe, offlineQueue.state, () => NOTHING);
}
