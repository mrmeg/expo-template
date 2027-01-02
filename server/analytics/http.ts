/**
 * What `app/api/analytics/[...path]+api.ts` serves: the trackers' ingest
 * endpoint, `POST /api/analytics/e`. Every other path is 404
 * (`./server.ts` sets no `isAdmin`).
 *
 * With no database it answers 404 rather than the 503 `/api/ops` gives, with
 * an `error` the app's trackers know and turn themselves off for
 * (`client/lib/analytics/transport.ts`); anything else they send again.
 *
 * A request without a token is an anonymous visitor's. One whose token is not
 * accepted (it ran out on the way, the keys could not be fetched) is answered
 * 401: the package would keep its events as nobody's, and the trackers send
 * them again with a fresh token.
 */
import type { AnalyticsServer } from "@mrmeg/expo-analytics/server";

import { ANALYTICS_NOT_CONFIGURED } from "@/core/analytics/events";
import { applyCorsHeaders } from "@/server/api/shared/cors";
import { bearerToken } from "@/server/ops/identity";

import { callerOf, getAnalyticsServer } from "./server";

type Handler = (request: Request) => Promise<Response>;

const refuse = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

async function answer(server: AnalyticsServer | null, request: Request): Promise<Response> {
  if (!server) return refuse(404, ANALYTICS_NOT_CONFIGURED);
  if (request.method === "POST" && bearerToken(request) && !(await callerOf(request))) {
    return refuse(401, "unauthenticated");
  }
  return (await server.handle(request)) ?? refuse(404, ANALYTICS_NOT_CONFIGURED);
}

/** The route passes the process's server; the database suites pass their own. */
export function createAnalyticsRouteHandler(getServer: () => AnalyticsServer | null): Handler {
  return async (request) => {
    const response = await answer(getServer(), request);
    applyCorsHeaders(request, response.headers);
    // The package grants cookies to a listed origin; this app's policy never does (tokens only).
    response.headers.delete("access-control-allow-credentials");
    return response;
  };
}

export const handleAnalyticsRequest: Handler = createAnalyticsRouteHandler(() => getAnalyticsServer());
