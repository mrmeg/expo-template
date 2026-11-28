/**
 * The operation runtime.
 *
 * - A read runs in a REPEATABLE READ READ ONLY transaction; it is never retried.
 * - Every other kind runs in a SERIALIZABLE transaction, retried from scratch
 *   on 40001/40P01 (FieldNest's approach); exhaustion is the refusal `busy`.
 *   The journal row, the queued effects and the handler's writes commit together.
 * - An action runs with no transaction. It may call outside services and run
 *   transactional operations with `ctx.run`. It is not retried; its journal
 *   row (written in its own short transactions) still replays its result.
 * - Identity is resolved by the caller (the transport) before anything opens.
 * - A handler must not run another operation: an AsyncLocalStorage scope
 *   detects it and throws (a nested call would take a second connection and
 *   can deadlock against the outer transaction's locks).
 * - Every result is parsed through the contract's output schema inside the
 *   transaction: a bad result rolls back, and the stored result is already
 *   allowlisted.
 */
import { AsyncLocalStorage } from "node:async_hooks";

import type * as z from "zod";

import {
  allowsSurface,
  isContract,
  isKnownCode,
  refusalMessage,
  type AnyContract,
  type CodesOf,
  type InputOf,
  type OutputOf,
  type ParsedInputOf,
  type Surface,
} from "../contract.ts";
import { OpError, isOpError, type HandlerBuiltinCode } from "../errors.ts";
import { AWAITING_CONFIRMATION_MESSAGE, IDEMPOTENCY_KEY, type PendingConfirmation } from "../wire.ts";
import type { OpsAdapter, OpsTx } from "./adapter.ts";
import { pgErrorCode, runWithRetry, type RetryOptions } from "./retry.ts";
import { resolveNames, type Names } from "./schema.ts";
import * as store from "./store.ts";

// --- public types ----------------------------------------------------------------

/** The package needs only a stable subject; the app's identity type may carry more. */
export interface OpsIdentity {
  readonly subject: string;
}

export interface Caller {
  readonly surface: Surface;
  /** The assistant connection, widget instance or device the call came through. */
  readonly connectionId?: string;
  readonly appVersion?: string;
  readonly platform?: string;
}

export const APP_CALLER: Caller = Object.freeze({ surface: "app" });

export interface Logger {
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
}

export const consoleLogger: Logger = {
  info: () => {},
  warn: (message, fields) => console.warn(`[ops] ${message}`, fields ?? {}),
  error: (message, fields) => console.error(`[ops] ${message}`, fields ?? {}),
};

function childLogger(parent: Logger, base: Record<string, unknown>): Logger {
  return {
    info: (message, fields) => parent.info(message, { ...base, ...fields }),
    warn: (message, fields) => parent.warn(message, { ...base, ...fields }),
    error: (message, fields) => parent.error(message, { ...base, ...fields }),
  };
}

/** A version check: the inverse runs only while `resource`/`id` is still at `version`. */
export interface Guard {
  readonly resource: string;
  readonly id: string;
  readonly version: number;
}

export interface Inverse {
  readonly operation: AnyContract;
  readonly input: unknown;
  readonly guard: Guard;
}

/** Typed constructor for an inverse: the input is checked against the inverse operation's contract. */
export function inverse<C extends AnyContract>(operation: C, input: InputOf<C>, guard: Guard): Inverse {
  return { operation, input, guard };
}

export interface EffectMeta {
  /** The outbox row id: stable across retries, pass it to the provider as its idempotency key. */
  readonly id: string;
  readonly attempt: number;
}

export interface Effect<I extends z.ZodType = z.ZodType> {
  readonly name: string;
  readonly input: I;
  readonly handler: (input: z.output<I>, meta: EffectMeta) => Promise<void>;
  /** Deliveries before the row is marked dead. */
  readonly maxAttempts?: number;
  readonly "~ops": "effect";
}

export function defineEffect<I extends z.ZodType>(def: {
  name: string;
  input: I;
  handler: (input: z.output<I>, meta: EffectMeta) => Promise<void>;
  maxAttempts?: number;
}): Effect<I> {
  if (!def.name?.trim()) throw new Error("@mrmeg/ops: an effect needs a name");
  return Object.freeze({ ...def, "~ops": "effect" as const });
}

export interface Effects {
  /** Queue an effect in this transaction; it is delivered after commit, at least once. Returns the outbox row id. */
  enqueue<I extends z.ZodType>(effect: Effect<I>, input: z.input<I>): string;
}

type IdentityFor<C, Id> = C extends { readonly access: "user" } ? Id : Id | null;

/** The codes a handler may refuse with: the contract's own plus a few built-ins. */
export type HandlerRefusal<C> = CodesOf<C> | HandlerBuiltinCode;

export interface OpContext<C extends AnyContract, Db, Id> {
  readonly db: Db;
  readonly identity: IdentityFor<C, Id>;
  readonly caller: Caller;
  /** The time of the call, fixed for its whole run. */
  now(): Date;
  readonly log: Logger;
  readonly effects: Effects;
  /** Null for a read (reads are not journaled). */
  readonly journalId: string | null;
  /** Build a refusal to throw: `throw ctx.refuse("sold_out")`. Only declared codes type-check. */
  refuse(code: HandlerRefusal<C>, details?: unknown): OpError<HandlerRefusal<C>>;
}

