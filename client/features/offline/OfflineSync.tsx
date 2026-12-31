import { useEffect } from "react";
import { AppState } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { invalidationKeys } from "@mrmeg/ops/react-query";

import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { onConnectivityChange } from "@/client/lib/connectivity";
import { QUEUED_OPERATIONS } from "@/client/logic/offline/writes";
import { useOfflineStatus } from "./offlineStore";
import { offlineQueue, setSentListener } from "./queue";

const ownerNow = () => {
  const { user, state } = useAuthStore.getState();
  return state === "unauthenticated" ? null : (user?.userId ?? null);
};

/** Gives the offline queue its owner and its moments to send, and refetches after it did. Draws nothing. */
export function OfflineSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    setSentListener((sent) => {
      const names = new Set(sent.map((write) => write.name));
      const reads = new Map(
        QUEUED_OPERATIONS.filter((operation) => names.has(operation.name))
          .flatMap(invalidationKeys)
          .map((key) => [key[0], key]),
      );
      return Promise.all([...reads.values()].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    });
    return () => setSentListener(null);
  }, [queryClient]);

  useEffect(() => {
    const flush = () => void offlineQueue.flush();
    const publish = () => {
      const { pending, failed } = offlineQueue.state();
      useOfflineStatus.setState({ waiting: pending.length, failed: failed.length });
    };
    const stops = [
      offlineQueue.subscribe(publish),
      useAuthStore.subscribe((now, before) => {
        void offlineQueue.open(ownerNow());
        // The session could be read again: the token that was missing is there.
        if (before.sessionUnread && !now.sessionUnread) flush();
      }),
      onConnectivityChange((online) => {
        if (online) flush();
      }),
    ];
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") flush();
    });
    void offlineQueue.open(ownerNow());
    publish();
    return () => {
      stops.forEach((stop) => stop());
      appState.remove();
    };
  }, []);

  return null;
}
