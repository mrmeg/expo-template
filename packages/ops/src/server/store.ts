/**
 * SQL for the journal and the outbox. Every function takes a transaction
 * from the adapter and follows the conventions in `adapter.ts`.
 */
import type { OpsTx } from "./adapter";
import type { Names } from "./schema";

export type JournalStatus = "pending" | "running" | "done" | "failed" | "declined" | "expired" | "undone";

export interface StoredInverse {
  operation: string;
  input: unknown;
  guard: { resource: string; id: string; version: number };
}

export interface JournalRow {
  id: string;
  operation: string;
  kind: string;
  subject: string | null;
  idempotencyKey: string | null;
  status: JournalStatus;
  input: unknown;
  result: unknown;
  error: unknown;
  inverse: StoredInverse | null;
  undoneBy: string | null;
  surface: string;
  connectionId: string | null;
  caller: unknown;
  createdAt: number;
  claimedAt: number | null;
  expiresAt: number | null;
}

export interface OutboxRow {
  id: string;
  effect: string;
  input: unknown;
  status: "queued" | "delivered" | "dead";
  attempts: number;
  nextAttemptAt: number;
  lastError: string | null;
  journalId: string | null;
  deliveredAt: number | null;
  /** While set, one delivery owns the row until this time. Cleared when it settles. */
  claimedUntil: number | null;
}

type Tx = OpsTx<unknown>;

/** JSON for a `$n::text::jsonb` parameter; `undefined` is SQL null. */
export function json(value: unknown): string | null {
  return value === undefined ? null : JSON.stringify(value);
}

function parse(text: unknown): unknown {
  return typeof text === "string" ? JSON.parse(text) : (text ?? null);
}