export interface ActionContext<C extends AnyContract, Id> {
  readonly identity: IdentityFor<C, Id>;
  readonly caller: Caller;
  now(): Date;
  readonly log: Logger;
  readonly journalId: string;
  /** The caller's idempotency key, for the outside service. Null when the call had none. */
  readonly idempotencyKey: string | null;
  refuse(code: HandlerRefusal<C>, details?: unknown): OpError<HandlerRefusal<C>>;
  /** Run a transactional operation (never another action) in its own transaction, as the same caller. */
  run<O extends AnyContract>(
    operation: O extends { readonly action: true } ? never : O,
    input: InputOf<O>,
  ): Promise<OutputOf<O>>;
}

export type HandlerResult<C extends AnyContract> = C extends { readonly undoable: true }
  ? { result: z.input<C["output"]>; inverse: Inverse }
  : z.input<C["output"]>;

export type Handler<C extends AnyContract, Db, Id> = C extends { readonly action: true }
  ? (input: ParsedInputOf<C>, ctx: ActionContext<C, Id>) => Promise<HandlerResult<C>>
  : (input: ParsedInputOf<C>, ctx: OpContext<C, Db, Id>) => Promise<HandlerResult<C>>;

export interface Implementation<C extends AnyContract = AnyContract, Db = unknown, Id = unknown> {
  readonly contract: C;
  readonly handler: Handler<C, Db, Id>;
  readonly "~ops": "implementation";
}

export type Outcome<T = unknown> =
  | { readonly status: "done"; readonly data: T; readonly journalId: string | null; readonly replayed: boolean }
  | { readonly status: "awaiting_confirmation"; readonly journalId: string; readonly message: string };

export interface CallOptions<Id> {
  /** Resolved before the call (never inside the transaction). Null for an anonymous caller. */
  identity: Id | null;
  caller?: Caller;
  idempotencyKey?: string | null;
}

export interface SweepResult {
  delivered: number;
  retried: number;
  dead: number;
}

export interface RuntimeOptions<Db, Id> {
  adapter: OpsAdapter<Db>;
  operations: readonly Implementation<any, Db, Id>[];
  effects?: readonly Effect<any>[];
  /** Current version of a resource, for undo guards: `{ events: (db, id) => ... }`. Null when it is gone. */
  versions?: { readonly [resource: string]: (db: Db, id: string) => Promise<number | null> };
  prefix?: string;
  logger?: Logger;
  now?: () => Date;
  retry?: RetryOptions;
  outbox?: {
    /** Default deliveries before dead, for effects that set none. Default 8. */
    maxAttempts?: number;
    /** Delay before the next delivery after `attempt` failures. Default exponential from 1s, capped at 1h. */
    backoffMs?: (attempt: number) => number;
    /** Deliver queued effects in-process right after commit. Default true. */
    deliverAfterCommit?: boolean;
  };
  /** How long a call waits for approval. Default 24 hours. */
  pendingTtlMs?: number;
  /** A running action older than this may be taken over by a repeat of its key. Default 5 minutes. */
  actionLeaseMs?: number;
}

export interface Runtime<Db = unknown, Id extends OpsIdentity = OpsIdentity> {
  readonly contracts: readonly AnyContract[];
  get(name: string): AnyContract | undefined;
  call<C extends AnyContract>(contract: C, input: InputOf<C>, options: CallOptions<Id>): Promise<Outcome<OutputOf<C>>>;
  /** For transports: untyped input, unknown and internal names are `not_found`. */
  callByName(name: string, input: unknown, options: CallOptions<Id>): Promise<Outcome>;
  undo(journalId: string, options: CallOptions<Id>): Promise<Outcome>;
  approve(journalId: string, options: CallOptions<Id>): Promise<Outcome>;
  decline(journalId: string, options: CallOptions<Id>): Promise<void>;
  pending(options: CallOptions<Id>): Promise<PendingConfirmation[]>;
  /** Deliver due outbox rows; call on a timer. */
  sweep(options?: { limit?: number }): Promise<SweepResult>;
  /** Resolves once in-process deliveries started so far have settled. */
  idle(): Promise<void>;
  /** For `@mrmeg/ops/testing`. */
  readonly "~internals": { adapter: OpsAdapter<Db>; names: Names; logger: Logger };
}

// --- the per-app factory ------------------------------------------------------------

/**
 * Bind the app's transaction type and identity type once:
 *
 *   export const { implement, createRuntime } = opsFor<Tx, AppIdentity>();
 *
 * (A top-level `implement` cannot infer `Db` from a handler, so it lives here.)
 */
