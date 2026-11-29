/**
 * The tables this package owns, following `@mrmeg/expo-analytics`: prefixed
 * names in the app's own schema (wherever `search_path` points), a
 * migrations table of their own, and an ownership stamp (a table comment) so
 * install refuses a host table that merely shares a name and uninstall never
 * drops one.
 *
 * Nothing references a host table: `subject` is the app's user id as text.
 */

export const DEFAULT_PREFIX = "ops_";
export const OWNER_TAG = "mrmeg-ops";

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;
const PREFIX_MAX_LENGTH = 20;

/** Logical table keys, in creation order. Uninstall drops them in reverse. */
export const TABLE_KEYS = ["migrations", "journal", "outbox", "flags", "settings"] as const;
export type TableKey = (typeof TABLE_KEYS)[number];

export interface Names {
  prefix: string;
  /** Quoted names, ready to interpolate. */
  t: Record<TableKey, string>;
  /** Bare names, for catalog lookups. */
  bare: Record<TableKey, string>;
  ix(suffix: string): string;
}

/** The only values this package interpolates into SQL; everything else is a bound parameter. */
export function resolveNames(prefix: string = DEFAULT_PREFIX): Names {
  if (!IDENTIFIER.test(prefix) || prefix.length > PREFIX_MAX_LENGTH) {
    throw new Error(`@mrmeg/ops: invalid table prefix "${prefix}" (lowercase letters, digits, underscores; at most ${PREFIX_MAX_LENGTH})`);
  }
  const bare = {} as Record<TableKey, string>;
  const t = {} as Record<TableKey, string>;
  for (const key of TABLE_KEYS) {
    bare[key] = `${prefix}${key}`;
    t[key] = `"${bare[key]}"`;
  }
  return { prefix, t, bare, ix: (suffix) => `"${prefix}${suffix}_idx"` };
}

export interface Migration {
  version: number;
  name: string;
  up(names: Names): string[];
}

/** Append-only. Never edit a released migration: add the next version. */
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: "init",
    up: ({ t, ix }) => [
      // One row per non-read call: its idempotency key, the caller, the
      // allowlisted result, the stored inverse, and pending confirmations.
      `create table ${t.journal} (
        id uuid primary key,
        operation text not null,
        kind text not null,
        subject text,
        idempotency_key text,
        status text not null check (status in ('pending', 'running', 'done', 'failed', 'declined', 'expired', 'undone')),
        input jsonb not null,
        result jsonb,
        error jsonb,
        inverse jsonb,
        undone_by uuid,
        surface text not null,
        connection_id text,
        caller jsonb not null,
        created_at timestamptz not null,
        updated_at timestamptz not null,
        claimed_at timestamptz,
        expires_at timestamptz
      )`,
      `create unique index ${ix("journal_key")} on ${t.journal} (operation, coalesce(subject, ''), idempotency_key)
        where idempotency_key is not null`,
      `create index ${ix("journal_pending")} on ${t.journal} (subject, created_at) where status = 'pending'`,
      // Effects queued inside a transaction, delivered after commit, at least once.
      `create table ${t.outbox} (
        id uuid primary key,
        effect text not null,
        input jsonb not null,
        status text not null check (status in ('queued', 'delivered', 'dead')),
        attempts integer not null default 0,
        next_attempt_at timestamptz not null,
        last_error text,
        journal_id uuid,
        created_at timestamptz not null,
        delivered_at timestamptz
      )`,
      `create index ${ix("outbox_due")} on ${t.outbox} (next_attempt_at) where status = 'queued'`,
    ],
  },
  {
    version: 2,
    name: "outbox_lease",
    up: ({ t, ix }) => [
      // A delivery claims a row for a lease instead of holding its row lock
      // for the whole delivery; a lease that runs out makes the row claimable again.
      `alter table ${t.outbox} add column claimed_until timestamptz`,
      // For pruning: delivered rows by delivery time, everything else by age.
      `create index ${ix("outbox_delivered")} on ${t.outbox} (delivered_at) where status = 'delivered'`,
      `create index ${ix("journal_created")} on ${t.journal} (created_at)`,
    ],
  },
  {
    version: 3,
    name: "flags_settings",
    up: ({ t }) => [
      // Feature flags, read by handlers through ctx.flags and listed by app.config.
      `create table ${t.flags} (
        name text primary key,
        mode text not null check (mode in ('on', 'off', 'percent', 'users')),
        percent integer not null default 0 check (percent between 0 and 100),
        user_ids jsonb not null default '[]'::jsonb check (jsonb_typeof(user_ids) = 'array'),
        updated_at timestamptz not null
      )`,
      // App-wide settings: minimum_app_version and update_url per platform, and the app's own keys.
      `create table ${t.settings} (
        key text primary key,
        value jsonb not null
      )`,
    ],
  },
];

export const LATEST_VERSION = Math.max(...MIGRATIONS.map((migration) => migration.version));
