import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { router, usePathname } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { notify } from "@mrmeg/expo-ui/state";
import { invalidationKeys } from "@mrmeg/ops/react-query";

import { onAccountDeleted, useAuthStore } from "@/client/features/auth/stores/authStore";
import { onConnectivityChange } from "@/client/lib/connectivity";
import { QUEUED_OPERATIONS } from "@/client/logic/offline/writes";
import { BOARD_QUERY_KEY, type TasksBoard } from "@/client/logic/tasks/board";
import { withWaitingWrites } from "@/client/logic/tasks/waiting";
import { useOfflineStatus } from "./offlineStore";
import { offlineQueue, setSettledListener } from "./queue";

/** Long enough to read and press. */
const REFUSED_NOTICE_MS = 8_000;
const ISSUES_PATH = "/sync-issues";

const ownerNow = () => {
  const { user, state } = useAuthStore.getState();
  return state === "unauthenticated" ? null : (user?.userId ?? null);
};

/**
 * Gives the offline queue its owner and its moments to send. After it sent, refetches, and says so when
 * the server refused something: the screen shows the change undone, with no word of why. Draws nothing.
 */
export function OfflineSync() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const pathname = usePathname();
  const now = useRef({ t, pathname });
  useEffect(() => {
    now.current = { t, pathname };
  }, [t, pathname]);

  useEffect(() => {
    setSettledListener(({ sent, refused }) => {
      // First into the saved board: on a weak signal the refetch below may fail.
      queryClient.setQueryData<TasksBoard>(BOARD_QUERY_KEY, (board) => board && withWaitingWrites(board, sent).board);
      if (refused.length > 0 && now.current.pathname !== ISSUES_PATH) {
        const { t } = now.current;
        notify.error(t("offline.refusedNotice"), {
          duration: REFUSED_NOTICE_MS,
          action: { label: t("offline.review"), onPress: () => router.push(ISSUES_PATH) },
        });
      }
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
