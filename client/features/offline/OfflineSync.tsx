import { useEffect } from "react";
import { AppState } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { invalidationKeys } from "@mrmeg/ops/react-query";

import { onAccountDeleted, useAuthStore } from "@/client/features/auth/stores/authStore";
import { onConnectivityChange } from "@/client/lib/connectivity";
import { QUEUED_OPERATIONS } from "@/client/logic/offline/writes";
import { BOARD_QUERY_KEY, type TasksBoard } from "@/client/logic/tasks/board";
import { withWaitingWrites } from "@/client/logic/tasks/waiting";
import { useOfflineStatus } from "./offlineStore";
import { offlineQueue, setSettledListener } from "./queue";

const ownerNow = () => {
  const { user, state } = useAuthStore.getState();
  return state === "unauthenticated" ? null : (user?.userId ?? null);
};

/** Gives the offline queue its owner and its moments to send, and refetches after it did. Draws nothing. */
export function OfflineSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    setSettledListener(({ sent, refused }) => {
      // First into the saved board: on a weak signal the refetch below may fail.
      queryClient.setQueryData<TasksBoard>(BOARD_QUERY_KEY, (board) => board && withWaitingWrites(board, sent).board);
      const names = new Set([...sent, ...refused].map((write) => write.name));
      const reads = new Map(
        QUEUED_OPERATIONS.filter((operation) => names.has(operation.name))
          .flatMap(invalidationKeys)
          .map((key) => [key[0], key]),
      );
      return Promise.all([...reads.values()].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    });
    return () => setSettledListener(null);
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
      onAccountDeleted((userId) => offlineQueue.clear(userId)),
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