export function opsFor<Db, Id extends OpsIdentity = OpsIdentity>() {
  return {
    implement<C extends AnyContract>(contract: C, handler: Handler<C, Db, Id>): Implementation<C, Db, Id> {
      if (!isContract(contract)) throw new Error("@mrmeg/ops: implement() takes a contract from defineOperation()");
      return Object.freeze({ contract, handler, "~ops": "implementation" as const });
    },
    createRuntime(options: RuntimeOptions<Db, Id>): Runtime<Db, Id> {
      return new OpsRuntime<Db, Id>(options);
    },
  };
}

// --- internals -------------------------------------------------------------------------

type Scope = { kind: "handler" } | { kind: "action" };
const scope = new AsyncLocalStorage<Scope>();

function assertOutside(api: string): void {
  const current = scope.getStore();
  if (current?.kind === "handler") {
    throw new Error(
      `Nested operation: a handler called ${api}. A handler must not run another operation; share logic through plain functions taking ctx.`,
    );
  }
  if (current?.kind === "action") {
    throw new Error(`Inside an action, run operations with ctx.run(operation, input), not ${api}.`);
  }
}

type AnyHandler = (input: unknown, ctx: unknown) => Promise<unknown>;

interface CallState<Id> {
  contract: AnyContract;
  identity: Id | null;
  subject: string | null;
  caller: Caller;
  key: string | null;
  at: Date;
  journalId: string;
  log: Logger;
  /** Set when an action runs the operation: skip surface and confirmation checks. */
  sub: boolean;
}

interface QueuedEffect {
  id: string;
  effect: string;
  input: unknown;
}

class OutputMismatch extends Error {
  constructor(
    readonly operation: string,
    readonly issues: unknown,
  ) {
    super(`${operation} returned a result that does not match its output schema`);
    this.name = "OutputMismatch";
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A refusal that retrying the same call cannot change: the contract's own codes, forbidden, invalid_input. */
function isPermanentRefusal(contract: AnyContract, code: string): boolean {
  return code === "forbidden" || code === "invalid_input" || Object.prototype.hasOwnProperty.call(contract.errors ?? {}, code);
}

function stableJson(value: unknown): string {
  const normalized = value === undefined ? null : JSON.parse(JSON.stringify(value));
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.keys(v as object)
              .sort()
              .map((k) => [k, sort((v as Record<string, unknown>)[k])]),
          )
        : v;
  return JSON.stringify(sort(normalized));
}

function describeError(error: unknown): Record<string, unknown> {
  if (error instanceof OutputMismatch) return { name: error.name, message: error.message, issues: error.issues };
  if (error instanceof Error) return { name: error.name, message: error.message, stack: error.stack };
  return { value: String(error) };
}

class OpsRuntime<Db, Id extends OpsIdentity> implements Runtime<Db, Id> {
  readonly contracts: readonly AnyContract[];
  readonly "~internals": { adapter: OpsAdapter<Db>; names: Names; logger: Logger };

  private readonly adapter: OpsAdapter<Db>;
  private readonly names: Names;
  private readonly logger: Logger;
  private readonly impls = new Map<string, Implementation<AnyContract, Db, Id>>();
  private readonly effects = new Map<string, Effect>();
  private readonly versions: NonNullable<RuntimeOptions<Db, Id>["versions"]>;
  private readonly now: () => Date;
  private readonly retry: RetryOptions;
  private readonly outboxMaxAttempts: number;
  private readonly backoffMs: (attempt: number) => number;
  private readonly deliverAfterCommit: boolean;
  private readonly pendingTtlMs: number;
  private readonly actionLeaseMs: number;
  private readonly inflight = new Set<Promise<void>>();

  constructor(options: RuntimeOptions<Db, Id>) {
    this.adapter = options.adapter;
    this.names = resolveNames(options.prefix);
    this.logger = options.logger ?? consoleLogger;
    for (const impl of options.operations) {
      const name = impl.contract.name;
      if (this.impls.has(name)) throw new Error(`@mrmeg/ops: two operations are named "${name}"`);
      this.impls.set(name, impl as Implementation<AnyContract, Db, Id>);
    }
    for (const effect of options.effects ?? []) {
      if (this.effects.has(effect.name)) throw new Error(`@mrmeg/ops: two effects are named "${effect.name}"`);
      this.effects.set(effect.name, effect);
    }
    this.contracts = [...this.impls.values()].map((impl) => impl.contract);
    this.versions = options.versions ?? {};
    this.now = options.now ?? (() => new Date());
    this.retry = options.retry ?? {};
    this.outboxMaxAttempts = options.outbox?.maxAttempts ?? 8;
    this.backoffMs = options.outbox?.backoffMs ?? ((attempt) => Math.min(3_600_000, 1000 * 2 ** (attempt - 1)));
    this.deliverAfterCommit = options.outbox?.deliverAfterCommit ?? true;
    this.pendingTtlMs = options.pendingTtlMs ?? DAY_MS;
    this.actionLeaseMs = options.actionLeaseMs ?? 5 * 60 * 1000;
    this["~internals"] = { adapter: this.adapter, names: this.names, logger: this.logger };
  }

  get(name: string): AnyContract | undefined {
    return this.impls.get(name)?.contract;
  }

  // --- entry points ---

