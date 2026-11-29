/**
 * @jest-environment node
 */

import { install, status, uninstall } from "@mrmeg/ops/server";

import { describeDb, openTestDb, type TestDb } from "./app/harness";

describeDb("ops tables", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await openTestDb({ installOps: false });
  });
  afterAll(() => db.close());

  async function comments(): Promise<{ name: string; comment: string }[]> {
    return [...(await db.client.unsafe(
      `select c.relname as name, obj_description(c.oid, 'pg_class') as comment
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = $1 and c.relkind = 'r' and c.relname like 'ops\\_%' order by c.relname`,
      [db.schema],
    ))] as never;
  }

  async function present(sql: string): Promise<Record<string, boolean>> {
    return [...(await db.client.unsafe(sql))][0] as never;
  }

  describe("install / uninstall", () => {
    test("install creates the prefixed tables in the app's schema, stamped as the package's", async () => {
      expect(await status(db.adapter)).toEqual({ installed: false, version: 0, latest: 2, tables: [] });
      expect(await install(db.adapter)).toEqual({ applied: [1, 2], version: 2 });
      expect(await comments()).toEqual([
        { name: "ops_journal", comment: "mrmeg-ops" },
        { name: "ops_migrations", comment: "mrmeg-ops" },
        { name: "ops_outbox", comment: "mrmeg-ops" },
      ]);
      expect(await status(db.adapter)).toEqual({ installed: true, version: 2, latest: 2, tables: ["ops_migrations", "ops_journal", "ops_outbox"] });
    });

    test("install is safe to repeat, also concurrently", async () => {
      const results = await Promise.all([install(db.adapter), install(db.adapter), install(db.adapter)]);
      expect(results).toEqual([{ applied: [], version: 2 }, { applied: [], version: 2 }, { applied: [], version: 2 }]);
    });

    test("uninstall drops exactly the package's tables", async () => {
      await db.client.unsafe(`create table events_audit (id int)`);
      expect(await uninstall(db.adapter)).toEqual({ dropped: ["ops_outbox", "ops_journal", "ops_migrations"], skipped: [] });
      expect(await comments()).toEqual([]);
      expect(await status(db.adapter)).toMatchObject({ installed: false, tables: [] });
      expect(await present(`select to_regclass('events_audit') is not null as present, to_regclass('events') is not null as app`)).toEqual({ present: true, app: true });
    });

    test("a host table that only shares a name is never adopted or dropped", async () => {
      await db.client.unsafe(`create table ops_journal (id int)`);
      await expect(install(db.adapter)).rejects.toThrow("ops_journal already exists and was not created by this package");
      expect(await status(db.adapter)).toMatchObject({ installed: false });
      expect(await uninstall(db.adapter)).toEqual({ dropped: [], skipped: ["ops_journal"] });
      expect(await present(`select to_regclass('ops_journal') is not null as present`)).toEqual({ present: true });
    });

    test("a second prefix installs alongside", async () => {
      await db.client.unsafe(`drop table ops_journal`);
      expect(await install(db.adapter, { prefix: "billing_ops_" })).toEqual({ applied: [1, 2], version: 2 });
      expect((await status(db.adapter, { prefix: "billing_ops_" })).tables).toEqual(["billing_ops_migrations", "billing_ops_journal", "billing_ops_outbox"]);
      expect((await status(db.adapter)).installed).toBe(false);
      await uninstall(db.adapter, { prefix: "billing_ops_" });
    });
  });
});
