import { useEffect, useState, type ComponentType } from "react";
import { logDev } from "@/client/lib/devtools";
import { hasSavedWrites } from "./savedWrites";
import { startOfflineSync, useOfflineStatus } from "./offlineStore";

const RETRY_MS = 30_000;

const loadOfflineSync = async (): Promise<ComponentType> => (await import("./OfflineSync")).OfflineSync;

/**
 * Runs the offline queue: always on a phone, and on web once there is something
 * to send or a screen that may add to it. Not `React.lazy`: this sits outside
 * every error boundary, and its chunk may fail to load on the very connection it
 * is for.
 */
export function OfflineSyncHost({ load = loadOfflineSync }: { load?: typeof loadOfflineSync }) {
  const wanted = useOfflineStatus((status) => status.wanted);
  const [Sync, setSync] = useState<ComponentType | null>(null);

  useEffect(() => {
    if (hasSavedWrites()) startOfflineSync();
  }, []);

  useEffect(() => {
    if (!wanted) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () => {
      load().then(
        (loaded) => {
          if (!stopped) setSync(() => loaded);
        },
        (error: unknown) => {
          logDev("The offline queue did not load; trying again:", error);
          if (!stopped) timer = setTimeout(attempt, RETRY_MS);
        },
      );
    };
    attempt();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [wanted, load]);

  return Sync ? <Sync /> : null;
}