  async call<C extends AnyContract>(contract: C, input: InputOf<C>, options: CallOptions<Id>): Promise<Outcome<OutputOf<C>>> {
    assertOutside("runtime.call");
    const impl = this.impls.get(contract.name);
    if (!impl) throw new OpError("not_found", { operation: contract.name }, `No operation named ${contract.name} is registered.`);
    return (await this.entry(impl, input, options)) as Outcome<OutputOf<C>>;
  }

  async callByName(name: string, input: unknown, options: CallOptions<Id>): Promise<Outcome> {
    assertOutside("runtime.callByName");
    const impl = this.impls.get(name);
    if (!impl || impl.contract.internal) throw new OpError("not_found", { operation: name });
    return this.entry(impl, input, options);
  }

  private async entry(impl: Implementation<AnyContract, Db, Id>, input: unknown, options: CallOptions<Id>): Promise<Outcome> {
    const state = this.state(impl.contract, options, false);
    try {
      return await this.execute(impl, input, state);
    } catch (error) {
      throw this.normalize(impl.contract, error, state.log);
    }
  }

  private state(contract: AnyContract, options: CallOptions<Id>, sub: boolean): CallState<Id> {
    const journalId = crypto.randomUUID();
    const caller = options.caller ?? APP_CALLER;
    return {
      contract,
      identity: options.identity ?? null,
      subject: options.identity?.subject ?? null,
      caller,
      key: options.idempotencyKey ?? null,
      at: this.now(),
      journalId,
      log: childLogger(this.logger, { operation: contract.name, journalId, surface: caller.surface }),
      sub,
    };
  }

  private async execute(impl: Implementation<AnyContract, Db, Id>, raw: unknown, state: CallState<Id>): Promise<Outcome> {
    const contract = impl.contract;
    if (contract.access === "user" && !state.identity) throw new OpError("unauthenticated");
    if (!state.sub && !allowsSurface(contract, state.caller.surface)) {
      throw new OpError("forbidden", { surface: state.caller.surface }, `This can't be done from the ${state.caller.surface}. Open the app to do it.`);
    }
    const parsed = contract.input.safeParse(raw);
    if (!parsed.success) throw new OpError("invalid_input", { issues: parsed.error.issues });
    if (!state.sub && state.key !== null && !IDEMPOTENCY_KEY.test(state.key)) {
      throw new OpError("invalid_input", { field: "idempotencyKey" }, "The request key is not valid. Send 1 to 200 visible ASCII characters.");
    }
    if (contract.kind === "read") return this.runRead(impl, parsed.data, state);
    if (contract.kind === "create" && state.key === null) {
      throw new OpError("invalid_input", { field: "idempotencyKey" }, "Creating something needs an Idempotency-Key. Send one and retry with the same key.");
    }
    if (!state.sub && contract.confirm === "outside-app" && state.caller.surface !== "app") {
      return this.storePending(raw, state);
    }
    if (contract.action) return this.runAction(impl, raw, parsed.data, state, null);
    return this.runWrite(impl, raw, parsed.data, state, null);
  }

  // --- reads and writes ---

  private async runRead(impl: Implementation<AnyContract, Db, Id>, input: unknown, state: CallState<Id>): Promise<Outcome> {
    const data = await this.adapter.transaction("read", async (tx) => {
      const ctx = this.opContext(state, tx, null);
      const returned = await scope.run({ kind: "handler" }, () => (impl.handler as AnyHandler)(input, ctx));
      return this.parseOutput(state.contract, returned);
    });
    return { status: "done", data, journalId: null, replayed: false };
  }

  /**
   * One SERIALIZABLE transaction, retried whole. `approving` is the pending
   * row being approved: it is locked and updated instead of inserted.
   */
  private async runWrite(
    impl: Implementation<AnyContract, Db, Id>,
    raw: unknown,
    input: unknown,
    state: CallState<Id>,
    approving: store.JournalRow | null,
  ): Promise<Outcome> {
    const contract = state.contract;
    let queued: string[] = [];
    const outcome = await runWithRetry(
      () => {
        queued = [];
        return this.adapter.transaction("write", async (tx): Promise<Outcome> => {
          if (approving) {
            const row = await store.findById(tx, this.names, approving.id, { lock: true });
            if (!row || row.status !== "pending") throw new OpError("conflict", { status: row?.status }, "This was already handled.");
          } else if (state.key) {
            const prior = await store.findByKey(tx, this.names, contract.name, state.subject, state.key);
            if (prior) return this.replay(contract, prior, raw);
          }
          const buffer: QueuedEffect[] = [];
          const ctx = this.opContext(state, tx, buffer);
          const returned = await scope.run({ kind: "handler" }, () => (impl.handler as AnyHandler)(input, ctx));
          const { result, inverse } = this.splitUndoable(contract, returned);
          const data = this.parseOutput(contract, result);
          if (approving) {
            await store.updateJournal(tx, this.names, approving.id, { status: "done", result: data, inverse, at: state.at });
          } else {
            await store.insertJournal(tx, this.names, this.journalRow(state, raw, "done", { result: data, inverse }));
          }
          await this.flushEffects(tx, buffer, state.journalId, state.at);
          queued = buffer.map((effect) => effect.id);
          return { status: "done", data, journalId: state.journalId, replayed: false };
        });
      },
      { ...this.retry, onRetry: (attempt, error) => state.log.info("retrying after a conflict", { attempt, code: pgErrorCode(error) }) },
    );
    this.afterCommit(queued);
    return outcome;
  }

