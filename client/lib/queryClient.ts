import { Platform } from "react-native";
import { MutationCache, QueryClient, type QueryKey } from "@tanstack/react-query";

/** How long a phone shows what it saved. */
export const SAVED_READS_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7;

/**
 * The query keys a mutation lists in `meta.invalidates`: what `opMutation`
 * (`@mrmeg/ops/react-query`) puts there from a write's `invalidates`, one
 * `[name]` key per read it makes stale. Anything else there is ignored.
 */
function invalidatedKeys(meta: Record<string, unknown> | undefined): QueryKey[] {
  const keys = meta?.invalidates;
  return Array.isArray(keys) ? keys.filter((key): key is QueryKey => Array.isArray(key)) : [];
}

// Called once per root mount, never at module scope: the server renders every
// request with the same module instance, so a shared client would serve one
// request's cached data to the next. One client per mount is one per request on
// the server and one per app launch everywhere else.
/** Codes of an operation's error that say nothing about what the write asked for. */
const NOT_ABOUT_THE_WRITE = new Set(["unreachable", "busy", "rate_limited", "unauthenticated", "internal", "update_required", "queue_full"]);

/**
 * The server looked at the write and said no, which often means that the screen
 * shows something old. Told by shape: this file is in the first download, and
 * `@mrmeg/ops` would bring zod.
 */
function isRefusal(error: unknown): boolean {
  const { name, code } = (error ?? {}) as { name?: unknown; code?: unknown };
  return name === "OpError" && typeof code === "string" && !NOT_ABOUT_THE_WRITE.has(code);
}

export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    // Once, for every mutation: a successful write refetches the reads its
    // definition says it makes stale (`invalidates`).
    mutationCache: new MutationCache({
      onSuccess: async (data, _variables, _onMutateResult, mutation) => {
        // Waiting on the device (`opQueuedMutation`): nothing changed on the server yet.
        if ((data as { queued?: unknown } | null | undefined)?.queued === true) return;
        await Promise.all(
          invalidatedKeys(mutation.meta).map((queryKey) => client.invalidateQueries({ queryKey })),
        );
      },
      onError: (error, _variables, _onMutateResult, mutation) => {
        if (!isRefusal(error)) return;
        for (const queryKey of invalidatedKeys(mutation.meta)) void client.invalidateQueries({ queryKey });
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes
        // A read that leaves memory leaves the saved copy too (`savedReads.native.ts`).
        gcTime: Platform.OS === "web" ? 1000 * 60 * 10 : SAVED_READS_MAX_AGE_MS,
        retry: (failureCount, error) => {
          // Don't retry 4xx errors (client errors)
          if (error && typeof error === "object" && "status" in error) {
            const status = (error as { status: number }).status;
            if (status >= 400 && status < 500) return false;
          }
          return failureCount < 2;
        },
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
        // The default pauses a write while offline and sends it whenever the
        // connection returns. Ours fails at once, or waits in the offline queue
        // where the person can see it.
        networkMode: "always",
      },
    },
  });

  // A finite gcTime starts a timer that keeps its query, and through it this
  // request's whole cache, in memory until it fires. Forcing Infinity here also
  // covers per-query gcTime values, which would otherwise win. It starts no
  // timer, so the cache is freed with the request. Do not apply this to a shared
  // client: there, those timers are the only thing evicting entries.
  if (typeof window === "undefined") {
    const withDefaults = client.defaultQueryOptions.bind(client);
    client.defaultQueryOptions = ((options: Parameters<typeof withDefaults>[0]) => ({
      ...withDefaults(options),
      gcTime: Infinity,
    })) as typeof client.defaultQueryOptions;
  }

  return client;
}
