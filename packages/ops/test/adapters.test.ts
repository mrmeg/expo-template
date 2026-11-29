/**
 * @jest-environment node
 *
 * The adapters' translation, without a database: the transaction options each
 * mode asks for, and how package SQL reaches the driver. The database suites
 * run every operation through `fromDrizzle` against real Postgres; `fromBunSql`
 * runs against it in the consumer smoke, under Bun.
 */
import { fromBunSql, fromDrizzle } from "../src/server/index";

/** A stand-in for Drizzle's `sql` tag that records what the adapter built. */
type Chunk = { raw: string } | { param: unknown } | { join: Chunk[] };
function fakeSql() {
  const tag = (strings: TemplateStringsArray, ...params: unknown[]): Chunk => {
    expect([...strings, ...strings.raw]).toEqual(["", "", "", ""]);
    return { param: params[0] };
  };
  return Object.assign(tag, { raw: (text: string): Chunk => ({ raw: text }), join: (chunks: Chunk[]): Chunk => ({ join: chunks }) });
}

describe("fromDrizzle", () => {
  test("binds each $n as a parameter, in each mode's isolation", async () => {
    const executed: Chunk[] = [];
    const configs: unknown[] = [];
    const tx = { execute: async (query: Chunk) => (executed.push(query), [{ n: 1 }]) };
    const db = { transaction: async <T,>(fn: (t: typeof tx) => Promise<T>, config?: unknown) => (configs.push(config), fn(tx)) };
    const adapter = fromDrizzle(db, { sql: fakeSql() });

    const rows = await adapter.transaction("write", (t) => t.query("select $1::int as n where $2 = $1", [1, "x"]));
    expect(rows).toEqual([{ n: 1 }]);
    expect(executed[0]).toEqual({
      join: [{ raw: "select " }, { param: 1 }, { raw: "::int as n where " }, { param: "x" }, { raw: " = " }, { param: 1 }],
    });
    await adapter.transaction("read", async (t) => expect(t.db).toBe(tx));
    await adapter.transaction("plain", async () => {});
    expect(configs).toEqual([
      { isolationLevel: "serializable" },
      { isolationLevel: "repeatable read", accessMode: "read only" },
      { isolationLevel: "read committed" },
    ]);
  });

  test("reads node-postgres results from .rows", async () => {
    const tx = { execute: async () => ({ rows: [{ id: "a" }], rowCount: 1 }) };
    const db = { transaction: async <T,>(fn: (t: typeof tx) => Promise<T>) => fn(tx) };
    const adapter = fromDrizzle(db, { sql: fakeSql() });
    expect(await adapter.transaction("plain", (t) => t.query("select 'a' as id"))).toEqual([{ id: "a" }]);
  });
});

describe("fromBunSql", () => {
  test("opens each mode with Bun's begin options and passes parameters through unsafe", async () => {
    const begun: string[] = [];
    const calls: unknown[][] = [];
    const tx = { unsafe: async (text: string, values?: unknown[]) => (calls.push([text, values]), [{ ok: true }]) };
    const sql = { begin: async (options: string, fn: (t: typeof tx) => Promise<unknown>) => (begun.push(options), fn(tx)) };
    const adapter = fromBunSql(sql);

    expect(await adapter.transaction("write", (t) => t.query("select $1", ["a"]))).toEqual([{ ok: true }]);
    await adapter.transaction("read", async (t) => expect(t.db).toBe(tx));
    await adapter.transaction("plain", (t) => t.query("select 1"));
    expect(begun).toEqual(["isolation level serializable", "isolation level repeatable read read only", "isolation level read committed"]);
    expect(calls).toEqual([
      ["select $1", ["a"]],
      ["select 1", []],
    ]);
  });
});
