/**
 * Apply the migrations `drizzle-kit generate` wrote under `drizzle/`, in the
 * connection's own schema.
 *
 * Drizzle's bundled migrator keeps its journal in a separate `drizzle` schema
 * and runs `CREATE SCHEMA IF NOT EXISTS` first, which needs CREATE on the whole
 * database. On a shared Postgres an app has one schema and one login role
 * (docs/server-guide.md, Database), so this keeps the same journal table,
 * `__drizzle_migrations` (id, hash, created_at), in `current_schema()` and
 * needs nothing beyond that schema. Pending migrations run in one transaction
 * under an advisory lock, so two processes migrating at once apply each one
 * once.
 *
 * Scripts and tests only (it reads files): `bun run db:migrate`, and the
 * database suites' harness. Never imported by a route.
 */
import path from "node:path";

import { readMigrationFiles } from "drizzle-orm/migrator";
import type postgres from "postgres";

export const MIGRATIONS_FOLDER = path.resolve(__dirname, "../../drizzle");
const JOURNAL_TABLE = "__drizzle_migrations";

export interface MigrateResult {
  /** The schema the tables and the journal live in. */
  schema: string;
  /** Migrations applied by this run, by tag order. */
  applied: number;
  /** Migrations already recorded before this run. */
  skipped: number;
}

export async function migrate(client: postgres.Sql, options: { migrationsFolder?: string } = {}): Promise<MigrateResult> {
  const migrations = readMigrationFiles({ migrationsFolder: options.migrationsFolder ?? MIGRATIONS_FOLDER });
  return client.begin(async (tx) => {
    const [{ schema }] = (await tx`select current_schema() as schema`) as unknown as [{ schema: string | null }];
    if (!schema) {
      throw new Error("The connection has no current schema: set the login role's search_path to the app's schema.");
    }
    // Keyed on the schema, so the suites' throwaway schemas never wait on each other.
    await tx`select pg_advisory_xact_lock(hashtext(${`template.migrate:${schema}`}))`;
    await tx.unsafe(
      `create table if not exists "${JOURNAL_TABLE}" (id serial primary key, hash text not null, created_at bigint)`,
    );
    const done = new Set(
      ((await tx.unsafe(`select hash from "${JOURNAL_TABLE}"`)) as unknown as { hash: string }[]).map((row) => row.hash),
    );
    let applied = 0;
    for (const migration of migrations) {
      if (done.has(migration.hash)) continue;
      for (const statement of migration.sql) {
        if (statement.trim()) await tx.unsafe(statement);
      }
      await tx.unsafe(`insert into "${JOURNAL_TABLE}" (hash, created_at) values ($1, $2)`, [
        migration.hash,
        migration.folderMillis,
      ]);
      applied += 1;
    }
    return { schema, applied, skipped: migrations.length - applied };
  }) as Promise<MigrateResult>;
}
