/**
 * The fixture app's database: Drizzle over postgres.js, wrapped with the
 * package's `fromDrizzle`. The app owns the driver; the package imports none.
 */
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import { fromDrizzle, type DrizzleTx, type OpsAdapter } from "@mrmeg/ops/server";

import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;
/** The Drizzle transaction handed to handlers as `ctx.db`. */
export type Tx = DrizzleTx<Database>;

export function connect(client: postgres.Sql): { db: Database; adapter: OpsAdapter<Tx> } {
  const db = drizzle({ client, schema });
  return { db, adapter: fromDrizzle(db, { sql }) };
}

export async function migrateApp(db: Database): Promise<void> {
  for (const statement of schema.APP_DDL) await db.execute(sql.raw(statement));
}
