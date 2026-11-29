/**
 * Feature flags and settings: their SQL, following the conventions in
 * `adapter.ts`, and how a flag is evaluated for one caller.
 *
 * A `percent` flag is on for a caller whose bucket (0 to 99) is below the
 * percent. The bucket is a hash of the flag name and the user id, so it is
 * the same on every server and every release, raising the percent only ever
 * turns callers on, and two flags at the same percent reach different users.
 */
import type { OpsTx } from "./adapter";
import { json } from "./store";
import type { Names } from "./schema";

export type FlagMode = "on" | "off" | "percent" | "users";
export const FLAG_MODES: readonly FlagMode[] = ["on", "off", "percent", "users"];

/** What `runtime.flags.set` takes. A field left out keeps its stored value (0 and none for a new flag). */
export interface FlagSetting {
  readonly mode: FlagMode;
  /** 0 to 100: the share of signed-in users a `percent` flag is on for. */
  readonly percent?: number;
  /** The users a `users` flag is on for. */
  readonly userIds?: readonly string[];
}

export interface Flag {
  readonly name: string;
  readonly mode: FlagMode;
  readonly percent: number;
  readonly userIds: readonly string[];
  readonly updatedAt: string;
}

const FLAG_NAME = /^[a-zA-Z][a-zA-Z0-9_.:-]{0,99}$/;

export function assertFlagName(name: string): void {
  if (typeof name !== "string" || !FLAG_NAME.test(name)) {
    throw new Error(`@mrmeg/ops: flag name "${name}" must be 1 to 100 letters, digits, _ . : or -, starting with a letter`);
  }
}

export function assertFlagSetting(name: string, setting: FlagSetting): void {
  if (!setting || !FLAG_MODES.includes(setting.mode)) {
    throw new Error(`@mrmeg/ops: flag "${name}" needs a mode: ${FLAG_MODES.map((mode) => `"${mode}"`).join(", ")}`);
  }
  if (setting.percent !== undefined && (!Number.isInteger(setting.percent) || setting.percent < 0 || setting.percent > 100)) {
    throw new Error(`@mrmeg/ops: flag "${name}" percent must be a whole number from 0 to 100`);
  }
  if (setting.userIds !== undefined) {
    if (!Array.isArray(setting.userIds) || setting.userIds.some((id) => typeof id !== "string" || !id)) {
      throw new Error(`@mrmeg/ops: flag "${name}" userIds must be a list of user ids`);
    }
  }
}

/** 32-bit FNV-1a over UTF-8, then MurmurHash3's finalizer so every bit of the input reaches the low bits. */
function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    h ^= byte;
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The caller's bucket for a flag, 0 to 99: stable for a flag name and user id. */
export function flagBucket(name: string, subject: string): number {
  return hash32(`${name}\u0000${subject}`) % 100;
}

/** Whether a flag is on for a caller (`subject` null: signed out, which is off for `percent` and `users`). */
export function isFlagOn(flag: Pick<Flag, "name" | "mode" | "percent" | "userIds"> | null, subject: string | null): boolean {
  if (!flag) return false;
  switch (flag.mode) {
    case "on":
      return true;
    case "off":
      return false;
    case "percent":
      return subject !== null && flagBucket(flag.name, subject) < flag.percent;
    case "users":
      return subject !== null && flag.userIds.includes(subject);
  }
}

type Tx = OpsTx<unknown>;

const FLAG_COLUMNS = `name, mode, percent, user_ids::text as user_ids, (extract(epoch from updated_at) * 1000)::float8 as updated_at`;

function toFlag(row: Record<string, unknown>): Flag {
  const ids = typeof row.user_ids === "string" ? (JSON.parse(row.user_ids) as unknown) : row.user_ids;
  return {
    name: String(row.name),
    mode: row.mode as FlagMode,
    percent: Number(row.percent),
    userIds: Array.isArray(ids) ? ids.map(String) : [],
    updatedAt: new Date(Number(row.updated_at)).toISOString(),
  };
}

export async function readFlag(tx: Tx, names: Names, name: string): Promise<Flag | null> {
  const rows = await tx.query(`select ${FLAG_COLUMNS} from ${names.t.flags} where name = $1`, [name]);
  return rows[0] ? toFlag(rows[0]) : null;
}

export async function listFlags(tx: Tx, names: Names): Promise<Flag[]> {
  const rows = await tx.query(`select ${FLAG_COLUMNS} from ${names.t.flags} order by name`);
  return rows.map(toFlag);
}

export async function upsertFlag(tx: Tx, names: Names, name: string, setting: FlagSetting, at: Date): Promise<Flag> {
  const rows = await tx.query(
    `insert into ${names.t.flags} as f (name, mode, percent, user_ids, updated_at)
     values ($1, $2, coalesce($3::int, 0), coalesce($4::text::jsonb, '[]'::jsonb), $5::timestamptz)
     on conflict (name) do update
       set mode = excluded.mode,
           percent = coalesce($3::int, f.percent),
           user_ids = coalesce($4::text::jsonb, f.user_ids),
           updated_at = excluded.updated_at
     returning ${FLAG_COLUMNS}`,
    [name, setting.mode, setting.percent ?? null, json(setting.userIds === undefined ? undefined : [...setting.userIds]), at.toISOString()],
  );
  return toFlag(rows[0]!);
}

export async function readSettings(tx: Tx, names: Names, keys: readonly string[]): Promise<Map<string, unknown>> {
  const rows = await tx.query<{ key: string; value: string }>(
    `select key, value::text as value from ${names.t.settings} where key in (select jsonb_array_elements_text($1::text::jsonb))`,
    [JSON.stringify(keys)],
  );
  return new Map(rows.map((row) => [String(row.key), JSON.parse(row.value) as unknown]));
}

export async function writeSetting(tx: Tx, names: Names, key: string, value: unknown): Promise<void> {
  await tx.query(
    `insert into ${names.t.settings} (key, value) values ($1, $2::text::jsonb)
     on conflict (key) do update set value = excluded.value`,
    [key, JSON.stringify(value)],
  );
}
