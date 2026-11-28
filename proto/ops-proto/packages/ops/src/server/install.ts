/**
 * Install, uninstall and status for the tables in `schema.ts`, following
 * `@mrmeg/expo-analytics`'s `install.ts`: one READ COMMITTED transaction
 * under an advisory lock keyed on the prefix, applying only the versions
 * missing from `<prefix>migrations`; ownership proven by a table comment.
 */
import type { OpsAdapter, OpsTx } from "./adapter.ts";
import { LATEST_VERSION, MIGRATIONS, OWNER_TAG, TABLE_KEYS, resolveNames, type Names } from "./schema.ts";

export interface PlacementOptions {
  /** Table name prefix. Default `ops_`. */
  prefix?: string;
}

export interface InstallResult {
  applied: number[];
  version: number;
}

export interface UninstallResult {
  dropped: string[];
  /** Tables with an owned name that this package did not create; left untouched. */
  skipped: string[];
}

export interface InstallStatus {
  installed: boolean;
  version: number;
  latest: number;
  tables: string[];
}

const LOCK_SPACE = 1868852595; // "ops" in a stable int4 namespace

async function lock(tx: OpsTx<unknown>, names: Names): Promise<void> {
  await tx.query("select pg_advisory_xact_lock($1::int, hashtext($2))", [LOCK_SPACE, `mrmeg-ops:${names.prefix}`]);
}

async function tableState(tx: OpsTx<unknown>, names: Names): Promise<{ owned: string[]; foreign: string[] }> {
  const owned: string[] = [];
  const foreign: string[] = [];
  for (const key of TABLE_KEYS) {
    const rows = await tx.query<{ present: boolean; tagged: boolean }>(
      `select to_regclass($1) is not null as present,
              coalesce(obj_description(to_regclass($1), 'pg_class') = $2, false) as tagged`,
      [names.bare[key], OWNER_TAG],
    );
    if (!rows[0]?.present) continue;
    (rows[0].tagged ? owned : foreign).push(names.bare[key]);
  }
  return { owned, foreign };
}

export async function install<Db>(adapter: OpsAdapter<Db>, placement: PlacementOptions = {}): Promise<InstallResult> {
  const names = resolveNames(placement.prefix);
  return adapter.transaction("plain", async (tx) => {
    await lock(tx, names);
    const before = await tableState(tx, names);
    if (before.foreign.length > 0) {
      throw new Error(
        `@mrmeg/ops: ${before.foreign.join(", ")} already exist${before.foreign.length === 1 ? "s" : ""} and ` +
          "was not created by this package. Choose another prefix; nothing was changed.",
      );
    }
    if (!before.owned.includes(names.bare.migrations)) {
      await tx.query(
        `create table ${names.t.migrations} (
          version integer primary key,
          name text not null,
          applied_at timestamptz not null default now()
        )`,
      );
      await tx.query(`comment on table ${names.t.migrations} is '${OWNER_TAG}'`);
    }
    const done = new Set(
      (await tx.query<{ version: number }>(`select version from ${names.t.migrations}`)).map((row) => Number(row.version)),
    );
    const applied: number[] = [];
    for (const migration of MIGRATIONS) {
      if (done.has(migration.version)) continue;
      for (const statement of migration.up(names)) await tx.query(statement);
      await tx.query(`insert into ${names.t.migrations} (version, name) values ($1, $2)`, [migration.version, migration.name]);
      applied.push(migration.version);
    }
    if (applied.length > 0) {
      for (const key of TABLE_KEYS) await tx.query(`comment on table ${names.t[key]} is '${OWNER_TAG}'`);
    }
    return { applied, version: Math.max(0, ...done, ...applied) };
  });
}

export async function uninstall<Db>(
  adapter: OpsAdapter<Db>,
  placement: PlacementOptions = {},
  options: { cascade?: boolean } = {},
): Promise<UninstallResult> {
  const names = resolveNames(placement.prefix);
  return adapter.transaction("plain", async (tx) => {
    await lock(tx, names);
    const state = await tableState(tx, names);
    const present = new Set(state.owned);
    const dropped: string[] = [];
    for (const key of [...TABLE_KEYS].reverse()) {
      if (!present.has(names.bare[key])) continue;
      await tx.query(`drop table ${names.t[key]} ${options.cascade ? "cascade" : "restrict"}`);
      dropped.push(names.bare[key]);
    }
    return { dropped, skipped: state.foreign };
  });
}

export async function status<Db>(adapter: OpsAdapter<Db>, placement: PlacementOptions = {}): Promise<InstallStatus> {
  const names = resolveNames(placement.prefix);
  return adapter.transaction("plain", async (tx) => {
    const { owned } = await tableState(tx, names);
    const versions = owned.includes(names.bare.migrations)
      ? (await tx.query<{ version: number }>(`select version from ${names.t.migrations}`)).map((row) => Number(row.version))
      : [];
    const version = Math.max(0, ...versions);
    return { installed: version > 0, version, latest: LATEST_VERSION, tables: owned };
  });
}
