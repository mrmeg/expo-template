import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { isOpError, UNREACHABLE, UNREACHABLE_MESSAGE } from "@mrmeg/ops";
import { opQuery } from "@mrmeg/ops/react-query";
import { useHydrated } from "@mrmeg/expo-ui/hooks";

import { tasksBoard } from "@/core/tasks/operations";
import { getAuthProvider } from "@/client/features/auth/provider";
import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { looksSignedOut } from "@/client/features/auth/stores/sessionHint";
import { opsClient } from "@/client/lib/ops/client";
import { BOARD_INPUT, tasksView, type TasksView, type TasksViewInput } from "@/client/logic/tasks/board";

import type { TasksLoaderData } from "./loader";

type Refusal = TasksViewInput["refusal"];

function refusalOf(error: unknown): Refusal {
  if (!error) return null;
  if (isOpError(error)) return { code: error.code, message: error.message };
  return { code: "internal", message: error instanceof Error ? error.message : String(error) };
}

/**
 * The board and which state the Tasks screen shows.
 *
 * `tasks.board` through the query client, under the key `["tasks.board", {}]`.
 * On web the route's loader already ran it for this page request, so its
 * answer seeds that key and the first render (on the server, and the client's
 * hydrating pass) shows exactly what the HTML carries; until hydration the
 * session is only the cookie's hint, the same on both sides. Native has no loader (`loaded` is null) and reads the
 * board through `/api/ops` even when signed out, because the server's answer
 * says which state applies: `not_configured` before `unauthenticated`.
 */
export function useTasksBoard(loaded: TasksLoaderData | null): { view: TasksView; refetch: () => void } {
  const authConfigured = getAuthProvider() !== null;
  const authState = useAuthStore((store) => store.state);
  const sessionUnread = useAuthStore((store) => store.sessionUnread);
  const hydrated = useHydrated();
  // Before the session is read, a visitor who was not signed in last time is
  // told to sign in, on the server too, and anyone else sees the skeleton.
  const [guessSignedOut, setGuessSignedOut] = useState(looksSignedOut);
  if (guessSignedOut && authState !== "loading") setGuessSignedOut(false);
  const session: TasksViewInput["session"] = !authConfigured
    ? null
    : hydrated && authState === "authenticated"
      ? "signed_in"
      : guessSignedOut || (hydrated && authState === "unauthenticated")
        ? "signed_out"
        : null;

  // What the server render already settled, and what is worth asking again
  // from the client: an unauthenticated page request may come from a visitor
  // whose token only the client holds.
  const loaderRefusal: Refusal =
    loaded === null || loaded.status === "ready"
      ? null
      : loaded.status === "not_configured"
        ? { code: "not_configured", message: "" }
        : { code: loaded.code, message: loaded.message };
  const loaderWaitsForSession = authConfigured && loaderRefusal?.code === "unauthenticated";
  const enabled =
    loaded === null ||
    loaded.status === "ready" ||
    (hydrated && loaderRefusal !== null && loaderRefusal.code !== "not_configured" &&
      (loaderRefusal.code !== "unauthenticated" || session === "signed_in"));

  const query = useQuery({
    ...opQuery(opsClient, tasksBoard, BOARD_INPUT),
    initialData: loaded?.status === "ready" ? loaded.data : undefined,
    enabled,
    // The client already retries what a retry can fix (no answer, 502-504).
    retry: false,
  });

  const queried = query.dataUpdatedAt > 0 || query.errorUpdatedAt > 0;
  const refused = refusalOf(query.error);
  // Opened as the person last here, whose token could not be refreshed yet: the
  // server not knowing them says nothing about them. It is asked again once the
  // session was read (`useRereadSession`).
  const noToken = sessionUnread && session === "signed_in" && refused?.code === "unauthenticated";
  const clientRefusal: Refusal = noToken ? { code: UNREACHABLE, message: UNREACHABLE_MESSAGE } : refused;
  // Offline and nothing saved: the read is paused, not failed.
  const paused = query.fetchStatus === "paused" && query.data === undefined;
  const refusal: Refusal = clientRefusal
    ?? (paused ? { code: UNREACHABLE, message: UNREACHABLE_MESSAGE } : null)
    ?? (queried || query.data !== undefined
      ? null
      : loaderWaitsForSession && session !== "signed_out"
        ? null
        : loaderRefusal);

  const { refetch } = query;
  const unauthenticated = clientRefusal?.code === "unauthenticated";
  const askedAgain = useRef(false);
  useEffect(() => {
    if (session !== "signed_in") askedAgain.current = false;
    // Signed in since the server said otherwise: read again with the token, once.
    else if (unauthenticated && !askedAgain.current) {
      askedAgain.current = true;
      void refetch();
    }
  }, [session, unauthenticated, refetch]);

  return {
    view: tasksView({ authConfigured, session, board: query.data, refusal }),
    refetch: () => void refetch(),
  };
}
