/**
 * The app's database: a postgres.js pool and a Drizzle instance over it, built
 * from `DATABASE_URL` on first use.
 *
 * Off without env, like auth, billing and media: with `DATABASE_URL` unset or
 * blank, `getDatabase()` returns null and nothing connects. Importing this
 * module never connects or throws.
 *
 * The handle lives on `globalThis`, not in module state: every `app/api/**`
 * route and every loader is exported as its own server bundle with its own
 * copy of this module (docs/server-guide.md, Route Consolidation), and one
 * process should hold one pool.
 */
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

export interface DatabaseHandle {
  /** The URL the pool was built from: a changed `DATABASE_URL` builds a new one. */
  readonly url: string;
  readonly client: postgres.Sql;
  readonly db: Database;
}

type Env = Record<string, string | undefined>;

const HANDLE = Symbol.for("template.database");

type Holder = { [HANDLE]?: DatabaseHandle };

/** `DATABASE_URL`, trimmed, or null when it is unset or blank. */
export function databaseUrl(env: Env = process.env): string | null {
  const url = env.DATABASE_URL?.trim();
  return url ? url : null;
}

/** Pool size from `DATABASE_POOL_MAX` (default 10). */
function poolMax(env: Env): number {
  const value = Number(env.DATABASE_POOL_MAX);
  return Number.isInteger(value) && value > 0 ? value : 10;
}

/** Build a handle for a URL. Tests and scripts use this directly; the app uses `getDatabase()`. */
export function connectDatabase(url: string, options: { max?: number; searchPath?: string } = {}): DatabaseHandle {
  const client = postgres(url, {
    max: options.max ?? 10,
    onnotice: () => {},
    ...(options.searchPath ? { connection: { search_path: options.searchPath } } : {}),
  });
  return { url, client, db: drizzle({ client, schema }) };
}

/** The process's database, or null when `DATABASE_URL` is not set. */
export function getDatabase(env: Env = process.env): DatabaseHandle | null {
  const url = databaseUrl(env);
  if (!url) return null;
  const holder = globalThis as Holder;
  const current = holder[HANDLE];
  if (current && current.url === url) return current;
  if (current) void current.client.end({ timeout: 5 });
  const handle = connectDatabase(url, { max: poolMax(env) });
  holder[HANDLE] = handle;
  return handle;
}

/** Close and forget the process's pool (tests). */
export async function closeDatabase(): Promise<void> {
  const holder = globalThis as Holder;
  const current = holder[HANDLE];
  delete holder[HANDLE];
  if (current) await current.client.end({ timeout: 5 });
}