  private journalRow(
    state: CallState<Id>,
    raw: unknown,
    status: store.JournalStatus,
    extra: { result?: unknown; inverse?: store.StoredInverse | null; expiresAt?: Date; claimed?: boolean } = {},
  ): store.NewJournalRow {
    return {
      id: state.journalId,
      operation: state.contract.name,
      kind: state.contract.kind,
      subject: state.subject,
      idempotencyKey: state.key,
      status,
      input: raw ?? null,
      result: extra.result,
      inverse: extra.inverse ?? null,
      surface: state.caller.surface,
      connectionId: state.caller.connectionId ?? null,
      caller: state.caller,
      at: state.at,
      expiresAt: extra.expiresAt ?? null,
      claimed: extra.claimed,
    };
  }

  /** What a repeat of a stored key answers. Null: the stored call failed and may run again (actions). */
  private replay(contract: AnyContract, prior: store.JournalRow, raw: unknown): Outcome {
    const outcome = this.replayOrNull(contract, prior, raw);
    if (!outcome) {
      const error = (prior.error ?? {}) as { code?: string; details?: unknown };
      throw new OpError(error.code ?? "internal", error.details);
    }
    return outcome;
  }

  private replayOrNull(contract: AnyContract, prior: store.JournalRow, raw: unknown): Outcome | null {
    if (stableJson(prior.input) !== stableJson(raw)) {
      throw new OpError(
        "conflict",
        { reason: "idempotency_key_reused" },
        "This request key was already used with different details. Send the change as a new request.",
      );
    }
    switch (prior.status) {
      case "done":
      case "undone":
        return { status: "done", data: prior.result, journalId: prior.id, replayed: true };
      case "pending":
        return { status: "awaiting_confirmation", journalId: prior.id, message: AWAITING_CONFIRMATION_MESSAGE };
      case "declined":
        throw new OpError("conflict", { reason: "declined" }, `This was declined in the app. Ask again if you still want it.`);
      case "expired":
        throw new OpError("conflict", { reason: "expired" }, "This waited too long for approval. Ask again.");
      case "running":
        throw new OpError("busy", { reason: "in_progress" }, "This request is still running. Try again in a moment.");
      case "failed":
        return null;
    }
  }

  private splitUndoable(contract: AnyContract, returned: unknown): { result: unknown; inverse: store.StoredInverse | null } {
    if (!contract.undoable) return { result: returned, inverse: null };
    const value = returned as { result?: unknown; inverse?: Inverse } | null;
    const inv = value?.inverse;
    if (!value || !inv || !isContract(inv.operation) || !inv.guard) {
      throw new Error(`${contract.name} is undoable but its handler returned no { result, inverse }`);
    }
    if (!this.impls.has(inv.operation.name)) throw new Error(`inverse operation ${inv.operation.name} is not registered`);
    if (!this.versions[inv.guard.resource]) throw new Error(`no version check is registered for resource "${inv.guard.resource}"`);
    const checked = inv.operation.input.safeParse(inv.input);
    if (!checked.success) throw new OutputMismatch(`${contract.name} (inverse input)`, checked.error.issues);
    return {
      result: value.result,
      inverse: { operation: inv.operation.name, input: inv.input, guard: { ...inv.guard } },
    };
  }

  private parseOutput(contract: AnyContract, value: unknown): unknown {
    const parsed = contract.output.safeParse(value);
    if (!parsed.success) throw new OutputMismatch(contract.name, parsed.error.issues);
    return parsed.data;
  }

  private opContext(state: CallState<Id>, tx: OpsTx<Db>, buffer: QueuedEffect[] | null): OpContext<AnyContract, Db, Id> {
    return {
      db: tx.db,
      identity: state.identity as Id,
      caller: state.caller,
      now: () => state.at,
      log: state.log,
      journalId: state.contract.kind === "read" ? null : state.journalId,
      effects: {
        enqueue: (effect, input) => {
          if (!buffer) throw new Error(`${state.contract.name} is a read and cannot queue effects`);
          if (this.effects.get(effect.name) !== effect) throw new Error(`effect ${effect.name} is not registered with the runtime`);
          const checked = effect.input.safeParse(input);
          if (!checked.success) throw new OutputMismatch(`effect ${effect.name} (input)`, checked.error.issues);
          const id = crypto.randomUUID();
          buffer.push({ id, effect: effect.name, input });
          return id;
        },
      },
      refuse: (code, details) => new OpError(code, details, refusalMessage(state.contract, code)),
    };
  }

  // --- confirmation ---

