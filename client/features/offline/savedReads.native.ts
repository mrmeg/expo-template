import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { defaultShouldDehydrateQuery, type QueryClient } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { persistQueryClient } from "@tanstack/react-query-persist-client";

import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { SAVED_READS_MAX_AGE_MS } from "@/client/lib/queryClient";

const KEY = "saved-reads.v1";

/**
 * Keeps the query cache on the phone for the person signed in, so a screen
 * opens with what it last showed, also without a connection. Another person or
 * another app version starts empty, and signing out deletes it. A query with
 * `meta: { persist: false }` is never saved: use it for signed URLs and
 * anything that must not stay on the device.
 *
 * AsyncStorage on Android cannot read back an entry over 2 MB: keep pictures and
 * endless lists out of it the same way.
 */
export function useSavedReads(queryClient: QueryClient): void {
  useEffect(() => {
    let owner: string | null = null;
    let stop: (() => void) | undefined;

    const follow = () => {
      const { user, state, sessionUnread } = useAuthStore.getState();
      const next = state === "unauthenticated" ? null : (user?.userId ?? null);
      // Not known yet who this is: leave what is saved alone.
      if (next === null && (state === "loading" || sessionUnread)) return;
      if (next !== null && next === owner) return;
      stop?.();
      stop = undefined;
      owner = next;
      if (next === null) {
        void AsyncStorage.removeItem(KEY).catch(() => undefined);
        return;
      }

      // The persister writes a second late: by then this person may have left.
      let open = true;
      const [unsubscribe] = persistQueryClient({
        queryClient,
        maxAge: SAVED_READS_MAX_AGE_MS,
        buster: `${Constants.expoConfig?.version ?? ""}:${next}`,
        persister: createAsyncStoragePersister({
          key: KEY,
          storage: {
            getItem: (key) => AsyncStorage.getItem(key).then((value) => (open ? value : null)),
            setItem: (key, value) => (open ? AsyncStorage.setItem(key, value) : Promise.resolve()),
            removeItem: (key) => (open ? AsyncStorage.removeItem(key) : Promise.resolve()),
          },
        }),
        dehydrateOptions: {
          shouldDehydrateQuery: (query) => query.meta?.persist !== false && defaultShouldDehydrateQuery(query),
          // A write that must survive goes through the offline queue.
          shouldDehydrateMutation: () => false,
        },
      });
      stop = () => {
        open = false;
        unsubscribe();
      };
    };

    follow();
    const unsubscribe = useAuthStore.subscribe(follow);
    return () => {
      unsubscribe();
      stop?.();
    };
  }, [queryClient]);
}
