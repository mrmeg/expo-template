/**
 * SQL for the journal and the outbox. Every function takes a transaction
 * from the adapter and follows the conventions in `adapter.ts`.
 */
import type { OpsTx } from "./adapter.ts";
import type { Names } from "./schema.ts";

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
  (extract(epoch from delivered_at) * 1000)::float8 as delivered_at`;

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
  };
}

export async function insertOutbox(
  tx: Tx,
  names: Names,
  row: { id: string; effect: string; input: unknown; journalId: string | null; at: Date },
): Promise<void> {
  await tx.query(
    `insert into ${names.t.outbox} (id, effect, input, status, attempts, next_attempt_at, journal_id, created_at)
     values ($1::uuid, $2, $3::text::jsonb, 'queued', 0, $4::timestamptz, $5::uuid, $4::timestamptz)`,
    [row.id, row.effect, json(row.input), iso(row.at), row.journalId],
  );
}

/**
 * Claim one due row, or the given one, for the rest of this transaction.
 * `skip locked` means a row another instance is delivering is invisible
 * here, so two instances never deliver the same row at the same time.
 */
export async function claimDue(tx: Tx, names: Names, at: Date, id?: string): Promise<OutboxRow | null> {
  const rows = await tx.query(
    `select ${OUTBOX_COLUMNS} from ${names.t.outbox}
      where status = 'queued' and next_attempt_at <= $1::timestamptz ${id ? "and id = $2::uuid" : ""}
      order by next_attempt_at
      limit 1
      for update skip locked`,
    id ? [iso(at), id] : [iso(at)],
  );
  return rows[0] ? toOutbox(rows[0]) : null;
}

export async function settleOutbox(
  tx: Tx,
  names: Names,
  id: string,
  change: { status: OutboxRow["status"]; attempts: number; lastError: string | null; nextAttemptAt: Date; at: Date },
): Promise<void> {
  await tx.query(
    `update ${names.t.outbox}
        set status = $2, attempts = $3, last_error = $4, next_attempt_at = $5::timestamptz,
            delivered_at = case when $2 = 'delivered' then $6::timestamptz else delivered_at end
      where id = $1::uuid`,
    [id, change.status, change.attempts, change.lastError, iso(change.nextAttemptAt), iso(change.at)],
  );
}

export async function listOutbox(tx: Tx, names: Names): Promise<OutboxRow[]> {
  const rows = await tx.query(`select ${OUTBOX_COLUMNS} from ${names.t.outbox} order by created_at, id`);
  return rows.map(toOutbox);
}