function ms(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

export function iso(date: Date): string {
  return date.toISOString();
}

const JOURNAL_COLUMNS = `id::text as id, operation, kind, subject, idempotency_key, status, input::text as input,
  result::text as result, error::text as error, inverse::text as inverse, undone_by::text as undone_by, surface,
  connection_id, caller::text as caller, (extract(epoch from created_at) * 1000)::float8 as created_at,
  (extract(epoch from claimed_at) * 1000)::float8 as claimed_at, (extract(epoch from expires_at) * 1000)::float8 as expires_at`;

function toJournal(row: Record<string, unknown>): JournalRow {
  return {
    id: String(row.id),
    operation: String(row.operation),
    kind: String(row.kind),
    subject: (row.subject as string | null) ?? null,
    idempotencyKey: (row.idempotency_key as string | null) ?? null,
    status: row.status as JournalStatus,
    input: parse(row.input),
    result: parse(row.result),
    error: parse(row.error),
    inverse: parse(row.inverse) as StoredInverse | null,
    undoneBy: (row.undone_by as string | null) ?? null,
    surface: String(row.surface),
    connectionId: (row.connection_id as string | null) ?? null,
    caller: parse(row.caller),
    createdAt: Number(row.created_at),
    claimedAt: ms(row.claimed_at),
    expiresAt: ms(row.expires_at),
  };
}

export async function findByKey(
  tx: Tx,
  names: Names,
  operation: string,
  subject: string | null,
  key: string,
  options: { lock?: boolean } = {},
): Promise<JournalRow | null> {
  const rows = await tx.query(
    `select ${JOURNAL_COLUMNS} from ${names.t.journal}
      where operation = $1 and coalesce(subject, '') = $2 and idempotency_key = $3${options.lock ? " for update" : ""}`,
    [operation, subject ?? "", key],
  );
  return rows[0] ? toJournal(rows[0]) : null;
}

export async function findById(tx: Tx, names: Names, id: string, options: { lock?: boolean } = {}): Promise<JournalRow | null> {
  const rows = await tx.query(
    `select ${JOURNAL_COLUMNS} from ${names.t.journal} where id = $1::uuid${options.lock ? " for update" : ""}`,
    [id],
  );
  return rows[0] ? toJournal(rows[0]) : null;
}

export interface NewJournalRow {
  id: string;
  operation: string;
  kind: string;
  subject: string | null;
  idempotencyKey: string | null;
  status: JournalStatus;
  input: unknown;
  result?: unknown;
  inverse?: StoredInverse | null;
  surface: string;
  connectionId: string | null;
  caller: unknown;
  at: Date;
  expiresAt?: Date | null;
  claimed?: boolean;
}

/** Insert a journal row. `onConflictDoNothing` returns false when the key is already taken. */
export async function insertJournal(tx: Tx, names: Names, row: NewJournalRow, onConflictDoNothing = false): Promise<boolean> {
  const inserted = await tx.query(
    `insert into ${names.t.journal}
       (id, operation, kind, subject, idempotency_key, status, input, result, inverse, surface, connection_id, caller,
        created_at, updated_at, claimed_at, expires_at)
     values ($1::uuid, $2, $3, $4, $5, $6, $7::text::jsonb, $8::text::jsonb, $9::text::jsonb, $10, $11, $12::text::jsonb,
        $13::timestamptz, $13::timestamptz, $14::timestamptz, $15::timestamptz)
     ${onConflictDoNothing ? "on conflict do nothing" : ""}
     returning id`,
    [
      row.id,
      row.operation,
      row.kind,
      row.subject,
      row.idempotencyKey,
      row.status,
      json(row.input),
      json(row.result),
      json(row.inverse ?? undefined),
      row.surface,
      row.connectionId,
      json(row.caller),
      iso(row.at),
      row.claimed ? iso(row.at) : null,
      row.expiresAt ? iso(row.expiresAt) : null,
    ],
  );
  return inserted.length > 0;
}

export async function updateJournal(
  tx: Tx,
  names: Names,
  id: string,
  change: {
    status: JournalStatus;
    result?: unknown;
    error?: unknown;
    inverse?: StoredInverse | null;
    undoneBy?: string;
    claimed?: boolean;
    at: Date;
  },
): Promise<void> {
  await tx.query(
    `update ${names.t.journal}
        set status = $2,
            result = coalesce($3::text::jsonb, result),
            error = $4::text::jsonb,
            inverse = coalesce($5::text::jsonb, inverse),
            undone_by = coalesce($6::uuid, undone_by),
            claimed_at = case when $7 then $8::timestamptz else claimed_at end,
            updated_at = $8::timestamptz
      where id = $1::uuid`,
    [
      id,
      change.status,
      json(change.result),
      json(change.error),
      json(change.inverse ?? undefined),
      change.undoneBy ?? null,
      change.claimed === true,
      iso(change.at),
    ],
  );
}

export async function listPending(tx: Tx, names: Names, subject: string, at: Date): Promise<JournalRow[]> {
  const rows = await tx.query(
    `select ${JOURNAL_COLUMNS} from ${names.t.journal}
      where subject = $1 and status = 'pending' and (expires_at is null or expires_at > $2::timestamptz)
      order by created_at`,
    [subject, iso(at)],
  );
  return rows.map(toJournal);
}

// --- outbox ---------------------------------------------------------------------

const OUTBOX_COLUMNS = `id::text as id, effect, input::text as input, status, attempts,
  (extract(epoch from next_attempt_at) * 1000)::float8 as next_attempt_at, last_error, journal_id::text as journal_id,
  (extract(epoch from delivered_at) * 1000)::float8 as delivered_at,
  (extract(epoch from claimed_until) * 1000)::float8 as claimed_until`;

function toOutbox(row: Record<string, unknown>): OutboxRow {
  return {
    id: String(row.id),
    effect: String(row.effect),
    input: parse(row.input),
    status: row.status as OutboxRow["status"],
    attempts: Number(row.attempts),
    nextAttemptAt: Number(row.next_attempt_at),
    lastError: (row.last_error as string | null) ?? null,
    journalId: (row.journal_id as string | null) ?? null,
    deliveredAt: ms(row.delivered_at),
    claimedUntil: ms(row.claimed_until),
  };
}

export async function insertOutbox(
  tx: Tx,
  names: Names,
  row: { id: string; effect: string; input: unknown; journalId: string | null; at: Date; nextAttemptAt: Date },
): Promise<void> {
  await tx.query(
    `insert into ${names.t.outbox} (id, effect, input, status, attempts, next_attempt_at, journal_id, created_at)
     values ($1::uuid, $2, $3::text::jsonb, 'queued', 0, to_timestamp($6::double precision / 1000), $5::uuid, $4::timestamptz)`,
    [row.id, row.effect, json(row.input), iso(row.at), row.journalId, row.nextAttemptAt.getTime()],
  );
}

/**
 * Lock one due row, or the given one, for the rest of this (short) claim
 * transaction. Due: queued, its next attempt has come, and no live lease.
 * `skip locked` means a row another instance is claiming right now is
 * invisible here, so two claims never take the same row.
 */
export async function lockDueOutbox(tx: Tx, names: Names, at: Date, id?: string): Promise<OutboxRow | null> {
  const rows = await tx.query(
    `select ${OUTBOX_COLUMNS} from ${names.t.outbox}
      where status = 'queued' and next_attempt_at <= $1::timestamptz
        and (claimed_until is null or claimed_until <= $1::timestamptz) ${id ? "and id = $2::uuid" : ""}
      order by next_attempt_at
      limit 1
      for update skip locked`,
    id ? [iso(at), id] : [iso(at)],
  );
  return rows[0] ? toOutbox(rows[0]) : null;
}

/** Take the lease on a locked row and count the attempt it starts. */
export async function claimOutbox(
  tx: Tx,
  names: Names,
  id: string,
  claim: { attempts: number; claimedUntil: Date; lastError: string | null },
): Promise<void> {
  await tx.query(
    `update ${names.t.outbox} set attempts = $2, claimed_until = $3::timestamptz, last_error = $4 where id = $1::uuid`,
    [id, claim.attempts, iso(claim.claimedUntil), claim.lastError],
  );
}

/**
 * Settle a claimed row and release its lease. Applies only while the row is
 * still queued at the attempt this delivery claimed; false means another
 * delivery claimed it after this one's lease ran out.
 */
export async function settleOutbox(
  tx: Tx,
  names: Names,
  id: string,
  change: { claimedAttempts: number; status: OutboxRow["status"]; lastError: string | null; nextAttemptAt: Date; at: Date },
): Promise<boolean> {
  const rows = await tx.query(
    `update ${names.t.outbox}
        set status = $3, last_error = $4, next_attempt_at = $5::timestamptz, claimed_until = null,
            delivered_at = case when $3 = 'delivered' then $6::timestamptz else delivered_at end
      where id = $1::uuid and attempts = $2 and status = 'queued'
      returning id`,
    [id, change.claimedAttempts, change.status, change.lastError, iso(change.nextAttemptAt), iso(change.at)],
  );
  return rows.length > 0;
}

/** Delete journal rows created before `before`, keeping any still waiting for approval. */
export async function pruneJournal(tx: Tx, names: Names, before: Date, at: Date): Promise<number> {
  const rows = await tx.query<{ n: number }>(
    `with pruned as (
       delete from ${names.t.journal}
        where created_at < $1::timestamptz
          and not (status = 'pending' and expires_at is not null and expires_at > $2::timestamptz)
        returning 1
     )
     select count(*)::int as n from pruned`,
    [iso(before), iso(at)],
  );
  return Number(rows[0]?.n ?? 0);
}

/** Delete delivered rows delivered before `before`, or dead rows created before it. */
export async function pruneOutbox(tx: Tx, names: Names, status: "delivered" | "dead", before: Date): Promise<number> {
  const column = status === "delivered" ? "delivered_at" : "created_at";
  const rows = await tx.query<{ n: number }>(
    `with pruned as (
       delete from ${names.t.outbox} where status = $1 and ${column} < $2::timestamptz returning 1
     )
     select count(*)::int as n from pruned`,
    [status, iso(before)],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function listOutbox(tx: Tx, names: Names): Promise<OutboxRow[]> {
  const rows = await tx.query(`select ${OUTBOX_COLUMNS} from ${names.t.outbox} order by created_at, id`);
  return rows.map(toOutbox);
}
