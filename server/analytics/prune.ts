/**
 * Deletes old analytics rows, on a timer beside the operations runtime's own
 * pruning (`server/ops/runtime.ts`), which knows only its own tables.
 */
import type { AnalyticsServer } from "@mrmeg/expo-analytics/server";

/** How long events and sessions are kept: a year's comparison, and the longest range a report takes. */
export const ANALYTICS_RETENTION_DAYS = 400;

const PRUNE_EVERY_MS = 60 * 60 * 1000;

/** Prune every hour until the returned function is called. Does not keep the process alive. */
export function startAnalyticsPruning(server: Pick<AnalyticsServer, "prune">): () => void {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    server
      .prune({ olderThanDays: ANALYTICS_RETENTION_DAYS })
      // Without its tables (`bun run db:install`) there is nothing to delete; the next hour tries again.
      .catch((error: unknown) => console.warn("[analytics] prune failed:", error))
      .finally(() => {
        running = false;
      });
  }, PRUNE_EVERY_MS);
  timer.unref();
  return () => clearInterval(timer);
}
