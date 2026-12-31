/**
 * What `app/api/analytics/[...path]+api.ts` serves: the trackers' ingest
 * endpoint, `POST /api/analytics/e`. Every other path is 404
 * (`./server.ts` sets no `isAdmin`).
 *
 * With no database it answers 404 rather than the 503 `/api/ops` gives: a
 * tracker keeps and resends what a 5xx refused, and the app's trackers turn
 * themselves off on a 404 (`client/lib/analytics/transport.ts`).
 */
import type { AnalyticsServer } from "@mrmeg/expo-analytics/server";

import { applyCorsHeaders } from "@/server/api/shared/cors";

import { getAnalyticsServer } from "./server";

type Handler = (request: Request) => Promise<Response>;

/** The route passes the process's server; the database suites pass their own. */
export function createAnalyticsRouteHandler(getServer: () => AnalyticsServer | null): Handler {
  return async (request) => {
    const answer = await getServer()?.handle(request);
    const response =
      answer ?? new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    applyCorsHeaders(request, response.headers);
    return response;
  };
}

export const handleAnalyticsRequest: Handler = createAnalyticsRouteHandler(() => getAnalyticsServer());
