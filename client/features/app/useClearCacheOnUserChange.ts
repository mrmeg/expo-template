import { useEffect } from "react";
import type { QueryClient } from "@tanstack/react-query";

import { useAuthStore } from "@/client/features/auth/stores/authStore";

/**
 * Query keys do not name the user, so one person's lists and signed media URLs
 * must not outlive their session: the next person on the device would be shown
 * them until each went stale. Runs when a signed-in user changes or leaves.
 */
export function useClearCacheOnUserChange(queryClient: QueryClient): void {
  useEffect(
    () =>
      useAuthStore.subscribe((state, previous) => {
        const before = previous.user?.userId;
        if (!before || before === state.user?.userId) return;
        queryClient.getMutationCache().clear();
        queryClient.removeQueries({ type: "inactive" });
        // What is on screen starts over as whoever is signed in now.
        void queryClient.resetQueries();
      }),
    [queryClient],
  );
}
