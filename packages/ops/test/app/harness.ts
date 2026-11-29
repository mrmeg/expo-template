/**
 * Harness for the `*.db.test.ts` suites: tests that need a real Postgres
 * (after expo-analytics' `dbHarness.ts`).
 *
 * - `OPS_TEST_DATABASE_URL` set: the suite runs against it.
 * - Unset: the suite is skipped, so `bun run pkg ops test` needs no database.
 * - `REQUIRE_TEST_DB=1` (set by `bun run --cwd packages/ops test:db` and CI):
 *   unset becomes a failure, so a green `test:db` always ran against Postgres.
 *
 * The suites create and drop schemas, so the harness refuses any URL whose
 * host is not loopback or whose database name lacks "test". Each
 * `openTestDb()` gets its own schema (through `search_path`), dropped on close.
 * `packages/ops/scripts/pg.sh up` starts a scratch cluster and prints its URL.
 */
import postgres from "postgres";

import { install } from "@mrmeg/ops/server";

import { connect, migrateApp } from "./server/db/adapter";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function assertSafeTestDatabase(url: string): void {
  const parsed = new URL(url);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!LOOPBACK_HOSTS.has(parsed.hostname) || !/test/i.test(database)) {
    throw new Error(
      `Refusing OPS_TEST_DATABASE_URL: the host must be loopback and the database name must contain "test" (got host "${parsed.hostname}", database "${database}")`,
    );
  }
}

export const TEST_DATABASE_URL = process.env.OPS_TEST_DATABASE_URL;
const REQUIRE_TEST_DB = process.env.REQUIRE_TEST_DB === "1";

/**
 * `describe` for database suites. Put every hook and test inside `body`, so a
 * skipped suite opens no connection.
 */
export function describeDb(name: string, body: () => void): void {
  if (!TEST_DATABASE_URL) {
    if (REQUIRE_TEST_DB) {
      describe(name, () => {
        it("needs OPS_TEST_DATABASE_URL", () => {
          throw new Error("REQUIRE_TEST_DB=1 but OPS_TEST_DATABASE_URL is not set");
        });
      });
    } else {
      describe.skip(name, () => {
        it("skipped: OPS_TEST_DATABASE_URL is not set", () => {});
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

function databaseUrl(): string {
  if (!TEST_DATABASE_URL) throw new Error("OPS_TEST_DATABASE_URL is not set; open the database inside describeDb()");
  assertSafeTestDatabase(TEST_DATABASE_URL);
  return TEST_DATABASE_URL;
}

export type TestDb = Awaited<ReturnType<typeof openTestDb>>;

export async function openTestDb(options: { max?: number; installOps?: boolean } = {}) {
  const url = databaseUrl();
  const schema = `ops_test_${Math.random().toString(36).slice(2, 10)}`;
  const admin = postgres(url, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create schema "${schema}"`);
  await admin.end();

  const clients: postgres.Sql[] = [];
  const open = (max: number) => {
    const client = postgres(url, { max, onnotice: () => {}, connection: { search_path: schema } });
    clients.push(client);
    return { client, ...connect(client) };
  };
  const main = open(options.max ?? 6);
  await migrateApp(main.db);
  if (options.installOps !== false) await install(main.adapter);

  return {
    schema,
    ...main,
    /** A second pool on the same schema: another server instance. */
    instance: (max = 4) => open(max),
    async reset() {
      await main.client.unsafe(
        `truncate event_payments, events${options.installOps === false ? "" : ", ops_journal, ops_outbox, ops_flags, ops_settings"} cascade`,
      );
    },
    async close() {
      await main.client.unsafe(`drop schema "${schema}" cascade`);
      for (const client of clients) await client.end({ timeout: 5 });
    },
  };
}

export const alice = { subject: "alice" };
export const bob = { subject: "bob" };

export const inAnHour = () => new Date(Date.now() + 3_600_000).toISOString();

let counter = 0;
export const key = (label = "k") => `${label}-${Date.now().toString(36)}-${++counter}`;
