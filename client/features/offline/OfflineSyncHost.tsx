import { lazy, Suspense, useEffect } from "react";
import { hasSavedWrites } from "./savedWrites";
import { startOfflineSync, useOfflineStatus } from "./offlineStore";

const OfflineSync = lazy(async () => ({ default: (await import("./OfflineSync")).OfflineSync }));

/** Runs the offline queue: always on a phone, and on web once there is something to send or a screen that may add to it. */
export function OfflineSyncHost() {
  const wanted = useOfflineStatus((status) => status.wanted);
  useEffect(() => {
    if (hasSavedWrites()) startOfflineSync();
  }, []);
  if (!wanted) return null;
  return (
    <Suspense fallback={null}>
      <OfflineSync />
    </Suspense>
  );
}
