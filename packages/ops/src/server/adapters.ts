/**
 * Adapters for the two ways an app usually reaches Postgres, without the
 * package importing either: `fromDrizzle(db, { sql })` takes Drizzle's own
 * `sql` tag from the caller, and `fromBunSql(sql)` takes a `Bun.SQL` client.
 *
 * Both run the package's SQL as the conventions in `adapter.ts` require: `$n`
 * placeholders bound as parameters, dates as ISO strings, JSON as text. That
 * matters for Drizzle, which replaces postgres.js's Date and JSON serializers
 * with pass-throughs, so a raw `Date` or object parameter would break.
 */
import type { OpsAdapter, OpsTx, SqlParam, TxMode } from "./adapter";

// --- Drizzle ------------------------------------------------------------------------

const DRIZZLE_MODES = {
  read: { isolationLevel: "repeatable read", accessMode: "read only" },
  write: { isolationLevel: "serializable" },
  plain: { isolationLevel: "read committed" },
} as const satisfies Record<TxMode, object>;

/** The parts of Drizzle's `sql` tag the adapter uses. Pass `sql` from `drizzle-orm`. */
export interface DrizzleSqlTag<Query> {
  (strings: TemplateStringsArray, ...params: SqlParam[]): Query;
  raw(text: string): Query;
  join(chunks: Query[]): Query;
}

/** The transaction handle a Drizzle database's `transaction()` passes its callback: what handlers get as `ctx.db`. */
export type DrizzleTx<Database> = Database extends {
  transaction(fn: (tx: infer Tx) => Promise<any>, ...rest: any[]): Promise<any>;
}
  ? Tx
  : never;

interface DrizzleExecutor<Query> {
  execute(query: Query): PromiseLike<unknown>;
}

/** One parameter as a tagged-template call, so Drizzle binds it like `sql\`${value}\``. */
function bound<Query>(sql: DrizzleSqlTag<Query>, value: SqlParam): Query {
  const strings = Object.assign(["", ""], { raw: ["", ""] }) as unknown as TemplateStringsArray;
  return sql(strings, value);
}

/**
 * The package writes `$1`-style SQL; Drizzle's `execute` takes an `SQL`
 * object. Split on the placeholders and bind each one as a parameter.
 */
function toDrizzleSql<Query>(sql: DrizzleSqlTag<Query>, text: string, params: readonly SqlParam[] = []): Query {
  const parts = text.split(/\$(\d+)/);
  const chunks: Query[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      if (parts[i]) chunks.push(sql.raw(parts[i]!));
    } else {
      chunks.push(bound(sql, params[Number(parts[i]) - 1] ?? null));
    }
  }
  return sql.join(chunks);
}

/** postgres.js and Bun return an array of rows; node-postgres returns `{ rows }`. */
function rowsOf<Row>(result: unknown): Row[] {
  if (Array.isArray(result)) return Array.from(result) as Row[];
  const rows = (result as { rows?: unknown } | null)?.rows;
  return (Array.isArray(rows) ? rows : []) as Row[];
}

/**
 * An adapter over a Drizzle Postgres database (postgres.js, node-postgres or
 * Bun SQL underneath). Handlers get Drizzle's transaction as `ctx.db`.
 *
 *   const adapter = fromDrizzle(db, { sql }); // `sql`: the tag Drizzle exports
 */
export function fromDrizzle<Database extends { transaction(fn: (tx: any) => Promise<any>, config?: any): Promise<any> }, Query>(
  db: Database,
  options: { sql: DrizzleSqlTag<Query> },
): OpsAdapter<DrizzleTx<Database>> {
  const { sql } = options;
  const adapter: OpsAdapter<DrizzleTx<Database>> = {
    transaction(mode, fn) {
      return db.transaction(
        (tx: DrizzleTx<Database>) =>
          fn({
            db: tx,
            query: async <Row>(text: string, params?: readonly SqlParam[]) =>
              rowsOf<Row>(await (tx as unknown as DrizzleExecutor<Query>).execute(toDrizzleSql(sql, text, params))),
          }),
        DRIZZLE_MODES[mode],
      );
    },
  };
  return adapter;
}

// --- Bun SQL ----------------------------------------------------------------------------

const BUN_MODES: Record<TxMode, string> = {
  read: "isolation level repeatable read read only",
  write: "isolation level serializable",
  plain: "isolation level read committed",
};

/** The part of a `Bun.SQL` transaction the adapter uses. */
export interface BunSqlTransaction {
  unsafe(query: string, values?: any[]): PromiseLike<unknown>;
}

/** The part of a `Bun.SQL` client the adapter uses: `sql.begin(options, fn)`. */
export interface BunSqlClient<Tx extends BunSqlTransaction> {
  begin(options: string, fn: (tx: Tx) => Promise<any>): PromiseLike<unknown>;
}

/**
 * An adapter over a `Bun.SQL` client (`import { SQL } from "bun"`). Handlers
 * get Bun's transaction as `ctx.db`, a tagged template bound to the same
 * connection: `await ctx.db\`select ...\``.
 */
export function fromBunSql<Tx extends BunSqlTransaction>(sql: BunSqlClient<Tx>): OpsAdapter<Tx> {
  const adapter: OpsAdapter<Tx> = {
    async transaction<T>(mode: TxMode, fn: (tx: OpsTx<Tx>) => Promise<T>): Promise<T> {
      const result = await sql.begin(BUN_MODES[mode], (tx: Tx) =>
        fn({
          db: tx,
          query: async <Row>(text: string, params?: readonly SqlParam[]) => rowsOf<Row>(await tx.unsafe(text, params ? [...params] : [])),
        }),
      );
      return result as T;
    },
  };
  return adapter;
}
