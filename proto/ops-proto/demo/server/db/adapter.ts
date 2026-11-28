/**
 * The Drizzle + postgres-js adapter for `@mrmeg/ops`. Lives in the app, so
 * the package never imports a driver.
 */
import { sql, type SQL } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import type { OpsAdapter, SqlParam, TxMode } from "@mrmeg/ops/server";

import * as schema from "./schema.ts";

export type Database = PostgresJsDatabase<typeof schema>;
/** The Drizzle transaction handed to handlers as `ctx.db`. */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const MODES = {
  read: { isolationLevel: "repeatable read", accessMode: "read only" },
  write: { isolationLevel: "serializable" },
  plain: { isolationLevel: "read committed" },
} as const satisfies Record<TxMode, object>;

/**
 * The package writes `$1`-style SQL; Drizzle's `execute` takes an `SQL`
 * object. Split on the placeholders and bind each one as a parameter.
 */
export function toSql(text: string, params: readonly SqlParam[] = []): SQL {
  const parts = text.split(/\$(\d+)/);
  const chunks: SQL[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      if (parts[i]) chunks.push(sql.raw(parts[i]!));
    } else {
      chunks.push(sql`${params[Number(parts[i]) - 1] ?? null}`);
    }
  }
  return sql.join(chunks);
}

export function drizzleAdapter(db: Database): OpsAdapter<Tx> {
  return {
    transaction(mode, fn) {
      return db.transaction(
        (tx) =>
          fn({
            db: tx,
            query: async <Row,>(text: string, params?: readonly SqlParam[]) =>
              Array.from(await tx.execute(toSql(text, params))) as Row[],
          }),
        MODES[mode],
      );
    },
  };
}

export function connect(client: postgres.Sql): { db: Database; adapter: OpsAdapter<Tx> } {
  const db = drizzle({ client, schema });
  return { db, adapter: drizzleAdapter(db) };
}

export async function migrateDemo(db: Database): Promise<void> {
  for (const statement of schema.DEMO_DDL) await db.execute(sql.raw(statement));
}
