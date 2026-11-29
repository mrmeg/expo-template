/**
 * @jest-environment node
 */

import { install, status, uninstall } from "@mrmeg/ops/server";

import { describeDb, openTestDb, type TestDb } from "./app/harness";

const TABLES = ["ops_migrations", "ops_journal", "ops_outbox", "ops_flags", "ops_settings"];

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
      expect(await status(db.adapter)).toEqual({ installed: false, version: 0, latest: 3, tables: [] });
      expect(await install(db.adapter)).toEqual({ applied: [1, 2, 3], version: 3 });
      expect(await comments()).toEqual([
        { name: "ops_flags", comment: "mrmeg-ops" },
        { name: "ops_journal", comment: "mrmeg-ops" },
        { name: "ops_migrations", comment: "mrmeg-ops" },
        { name: "ops_outbox", comment: "mrmeg-ops" },
        { name: "ops_settings", comment: "mrmeg-ops" },
      ]);
      expect(await status(db.adapter)).toEqual({ installed: true, version: 3, latest: 3, tables: TABLES });
    });

    test("install is safe to repeat, also concurrently", async () => {
      const results = await Promise.all([install(db.adapter), install(db.adapter), install(db.adapter)]);
      expect(results).toEqual([{ applied: [], version: 3 }, { applied: [], version: 3 }, { applied: [], version: 3 }]);
    });

    test("an install from 0.1.0 (migrations 1 and 2) gains only the flags and settings tables", async () => {
      await db.client.unsafe(`insert into ops_journal (id, operation, kind, status, input, surface, caller, created_at, updated_at)
        values (gen_random_uuid(), 'events.create', 'create', 'done', '{}', 'app', '{}', now(), now())`);
      await db.client.unsafe(`drop table ops_settings`);
      await db.client.unsafe(`drop table ops_flags`);
      await db.client.unsafe(`delete from ops_migrations where version = 3`);
      expect(await status(db.adapter)).toMatchObject({ installed: true, version: 2, latest: 3 });
      expect(await install(db.adapter)).toEqual({ applied: [3], version: 3 });
      expect(await status(db.adapter)).toEqual({ installed: true, version: 3, latest: 3, tables: TABLES });
      expect(await present(`select count(*) = 1 as kept from ops_journal`)).toEqual({ kept: true });
      expect((await comments()).map((row) => row.comment)).toEqual(TABLES.map(() => "mrmeg-ops"));
    });

    test("the flags table refuses a mode, percent or user list it cannot evaluate", async () => {
      const insert = (columns: string) => db.client.unsafe(`insert into ops_flags (name, mode, percent, user_ids, updated_at) values (${columns}, now())`);
      await expect(insert(`'a', 'sometimes', 0, '[]'`)).rejects.toThrow(/check constraint/);
      await expect(insert(`'b', 'percent', 101, '[]'`)).rejects.toThrow(/check constraint/);
      await expect(insert(`'c', 'users', 0, '{"alice": true}'`)).rejects.toThrow(/check constraint/);
      await db.client.unsafe(`insert into ops_settings (key, value) values ('k', '{"a": 1}')`);
      await expect(db.client.unsafe(`insert into ops_settings (key, value) values ('k', '2')`)).rejects.toThrow(/duplicate key/);
      await db.client.unsafe(`delete from ops_settings`);
    });

    test("uninstall drops exactly the package's tables", async () => {
      await db.client.unsafe(`create table events_audit (id int)`);
      expect(await uninstall(db.adapter)).toEqual({ dropped: [...TABLES].reverse(), skipped: [] });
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

    test("a host table named like a new table blocks the install instead of being adopted", async () => {
      await db.client.unsafe(`drop table ops_journal`);
      await db.client.unsafe(`create table ops_flags (name text)`);
      await expect(install(db.adapter)).rejects.toThrow("ops_flags already exists and was not created by this package");
      expect(await status(db.adapter)).toMatchObject({ installed: false });
      await db.client.unsafe(`drop table ops_flags`);
    });

    test("a second prefix installs alongside", async () => {
      expect(await install(db.adapter, { prefix: "billing_ops_" })).toEqual({ applied: [1, 2, 3], version: 3 });
      expect((await status(db.adapter, { prefix: "billing_ops_" })).tables).toEqual(TABLES.map((name) => name.replace("ops_", "billing_ops_")));
      expect((await status(db.adapter)).installed).toBe(false);
      await uninstall(db.adapter, { prefix: "billing_ops_" });
    });
  });
});
