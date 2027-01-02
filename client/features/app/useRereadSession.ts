import { useEffect } from "react";
import { AppState } from "react-native";
import type { QueryClient } from "@tanstack/react-query";

import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { isOnline, onConnectivityChange } from "@/client/lib/connectivity";

const EVERY_MS = 30_000;

/**
 * An app opened without signal shows the person last signed in
 * (`authStore.restoreLastUser`). Read the session as soon as that can work: when
 * the connection returns, when the app comes to the foreground, and now and then
 * on a signal too weak for either. What was refused meanwhile is asked again.
 */
export function useRereadSession(queryClient: QueryClient): void {
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const reread = () => {
      const { sessionUnread, state, isInitializing, initialize } = useAuthStore.getState();
      if (!isInitializing && sessionUnread && state === "authenticated" && isOnline()) void initialize({ force: true, quiet: true });
    };
    const follow = () => {
      const { sessionUnread, state } = useAuthStore.getState();
      const waiting = sessionUnread && state === "authenticated";
      if (waiting && !timer) timer = setInterval(reread, EVERY_MS);
      if (!waiting) {
        clearInterval(timer);
        timer = undefined;
      }
    };
    follow();
    const stops = [
      useAuthStore.subscribe((now, before) => {
        follow();
        if (before.sessionUnread && !now.sessionUnread && now.state === "authenticated") void queryClient.invalidateQueries();
      }),
      onConnectivityChange(reread),
    ];
    const appState = AppState.addEventListener("change", (next) => {
      if (next === "active") reread();
    });
    return () => {
      clearInterval(timer);
      stops.forEach((stop) => stop());
      appState.remove();
    };
  }, [queryClient]);
}
