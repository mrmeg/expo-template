/**
 * The process's analytics server (`@mrmeg/expo-analytics/server`) over the
 * app's own database and pool.
 *
 * `getAnalyticsServer()` builds it on first use and keeps it on `globalThis`,
 * as `server/ops/runtime.ts` keeps the operations runtime. It is null when
 * `DATABASE_URL` is not set. `bun run db:install` creates its tables
 * (`analytics_*`, in the connection's schema); nothing is created on boot.
 *
 * It has no `isAdmin`, so the dashboard and every report answer 404. An app
 * that wants them passes its own check here.
 */
import {
  createAnalyticsServer,
  fromPostgresJs,
  type AnalyticsServer,
  type SqlClient,
} from "@mrmeg/expo-analytics/server";

import { getAppIdentity } from "@/app.identity";
import { CLIENT_EVENT_NAMES } from "@/core/analytics/events";
import { getAllowedOrigins } from "@/server/api/shared/cors";
import { getDatabase, type DatabaseHandle } from "@/server/db/client";
import { clientAddressOf } from "@/server/http/clientAddress";
import { resolveIdentity } from "@/server/ops/identity";
import type { AppIdentity } from "@/server/ops/ops";

/** Under `/api`, so the server's rate limits and CORS policy cover it. */
export const ANALYTICS_BASE_PATH = "/api/analytics";

/** Asked twice for one request (`./http.ts` first), and answered the same: a token must not run out in between. */
const callers = new WeakMap<Request, Promise<AppIdentity | null>>();

/** Who a tracker's request is from, or null: no token, or one the verifier did not accept. */
export function callerOf(request: Request): Promise<AppIdentity | null> {
  const known = callers.get(request);
  if (known) return known;
  const caller = resolveIdentity(request);
  callers.set(request, caller);
  return caller;
}

type Env = Record<string, string | undefined>;

/**
 * Drizzle replaces its postgres.js client's date serializers with ones that
 * pass a value through, so a `Date` parameter on the shared pool throws. The
 * analytics package sends some; they go as ISO strings instead.
 */
function withIsoDates(client: SqlClient): SqlClient {
  return {
    query: (text, params) =>
      client.query(text, params?.map((value) => (value instanceof Date ? value.toISOString() : value))),
    transaction: (run) => client.transaction((tx) => run(withIsoDates(tx))),
  };
}

/** An analytics server over any database handle: `db:install` and the database suites build theirs with this. */
export function createAppAnalytics(
  database: Pick<DatabaseHandle, "client">,
  env: Env = process.env,
): AnalyticsServer {
  return createAnalyticsServer({
    sql: withIsoDates(fromPostgresJs(database.client)),
    appId: getAppIdentity().slug,
    basePath: ANALYTICS_BASE_PATH,
    // The ingest route is public: a domain event comes from its handler (`./track.ts`) or not at all.
    clientEvents: CLIENT_EVENT_NAMES,
    // The same `ALLOWED_ORIGINS` as every other route.
    allowedOrigins: getAllowedOrigins(env),
    // The same id operations see as `ctx.identity.subject`. The client sends none.
    resolveUserId: async (request) => (await callerOf(request))?.subject ?? null,
    // The address the production server resolved; the package's default trusts headers a client can set.
    clientIp: clientAddressOf,
  });
}

const SERVER = Symbol.for("template.analyticsServer");

type Holder = { [SERVER]?: { database: DatabaseHandle; server: AnalyticsServer } };

/** The process's analytics server, or null without a database. */
export function getAnalyticsServer(env: Env = process.env): AnalyticsServer | null {
  const database = getDatabase(env);
  if (!database) return null;
  const holder = globalThis as Holder;
  const current = holder[SERVER];
  if (current && current.database === database) return current.server;
  const server = createAppAnalytics(database, env);
  holder[SERVER] = { database, server };
  return server;
}