  private async storePending(raw: unknown, state: CallState<Id>): Promise<Outcome> {
    return runWithRetry(
      () =>
        this.adapter.transaction("write", async (tx): Promise<Outcome> => {
          if (state.key) {
            const prior = await store.findByKey(tx, this.names, state.contract.name, state.subject, state.key);
            if (prior) return this.replay(state.contract, prior, raw);
          }
          const expiresAt = new Date(state.at.getTime() + this.pendingTtlMs);
          await store.insertJournal(tx, this.names, this.journalRow(state, raw, "pending", { expiresAt }));
          state.log.info("awaiting confirmation");
          return { status: "awaiting_confirmation", journalId: state.journalId, message: AWAITING_CONFIRMATION_MESSAGE };
        }),
      this.retry,
    );
  }

  /** Load a journal row the caller owns, from the app. */
  private async ownedRow(journalId: string, options: CallOptions<Id>, appOnly: boolean): Promise<store.JournalRow> {
    if (!options.identity) throw new OpError("unauthenticated");
    const caller = options.caller ?? APP_CALLER;
    if (appOnly && caller.surface !== "app") {
      throw new OpError("forbidden", { surface: caller.surface }, "Only the app can approve or decline this. Open the app.");
    }
    if (!/^[0-9a-f-]{36}$/i.test(journalId)) throw new OpError("not_found");
    const row = await this.adapter.transaction("plain", (tx) => store.findById(tx, this.names, journalId));
    if (!row || row.subject !== options.identity.subject) throw new OpError("not_found");
    return row;
  }

  async approve(journalId: string, options: CallOptions<Id>): Promise<Outcome> {
    assertOutside("runtime.approve");
    let contract: AnyContract | undefined;
    const log = childLogger(this.logger, { journalId, step: "approve" });
    try {
      const row = await this.ownedRow(journalId, options, true);
      const impl = this.impls.get(row.operation);
      if (!impl) throw new Error(`journal row names unknown operation ${row.operation}`);
      contract = impl.contract;
      if (row.status !== "pending") throw new OpError("conflict", { status: row.status }, "This was already handled.");
      if (row.expiresAt !== null && row.expiresAt <= this.now().getTime()) {
        await this.adapter.transaction("plain", (tx) =>
          store.updateJournal(tx, this.names, row.id, { status: "expired", at: this.now() }),
        );
        throw new OpError("conflict", { reason: "expired" }, "This waited too long for approval. Ask again.");
      }
      const parsed = contract.input.safeParse(row.input);
      if (!parsed.success) throw new OutputMismatch(`${row.operation} (stored input)`, parsed.error.issues);
      const state: CallState<Id> = {
        ...this.state(contract, { ...options, idempotencyKey: row.idempotencyKey }, false),
        journalId: row.id,
      };
      try {
        return contract.action
          ? await this.runAction(impl, row.input, parsed.data, state, row)
          : await this.runWrite(impl, row.input, parsed.data, state, row);
      } catch (error) {
        const refusal = this.normalize(contract, error, log);
        // A refusal a retry cannot change takes the row off the pending list;
        // a transient one (busy, internal, rate_limited) leaves it pending to approve again.
        if (!contract.action && isPermanentRefusal(contract, refusal.code)) {
          await this.adapter
            .transaction("plain", (tx) =>
              store.updateJournal(tx, this.names, row.id, { status: "failed", error: refusal.toJSON(), at: this.now() }),
            )
            .catch((cause) => log.error("could not record a failed approval", describeError(cause)));
        }
        throw refusal;
      }
    } catch (error) {
      throw this.normalize(contract, error, log);
    }
  }

  async decline(journalId: string, options: CallOptions<Id>): Promise<void> {
    assertOutside("runtime.decline");
    const log = childLogger(this.logger, { journalId, step: "decline" });
    try {
      const row = await this.ownedRow(journalId, options, true);
      await this.adapter.transaction("plain", async (tx) => {
        const locked = await store.findById(tx, this.names, row.id, { lock: true });
        if (!locked || locked.status !== "pending") throw new OpError("conflict", { status: locked?.status }, "This was already handled.");
        await store.updateJournal(tx, this.names, row.id, { status: "declined", at: this.now() });
      });
    } catch (error) {
      throw this.normalize(undefined, error, log);
    }
  }

  async pending(options: CallOptions<Id>): Promise<PendingConfirmation[]> {
    assertOutside("runtime.pending");
    if (!options.identity) throw new OpError("unauthenticated");
    const subject = options.identity.subject;
    const rows = await this.adapter.transaction("plain", (tx) => store.listPending(tx, this.names, subject, this.now()));
    return rows.map((row) => ({
      journalId: row.id,
      operation: row.operation,
      title: this.impls.get(row.operation)?.contract.title ?? row.operation,
      input: row.input,
      surface: row.surface,
      createdAt: new Date(row.createdAt).toISOString(),
      expiresAt: new Date(row.expiresAt ?? row.createdAt).toISOString(),
    }));
  }

  // --- undo ---

