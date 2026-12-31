/**
 * What `app/api/analytics/[...path]+api.ts` serves: the trackers' ingest
 * endpoint, `POST /api/analytics/e`. Every other path is 404
 * (`./server.ts` sets no `isAdmin`).
 *
 * With no database it answers 404 rather than the 503 `/api/ops` gives, with
 * an `error` the app's trackers know and turn themselves off for
 * (`client/lib/analytics/transport.ts`); anything else they send again.
 */
import type { AnalyticsServer } from "@mrmeg/expo-analytics/server";

import { ANALYTICS_NOT_CONFIGURED } from "@/core/analytics/events";
import { applyCorsHeaders } from "@/server/api/shared/cors";

import { getAnalyticsServer } from "./server";

type Handler = (request: Request) => Promise<Response>;

/** The route passes the process's server; the database suites pass their own. */
export function createAnalyticsRouteHandler(getServer: () => AnalyticsServer | null): Handler {
  return async (request) => {
    const answer = await getServer()?.handle(request);
    const response =
      answer ??
      Response.json({ error: ANALYTICS_NOT_CONFIGURED }, { status: 404, headers: { "cache-control": "no-store" } });
    applyCorsHeaders(request, response.headers);
    // The package grants cookies to a listed origin; this app's policy never does (tokens only).
    response.headers.delete("access-control-allow-credentials");
    return response;
  };
}

export const handleAnalyticsRequest: Handler = createAnalyticsRouteHandler(() => getAnalyticsServer());
