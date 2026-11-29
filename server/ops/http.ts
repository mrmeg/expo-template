/**
 * What `app/api/ops/[...op]+api.ts` serves: every operation at
 * `/api/ops/<name>` (reads as `GET ?input=<json>`, writes as `POST` with an
 * `Idempotency-Key`), plus the journal routes (`_undo`, `_approve`,
 * `_decline`, `_pending`), through `@mrmeg/ops/http`.
 *
 * With no database configured every request answers
 * 503 `{ error: { code: "not_configured", message } }` before resolving
 * identity, so a blank `.env` keeps the app explorable.
 *
 * Rate limits: the Bun server counts `/api/ops/*` in the general `/api`
 * bucket only (`server/rateLimits.js`); one route cannot tell operations
 * apart, so per-operation limits live on the definitions (`rateLimit`),
 * counted per user or per client address. The address is the one the
 * production server resolved and set itself (`server/http/clientAddress.ts`);
 * under Expo's dev server there is none.
 */
import { createHttpHandler } from "@mrmeg/ops/http";

import { applyCorsHeaders } from "@/server/api/shared/cors";
import { clientAddressOf } from "@/server/http/clientAddress";

import { resolveIdentity } from "./identity";
import { getOpsRuntime, type AppRuntime } from "./runtime";

export const OPS_BASE_PATH = "/api/ops";

export const NOT_CONFIGURED = {
  code: "not_configured",
  message: "This server has no database yet. Set DATABASE_URL, run the migrations, then restart it.",
} as const;

export function notConfiguredResponse(): Response {
  return new Response(JSON.stringify({ error: NOT_CONFIGURED }), {
    status: 503,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

type Handler = (request: Request) => Promise<Response>;

/**
 * A request handler over whichever runtime `getRuntime` returns, built once per
 * runtime. The route passes the process's runtime; the database suites pass
 * their own.
 */
export function createOpsRouteHandler(getRuntime: () => AppRuntime | null): Handler {
  const handlers = new WeakMap<AppRuntime, Handler>();
  return async (request) => {
    const runtime = getRuntime();
    let response: Response;
    if (!runtime) {
      response = notConfiguredResponse();
    } else {
      let handler = handlers.get(runtime);
      if (!handler) {
        // The client address the production server recorded (null under Expo's dev server), for `per: "ip"` limits.
        handler = createHttpHandler(runtime, { resolveIdentity, clientIp: clientAddressOf, basePath: OPS_BASE_PATH });
        handlers.set(runtime, handler);
      }
      response = await handler(request);
    }
    applyCorsHeaders(request, response.headers);
    return response;
  };
}

/** The route's handler, over the process's runtime. */
export const handleOpsRequest: Handler = createOpsRouteHandler(() => getOpsRuntime());
