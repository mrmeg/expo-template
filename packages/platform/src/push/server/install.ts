import type { OpsAdapter, OpsTx } from "@mrmeg/ops/server";

const names = {
  tokens: "push_tokens",
  preferences: "notification_prefs",
  quietHours: "quiet_hours",
  inbox: "inbox",
} as const;

export interface PlacementOptions {
  schema?: string;
  /** Defaults to platform_. */
  prefix?: string;
}

export function tableNames({ schema, prefix = "platform_" }: PlacementOptions = {}) {
  if (schema !== undefined && !/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) throw new Error("Invalid platform schema");
  if (!/^[a-z_][a-z0-9_]{0,44}$/.test(prefix)) throw new Error("Invalid platform table prefix");
  const qualify = (name: string) => schema ? `"${schema}"."${prefix}${name}"` : `"${prefix}${name}"`;
  return {
    tokens: qualify(names.tokens),
    preferences: qualify(names.preferences),
    quietHours: qualify(names.quietHours),
    inbox: qualify(names.inbox),
  };
}

const owner = "expo-platform";
type Query = OpsTx<unknown>["query"];

async function placementIn(query: Query, placement: PlacementOptions) {
  const [{ schema: currentSchema }] = await query<{ schema: string }>("select current_schema() as schema");
  const effective = { ...placement, schema: placement.schema ?? currentSchema };
  return tableNames(effective);
}

async function inspect(query: Query, tables: string[]) {
  const state = await query<{ name: string; owned: boolean }>(
    `select n.name, coalesce(obj_description(to_regclass(n.name), 'pg_class') = $2, false) as owned
       from jsonb_array_elements_text($1::text::jsonb) as n(name)
      where to_regclass(n.name) is not null`,
    [JSON.stringify(tables), owner],
  );
  return {
    tables: state.filter((row) => row.owned).map((row) => row.name),
    foreign: state.filter((row) => !row.owned).map((row) => row.name),
  };
}

export async function install<Db>(adapter: OpsAdapter<Db>, placement: PlacementOptions = {}) {
  return adapter.transaction("plain", async (tx) => {
    const query: Query = (sql, params) => tx.query(sql, params);
    const tables = await placementIn(query, placement);
    await query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [owner, tables.tokens]);
    const before = await inspect(query, Object.values(tables));
    if (before.foreign.length) throw new Error("Platform table names are already in use");
    if (before.tables.length === Object.keys(tables).length) return { version: 1, applied: [] };
    if (before.tables.length) throw new Error("Platform tables are incomplete");
    await query(`create table ${tables.tokens} (
      id uuid primary key,
      generation uuid not null,
      revision bigint not null,
      token text not null unique,
      provider text not null check (provider in ('expo', 'apns-live-activity', 'apns-widget')),
      platform text not null check (platform in ('ios', 'android')),
      user_id text,
      device_id text not null,
      locale text,
      app_version text,
      updated_at timestamptz not null
    )`);
    await query(`create index on ${tables.tokens} (user_id, provider)`);
    await query(`create table ${tables.preferences} (
      user_id text not null,
      kind text not null,
      enabled boolean not null,
      primary key (user_id, kind)
    )`);
    await query(`create table ${tables.quietHours} (
      user_id text primary key,
      start_time text not null,
      end_time text not null,
      time_zone text not null
    )`);
    await query(`create table ${tables.inbox} (
      id uuid primary key,
      outbox_id uuid not null,
      user_id text not null,
      kind text not null,
      title text not null,
      body text not null,
      data jsonb not null,
      created_at timestamptz not null default now(),
      read_at timestamptz,
      unique (outbox_id, user_id)
    )`);
    await query(`create index on ${tables.inbox} (user_id, created_at desc, id desc)`);
    for (const table of Object.values(tables)) await query(`comment on table ${table} is '${owner}'`);
    return { version: 1, applied: [1] };
  });
}

export async function status<Db>(adapter: OpsAdapter<Db>, placement: PlacementOptions = {}) {
  return adapter.transaction("read", async (tx) => {
    const query: Query = (sql, params) => tx.query(sql, params);
    const names = Object.values(await placementIn(query, placement));
    const state = await inspect(query, names);
    const installed = state.tables.length === names.length;
    return { installed, version: installed ? 1 : 0, latest: 1, pending: installed ? [] : [1], ...state };
  });
}

export async function uninstall<Db>(adapter: OpsAdapter<Db>, placement: PlacementOptions = {}) {
  return adapter.transaction("plain", async (tx) => {
    const query: Query = (sql, params) => tx.query(sql, params);
    const tables = await placementIn(query, placement);
    await query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [owner, tables.tokens]);
    const state = await inspect(query, Object.values(tables));
    for (const table of state.tables) await query(`drop table ${table} restrict`);
    return { dropped: state.tables, skipped: state.foreign };
  });
}