  async undo(journalId: string, options: CallOptions<Id>): Promise<Outcome> {
    assertOutside("runtime.undo");
    let contract: AnyContract | undefined;
    const log = childLogger(this.logger, { journalId, step: "undo" });
    try {
      const original = await this.ownedRow(journalId, options, false);
      if (original.status !== "done" || !original.inverse) {
        throw new OpError("conflict", { status: original.status }, "This can no longer be undone.");
      }
      const inv = original.inverse;
      const impl = this.impls.get(inv.operation);
      const versionOf = this.versions[inv.guard.resource];
      if (!impl || !versionOf) throw new Error(`cannot undo: ${inv.operation} or the version check for ${inv.guard.resource} is missing`);
      contract = impl.contract;
      const state = this.state(contract, { ...options, idempotencyKey: null }, false);
      if (!allowsSurface(contract, state.caller.surface)) {
        throw new OpError("forbidden", { surface: state.caller.surface }, `This can't be undone from the ${state.caller.surface}. Open the app to undo it.`);
      }
      const parsed = contract.input.safeParse(inv.input);
      if (!parsed.success) throw new OutputMismatch(`${inv.operation} (stored inverse input)`, parsed.error.issues);

      let queued: string[] = [];
      const outcome = await runWithRetry(() => {
        queued = [];
        return this.adapter.transaction("write", async (tx): Promise<Outcome> => {
          const row = await store.findById(tx, this.names, original.id, { lock: true });
          if (!row || row.status !== "done") throw new OpError("conflict", { status: row?.status }, "This can no longer be undone.");
          const current = await versionOf(tx.db, inv.guard.id);
          if (current !== inv.guard.version) {
            throw new OpError(
              "conflict",
              { reason: "changed_since", expected: inv.guard.version, current },
              "This was changed after you made it, so it can't be undone. Edit it instead.",
            );
          }
          const buffer: QueuedEffect[] = [];
          const ctx = this.opContext(state, tx, buffer);
          const returned = await scope.run({ kind: "handler" }, () => (impl.handler as AnyHandler)(parsed.data, ctx));
          const { result, inverse } = this.splitUndoable(contract!, returned);
          const data = this.parseOutput(contract!, result);
          await store.insertJournal(tx, this.names, this.journalRow(state, inv.input, "done", { result: data, inverse }));
          await store.updateJournal(tx, this.names, original.id, { status: "undone", undoneBy: state.journalId, at: state.at });
          await this.flushEffects(tx, buffer, state.journalId, state.at);
          queued = buffer.map((effect) => effect.id);
          return { status: "done", data, journalId: state.journalId, replayed: false };
        });
      }, this.retry);
      this.afterCommit(queued);
      return outcome;
    } catch (error) {
      throw this.normalize(contract, error, log);
    }
  }

  // --- actions ---

  private async runAction(
    impl: Implementation<AnyContract, Db, Id>,
    raw: unknown,
    input: unknown,
    state: CallState<Id>,
    approving: store.JournalRow | null,
  ): Promise<Outcome> {
    const contract = state.contract;
    const claim = await this.adapter.transaction(
      "plain",
      async (tx): Promise<{ kind: "claimed"; journalId: string } | { kind: "replay"; outcome: Outcome }> => {
        if (approving) {
          const row = await store.findById(tx, this.names, approving.id, { lock: true });
          if (!row || row.status !== "pending") throw new OpError("conflict", { status: row?.status }, "This was already handled.");
          await store.updateJournal(tx, this.names, row.id, { status: "running", claimed: true, at: state.at });
          return { kind: "claimed", journalId: row.id };
        }
        const inserted = await store.insertJournal(tx, this.names, this.journalRow(state, raw, "running", { claimed: true }), true);
        if (inserted) return { kind: "claimed", journalId: state.journalId };
        const prior = await store.findByKey(tx, this.names, contract.name, state.subject, state.key ?? "", { lock: true });
        if (!prior) throw new Error("idempotency key conflict without a row");
        const stale = prior.status === "running" && (prior.claimedAt ?? 0) <= state.at.getTime() - this.actionLeaseMs;
        if (prior.status === "failed" || stale) {
          if (stableJson(prior.input) !== stableJson(raw)) return { kind: "replay", outcome: this.replay(contract, prior, raw) };
          await store.updateJournal(tx, this.names, prior.id, { status: "running", claimed: true, at: state.at });
          return { kind: "claimed", journalId: prior.id };
        }
        return { kind: "replay", outcome: this.replay(contract, prior, raw) };
      },
    );
    if (claim.kind === "replay") return claim.outcome;

    const journalId = claim.journalId;
    const log = childLogger(state.log, { journalId });
    let step = 0;
    const ctx: ActionContext<AnyContract, Id> = {
      identity: state.identity as Id,
      caller: state.caller,
      now: () => state.at,
      log,
      journalId,
      idempotencyKey: state.key,
      refuse: (code, details) => new OpError(code, details, refusalMessage(contract, code)),
      run: async (operation, subInput) => {
        step += 1;
        const sub = this.impls.get((operation as AnyContract).name);
        if (!sub) throw new Error(`ctx.run: ${(operation as AnyContract).name} is not registered`);
        if (sub.contract.action) throw new Error("ctx.run cannot run another action");
        // A derived key makes a repeat of the action replay the steps it already committed.
        const key = sub.contract.kind === "read" ? null : `${state.key ?? journalId}~${step}`;
        const subState = this.state(sub.contract, { identity: state.identity, caller: state.caller, idempotencyKey: key }, true);
        const outcome = await this.execute(sub, subInput, subState);
        if (outcome.status !== "done") throw new Error(`ctx.run: ${sub.contract.name} did not complete`);
        return outcome.data as never;
      },
    };
    try {
      const returned = await scope.run({ kind: "action" }, () => (impl.handler as AnyHandler)(input, ctx));
      const data = this.parseOutput(contract, returned);
      await this.adapter.transaction("plain", (tx) =>
        store.updateJournal(tx, this.names, journalId, { status: "done", result: data, at: this.now() }),
      );
      return { status: "done", data, journalId, replayed: false };
    } catch (error) {
      const refusal = this.normalize(contract, error, log);
      // An approved action that failed for a transient reason goes back to pending.
      const status = approving && !isPermanentRefusal(contract, refusal.code) ? "pending" : "failed";
      await this.adapter
        .transaction("plain", (tx) =>
          store.updateJournal(tx, this.names, journalId, { status, error: refusal.toJSON(), at: this.now() }),
        )
        .catch((cause) => log.error("could not record a failed action", describeError(cause)));
      throw refusal;
    }
  }

