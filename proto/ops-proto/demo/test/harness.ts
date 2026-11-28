/**
 * Real-Postgres harness for the demo suites (after FieldNest's
 * `test/db/harness.ts` and expo-analytics' `dbHarness.ts`).
 *
 * - Runs against the scratch cluster `scripts/pg.sh up` starts. There is no
 *   skip: an unreachable database fails the suite, so a pass count means
 *   Postgres ran.
 * - Refuses anything but 127.0.0.1:54471 with "test" in the database name.
 * - Each `openTestDb()` gets its own schema (via `search_path`), dropped on close.
 */
import postgres from "postgres";

import { install } from "@mrmeg/ops/server";

import { connect, migrateDemo } from "../server/db/adapter.ts";

export const TEST_DATABASE_URL = process.env.OPS_TEST_DATABASE_URL ?? "postgres://ops@127.0.0.1:54471/ops_test";

export function assertSafeTestDatabase(url: string): void {
  const parsed = new URL(url);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (parsed.hostname !== "127.0.0.1" || parsed.port !== "54471" || !/test/i.test(database)) {
    throw new Error(`Refusing ${parsed.hostname}:${parsed.port}/${database}: tests run only against the scratch cluster on 127.0.0.1:54471`);
  }
}

assertSafeTestDatabase(TEST_DATABASE_URL);

export type TestDb = Awaited<ReturnType<typeof openTestDb>>;

export async function openTestDb(options: { max?: number; installOps?: boolean } = {}) {
  const schema = `t_${Math.random().toString(36).slice(2, 10)}`;
  const admin = postgres(TEST_DATABASE_URL, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create schema "${schema}"`);
  await admin.end();

  const clients: postgres.Sql[] = [];
  const open = (max: number) => {
    const client = postgres(TEST_DATABASE_URL, { max, onnotice: () => {}, connection: { search_path: schema } });
    clients.push(client);
    return { client, ...connect(client) };
  };
  const main = open(options.max ?? 6);
  await migrateDemo(main.db);
  if (options.installOps !== false) await install(main.adapter);

  return {
    schema,
    ...main,
    /** A second pool on the same schema: another server instance. */
    instance: (max = 4) => open(max),
    async reset() {
      await main.client.unsafe(`truncate event_payments, events${options.installOps === false ? "" : ", ops_journal, ops_outbox"} cascade`);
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
