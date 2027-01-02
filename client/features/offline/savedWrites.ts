import { Platform } from "react-native";

export const QUEUE_PREFIX = "offline-writes.v1:";

/** Whether an earlier visit left something to send. On a phone the queue always runs, so it does not ask. */
export function hasSavedWrites(): boolean {
  if (Platform.OS !== "web") return true;
  try {
    const index = globalThis.localStorage?.getItem(`${QUEUE_PREFIX}index`);
    return !!index && index !== "[]";
  } catch {
    // The browser blocks storage.
    return false;
  }
}
