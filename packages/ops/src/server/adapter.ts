/**
 * The one database seam. The package imports no driver: the app supplies an
 * adapter that opens transactions and runs the package's own SQL on them.
 *
 * Conventions every query in this package follows, so any driver behaves the same:
 * - Positional parameters (`$1`, `$2`, ...), never inside a string literal.
 * - Parameters are strings, numbers, booleans or null. JSON travels as a
 *   string cast `$n::text::jsonb`; times travel as ISO strings cast
 *   `$n::timestamptz`. (Drizzle swaps postgres-js's Date and JSON
 *   serializers for pass-throughs, so a raw `Date` or object would break.)
 * - Results come back as text or numbers: JSON is selected `::text` and
 *   parsed here, times as epoch milliseconds.
 */

export type SqlParam = string | number | boolean | null;

/**
 * - `read`: REPEATABLE READ READ ONLY, a consistent snapshot. Never retried.
 * - `write`: SERIALIZABLE. The runtime retries the whole transaction on 40001/40P01.
 * - `plain`: READ COMMITTED, for the package's bookkeeping (install, outbox claims, action journal rows).
 */
export type TxMode = "read" | "write" | "plain";

export interface OpsTx<Db> {
  /** The app's own transaction handle, handed to handlers as `ctx.db`. */
  readonly db: Db;
  /** Run package SQL on the same transaction. */
  query<Row = Record<string, unknown>>(text: string, params?: readonly SqlParam[]): Promise<Row[]>;
}

export interface OpsAdapter<Db> {
  /** Run `fn` in one transaction of the given mode; commit when it resolves, roll back when it throws. */
  transaction<T>(mode: TxMode, fn: (tx: OpsTx<Db>) => Promise<T>): Promise<T>;
}