  // --- outbox ---

  private async flushEffects(tx: OpsTx<Db>, buffer: QueuedEffect[], journalId: string, at: Date): Promise<void> {
    for (const effect of buffer) {
      await store.insertOutbox(tx, this.names, { id: effect.id, effect: effect.effect, input: effect.input, journalId, at });
    }
  }

  private afterCommit(ids: string[]): void {
    if (!this.deliverAfterCommit) return;
    for (const id of ids) {
      // Outside the caller's scope: an effect handler may run operations.
      const delivery: Promise<void> = scope
        .exit(() => this.deliverOne(id))
        .then(
          () => undefined,
          (error) => this.logger.error("in-process delivery failed", { outboxId: id, ...describeError(error) }),
        )
        .finally(() => this.inflight.delete(delivery));
      this.inflight.add(delivery);
    }
  }

  async idle(): Promise<void> {
    while (this.inflight.size > 0) await Promise.all([...this.inflight]);
  }

  /**
   * Deliver one due row (or the given one) while holding its row lock, so
   * no other instance can claim it until this transaction ends. The
   * connection stays checked out for the length of the effect handler.
   */
  private async deliverOne(id?: string): Promise<"none" | "delivered" | "retried" | "dead"> {
    return this.adapter.transaction("plain", async (tx) => {
      const at = this.now();
      const row = await store.claimDue(tx, this.names, at, id);
      if (!row) return "none";
      const effect = this.effects.get(row.effect);
      const attempt = row.attempts + 1;
      const maxAttempts = effect?.maxAttempts ?? this.outboxMaxAttempts;
      try {
        if (!effect) throw new Error(`no effect named ${row.effect} is registered`);
        const input = effect.input.parse(row.input);
        await scope.exit(() => effect.handler(input, { id: row.id, attempt }));
        await store.settleOutbox(tx, this.names, row.id, { status: "delivered", attempts: attempt, lastError: null, nextAttemptAt: at, at: this.now() });
        return "delivered";
      } catch (error) {
        const dead = attempt >= maxAttempts;
        const message = error instanceof Error ? error.message : String(error);
        await store.settleOutbox(tx, this.names, row.id, {
          status: dead ? "dead" : "queued",
          attempts: attempt,
          lastError: message,
          nextAttemptAt: new Date(at.getTime() + this.backoffMs(attempt)),
          at,
        });
        this.logger[dead ? "error" : "warn"](dead ? "effect is dead" : "effect failed; will retry", {
          effect: row.effect,
          outboxId: row.id,
          attempt,
          error: message,
        });
        return dead ? "dead" : "retried";
      }
    });
  }

  async sweep({ limit = 100 }: { limit?: number } = {}): Promise<SweepResult> {
    assertOutside("runtime.sweep");
    const result: SweepResult = { delivered: 0, retried: 0, dead: 0 };
    for (let i = 0; i < limit; i++) {
      const outcome = await this.deliverOne();
      if (outcome === "none") break;
      result[outcome] += 1;
    }
    return result;
  }

  // --- errors ---

  /**
   * Every failure leaves as an `OpError`. A declared or built-in refusal
   * passes with the contract's sentence; anything else (an undeclared code,
   * a bug, a broken result) becomes `internal` with a reference id, and the
   * detail goes to the log only.
   */
  private normalize(contract: AnyContract | undefined, error: unknown, log: Logger): OpError {
    if (isOpError(error)) {
      if (isKnownCode(contract, error.code)) {
        const declared = contract?.errors?.[error.code];
        if (declared) return new OpError(error.code, error.details, declared);
        return error;
      }
      const reference = crypto.randomUUID();
      log.error("undeclared refusal code", { reference, code: error.code });
      return new OpError("internal", { reference });
    }
    const reference = crypto.randomUUID();
    log.error("operation failed", { reference, ...describeError(error) });
    return new OpError("internal", { reference });
  }
}
