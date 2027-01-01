/**
 * Harness for the app's database suites (`*.db.test.ts`): tests that run
 * operations against a real Postgres, with the same rules as the
 * `@mrmeg/ops` and `@mrmeg/expo-analytics` harnesses.
 *
 * - `TEMPLATE_TEST_DATABASE_URL` set: the suite runs against it.
 * - Unset: the suite is skipped, so `bun run test:ci` needs no database.
 * - `REQUIRE_TEST_DB=1` (CI): unset becomes a failure, so a green run always
 *   ran against Postgres.
 *
 * The suites create and drop schemas, so the harness refuses a URL whose host
 * is not loopback or whose database name lacks "test". Each `openTestDb()`
 * gets its own schema (through `search_path`), migrated (`server/db/migrate.ts`)
 * and with the `@mrmeg/ops`, `@mrmeg/expo-platform` and `@mrmeg/expo-analytics` tables installed, dropped on close.
 * `bun run db:local` starts a scratch cluster and prints a URL for it.
 */
import { sql } from "drizzle-orm";

import { fromDrizzle, install, type OpsAdapter } from "@mrmeg/ops/server";

import { install as installPush } from "@mrmeg/expo-platform/push/server";

import { createAppAnalytics } from "@/server/analytics/server";
import { connectDatabase, type DatabaseHandle } from "@/server/db/client";
import { migrate } from "@/server/db/migrate";
import type { AppIdentity, Tx } from "@/server/ops/ops";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function assertSafeTestDatabase(url: string): void {
  const parsed = new URL(url);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!LOOPBACK_HOSTS.has(parsed.hostname) || !/test/i.test(database)) {
    throw new Error(
      `Refusing TEMPLATE_TEST_DATABASE_URL: the host must be loopback and the database name must contain "test" (got host "${parsed.hostname}", database "${database}")`,
    );
  }
}

export const TEST_DATABASE_URL = process.env.TEMPLATE_TEST_DATABASE_URL;
const REQUIRE_TEST_DB = process.env.REQUIRE_TEST_DB === "1";

/**
 * `describe` for database suites. Put every hook and test inside `body`, so a
 * skipped suite opens no connection.
 */
export function describeDb(name: string, body: () => void): void {
  if (!TEST_DATABASE_URL) {
    if (REQUIRE_TEST_DB) {
      describe(name, () => {
        it("needs TEMPLATE_TEST_DATABASE_URL", () => {
          throw new Error("REQUIRE_TEST_DB=1 but TEMPLATE_TEST_DATABASE_URL is not set");
        });
      });
    } else {
      describe.skip(name, () => {
        it("skipped: TEMPLATE_TEST_DATABASE_URL is not set", () => {});
      });
    }
    return;
  }
  assertSafeTestDatabase(TEST_DATABASE_URL);
  describe(name, () => {
    jest.setTimeout(30_000);
    body();
  });
}

export interface TestDb extends DatabaseHandle {
  readonly schema: string;
  readonly adapter: OpsAdapter<Tx>;
  /** Empty the app's tables and the package's. */
  reset(): Promise<void>;
  /** Drop the schema and close the pool. */
  close(): Promise<void>;
}

export async function openTestDb(options: { max?: number } = {}): Promise<TestDb> {
  if (!TEST_DATABASE_URL) throw new Error("TEMPLATE_TEST_DATABASE_URL is not set; open the database inside describeDb()");
  assertSafeTestDatabase(TEST_DATABASE_URL);
  const schema = `template_test_${Math.random().toString(36).slice(2, 10)}`;
  const admin = connectDatabase(TEST_DATABASE_URL, { max: 1 });
  await admin.client.unsafe(`create schema "${schema}"`);
  await admin.client.end({ timeout: 5 });

  const handle = connectDatabase(TEST_DATABASE_URL, { max: options.max ?? 6, searchPath: schema });
  await migrate(handle.client);
  const adapter = fromDrizzle(handle.db, { sql });
  await install(adapter);
  await installPush(adapter);
  await createAppAnalytics(handle).install();

  return {
    ...handle,
    schema,
    adapter,
    async reset() {
      await handle.client.unsafe("truncate tasks, ops_journal, ops_outbox, ops_flags, ops_settings, analytics_events, analytics_sessions, analytics_users, platform_push_tokens, platform_notification_prefs, platform_quiet_hours, platform_inbox cascade");
    },
    async close() {
      await handle.client.unsafe(`drop schema "${schema}" cascade`);
      await handle.client.end({ timeout: 5 });
    },
  };
}

export const alice: AppIdentity = { subject: "user_alice", email: "alice@example.com", roles: [] };
export const bob: AppIdentity = { subject: "user_bob", email: "bob@example.com", roles: [] };

let counter = 0;
/** A fresh idempotency key. */
export const key = (label = "k") => `${label}-${Date.now().toString(36)}-${++counter}`;
