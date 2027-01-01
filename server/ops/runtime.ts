/**
 * The one operations runtime for this process, over the app's database.
 *
 * `getOpsRuntime()` builds it on first use and keeps it on `globalThis`, as
 * `server/db/client.ts` keeps the pool: the `/api/ops` route and each web
 * loader are separate server bundles with their own module state, and one
 * process should run one outbox sweep. It is null when `DATABASE_URL` is not
 * set, so callers answer `not_configured` instead of throwing.
 *
 * The package's tables come from `bun run db:install` (`install()`), the app's
 * from `bun run db:migrate`; nothing is created on boot.
 */
import { sql } from "drizzle-orm";
import { getClient, startSpan } from "@sentry/core";

import { fromDrizzle, type OpsAdapter, type Runtime, type RuntimeOptions } from "@mrmeg/ops/server";

import { startAnalyticsPruning } from "@/server/analytics/prune";
import { getAnalyticsServer } from "@/server/analytics/server";
import { getDatabase, type DatabaseHandle } from "@/server/db/client";
import { pushTarget } from "@/server/push/server";

import { createRuntime, type AppIdentity, type Tx } from "./ops";
import { effects, operations, versions } from "./registry";

export type AppRuntime = Runtime<Tx, AppIdentity>;

type Env = Record<string, string | undefined>;

/**
 * Roles and tenants, checked inside the call's transaction. A definition with
 * `access: { role }` needs that role among the token's roles. The template has
 * no tenants (teams, organizations), so a definition with a `tenant` is
 * refused until the app checks membership here, in `ctx.db`.
 */
export const authorize: NonNullable<RuntimeOptions<Tx, AppIdentity>["authorize"]> = async (ctx, requirement) => {
  if (requirement.role !== undefined && !ctx.identity.roles.includes(requirement.role)) return false;
  if (requirement.tenant) return false;
  return true;
};

/**
 * One Sentry span per call when a Sentry client is running in this process
 * (a server SDK's `Sentry.init`); otherwise the call runs as is. The template
 * starts no server SDK, so by default this adds nothing.
 */
export const instrument: NonNullable<RuntimeOptions<Tx, AppIdentity>["instrument"]> = (span, run) => {
  if (!getClient()) return run();
  return startSpan({ name: span.name, op: `ops.${span.kind}`, attributes: { "ops.surface": span.surface } }, run);
};

/**
 * The app's runtime over any adapter: the database suites build theirs with
 * this. Push deliveries then read their tables through the same adapter.
 */
export function createAppRuntime(
  adapter: OpsAdapter<Tx>,
  options: Partial<Omit<RuntimeOptions<Tx, AppIdentity>, "adapter">> = {},
): AppRuntime {
  pushTarget.adapter = adapter;
  return createRuntime({ adapter, operations, effects, versions, authorize, instrument, ...options });
}

const RUNTIME = Symbol.for("template.opsRuntime");

type Holder = { [RUNTIME]?: { database: DatabaseHandle; runtime: AppRuntime; stopAnalyticsPruning: () => void } };

/** The process's runtime, started (outbox sweep, pruning), or null without a database. */
export function getOpsRuntime(env: Env = process.env): AppRuntime | null {
  const database = getDatabase(env);
  if (!database) return null;
  const holder = globalThis as Holder;
  const current = holder[RUNTIME];
  if (current && current.database === database) return current.runtime;
  if (current) {
    current.stopAnalyticsPruning();
    void current.runtime.stop();
  }
  const runtime = createAppRuntime(fromDrizzle(database.db, { sql }));
  runtime.start();
  const analytics = getAnalyticsServer(env);
  const stopAnalyticsPruning = analytics ? startAnalyticsPruning(analytics) : () => {};
  holder[RUNTIME] = { database, runtime, stopAnalyticsPruning };
  return runtime;
}

/** Stop and forget the process's runtime (tests). */
export async function resetOpsRuntime(): Promise<void> {
  const holder = globalThis as Holder;
  const current = holder[RUNTIME];
  delete holder[RUNTIME];
  if (!current) return;
  current.stopAnalyticsPruning();
  await current.runtime.stop();
}
