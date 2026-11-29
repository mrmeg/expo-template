/**
 * @jest-environment node
 *
 * The database is off without env and connects lazily: building a handle
 * never opens a connection (postgres.js connects on the first query), so these
 * run with no Postgres.
 */
import { closeDatabase, databaseUrl, getDatabase } from "@/server/db/client";

afterEach(() => closeDatabase());

test("DATABASE_URL unset or blank: no database", () => {
  expect(databaseUrl({})).toBeNull();
  expect(databaseUrl({ DATABASE_URL: "  " })).toBeNull();
  expect(getDatabase({})).toBeNull();
});

test("one handle per process, kept on globalThis, rebuilt when the URL changes", () => {
  const env = { DATABASE_URL: " postgres://app@127.0.0.1:1/app " };
  const first = getDatabase(env)!;
  expect(first.url).toBe("postgres://app@127.0.0.1:1/app");
  expect(getDatabase(env)).toBe(first);
  expect((globalThis as Record<symbol, unknown>)[Symbol.for("template.database")]).toBe(first);

  const second = getDatabase({ DATABASE_URL: "postgres://app@127.0.0.1:1/other" })!;
  expect(second).not.toBe(first);
  expect(second.url).toBe("postgres://app@127.0.0.1:1/other");
});
