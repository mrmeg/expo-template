import { create } from "zustand";

/**
 * What the shell needs to know about the offline queue without loading it: the
 * queue brings the operations client and its schemas, which a web visitor with
 * nothing waiting must not download.
 */
interface OfflineStatus {
  /** Somebody uses the queue, so it has to run (`OfflineSyncHost`). */
  readonly wanted: boolean;
  readonly waiting: number;
  readonly failed: number;
}

export const useOfflineStatus = create<OfflineStatus>(() => ({ wanted: false, waiting: 0, failed: 0 }));

/** Call it from an effect on a screen whose writes may wait. */
export function startOfflineSync(): void {
  if (!useOfflineStatus.getState().wanted) useOfflineStatus.setState({ wanted: true });
}
