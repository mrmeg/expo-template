/**
 * The operation runtime.
 *
 * - A read runs in a REPEATABLE READ READ ONLY transaction; it is never retried.
 * - Every other kind runs in a SERIALIZABLE transaction, retried from scratch
 *   on 40001/40P01; exhaustion is the refusal `busy`.
 *   The journal row, the queued effects and the handler's writes commit together.
 * - An action runs with no transaction. It may call outside services and run
 *   transactional operations with `ctx.run`. It is not retried; its journal
 *   row (written in its own short transactions) still replays its result.
 * - Identity is resolved by the caller (the transport) before anything opens.
 * - A handler must not run another operation: an AsyncLocalStorage scope
 *   detects it and throws (a nested call would take a second connection and
 *   can deadlock against the outer transaction's locks).
 * - Every result is parsed through the definition's output schema inside the
 *   transaction: a bad result rolls back, and the stored result is already
 *   allowlisted.
 * - A definition with a role or a tenant is checked by the app's `authorize`
 *   inside the call's transaction, before the handler runs.
 * - Effects are delivered from the outbox by lease: a short transaction claims
 *   a row, the effect runs holding no connection, a second short transaction
 *   settles it.
 * - A definition with `rateLimit` is counted by the `rateLimiter` before any
 *   transaction opens; a call over the limit is `rate_limited`.
 * - `app.config` is built in: flags for the caller and the minimum version
 *   and update link for its platform, read from the package's own tables.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";

import type * as z from "zod";

import { appConfig } from "../app-config";
import {
  accessRole,
  allowsSurface,
  isOperation,
  isKnownCode,
  refusalMessage,
  type AnyOperation,
  type CodesOf,
  type InputOf,
  type OpKind,
  type OutputOf,
  type ParsedInputOf,
  type Surface,
} from "../operation";
import { OpError, isOpError, type HandlerBuiltinCode } from "../errors";
import { AWAITING_CONFIRMATION_MESSAGE, IDEMPOTENCY_KEY, type PendingConfirmation } from "../wire";
import type { OpsAdapter, OpsTx } from "./adapter";
import * as flagStore from "./flags";
import { assertFlagName, assertFlagSetting, isFlagOn, type Flag, type FlagSetting } from "./flags";
import { DEFAULT_MAX_KEYS, memoryRateLimiter, type RateLimiter } from "./rate-limit";
import { pgErrorCode, runWithRetry, type RetryOptions } from "./retry";
import { resolveNames, type Names } from "./schema";
import { MINIMUM_APP_VERSION, UPDATE_URL, assertSettingKey, assertSettingValue, platformEntry } from "./settings";
import * as store from "./store";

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
  readonly operation: AnyOperation;
  readonly input: unknown;
  readonly guard: Guard;
}

/** Typed constructor for an inverse: the input is checked against the inverse operation's definition. */
export function inverse<C extends AnyOperation>(operation: C, input: InputOf<C>, guard: Guard): Inverse {
  return { operation, input, guard };
}

export interface EffectMeta extends Effects {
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

export interface EnqueueOptions {
  readonly delaySeconds?: number;
}

/** A permanent delivery failure. Use a safe reason: it is stored and logged. */
export class PermanentEffectError extends Error {
  override readonly name = "PermanentEffectError";
}

export interface Effects {
  /** Queue an effect in this transaction; it is delivered after commit, at least once. Returns the outbox row id. */
  enqueue<I extends z.ZodType>(effect: Effect<I>, input: z.input<I>, options?: EnqueueOptions): string;
}

/** Feature flags as a handler sees them: evaluated for this call's caller. */
export interface Flags {
  /**
   * Whether the flag is on for the caller. An unknown flag is off; a signed-out
   * caller gets off for `percent` and `users` flags. Read in the call's own
   * transaction (an action's in a short one of its own).
   */
  isOn(name: string): Promise<boolean>;
}

/** `runtime.flags`: for scripts and admin operations. Each call runs in its own short transaction. */
export interface RuntimeFlags {
  /** Create or change a flag. A field left out keeps its stored value. */
  set(name: string, setting: FlagSetting): Promise<Flag>;
  list(): Promise<Flag[]>;
}

/** `runtime.settings`: JSON values in `ops_settings`. Each call runs in its own short transaction. */
export interface RuntimeSettings {
  /** The stored value, or null when the key is unset. */
  get(key: string): Promise<unknown>;
  /** Store a JSON value (null clears it). */
  set(key: string, value: unknown): Promise<void>;
}

/** A public definition may be called signed out; `"user"` and a role need an identity. */
type IdentityFor<C, Id> = C extends { readonly access: "public" } ? Id | null : Id;

/** The codes a handler may refuse with: the definition's own plus a few built-ins. */
export type HandlerRefusal<C> = CodesOf<C> | HandlerBuiltinCode;

export interface OpContext<C extends AnyOperation, Db, Id> {
  readonly db: Db;
  /** Parameterized SQL on the same transaction, for portable package handlers. */
  readonly query: OpsTx<Db>["query"];
  readonly identity: IdentityFor<C, Id>;
  readonly caller: Caller;
  /** The time of the call, fixed for its whole run. */
  now(): Date;
  readonly log: Logger;
  readonly effects: Effects;
  /** Feature flags for this caller, read in this call's transaction. */
  readonly flags: Flags;
  /** Null for a read (reads are not journaled). */
  readonly journalId: string | null;
  /** Build a refusal to throw: `throw ctx.refuse("sold_out")`. Only declared codes type-check. */
  refuse(code: HandlerRefusal<C>, details?: unknown): OpError<HandlerRefusal<C>>;
}

export interface ActionContext<C extends AnyOperation, Id> {
  readonly identity: IdentityFor<C, Id>;
  readonly caller: Caller;
  now(): Date;
  readonly log: Logger;
  /** Feature flags for this caller, each read in a short transaction of its own. */
  readonly flags: Flags;
  readonly journalId: string;
  /** The caller's idempotency key, for the outside service. Null when the call had none. */
  readonly idempotencyKey: string | null;
  refuse(code: HandlerRefusal<C>, details?: unknown): OpError<HandlerRefusal<C>>;
  /** Run a transactional operation (never another action) in its own transaction, as the same caller. */
  run<O extends AnyOperation>(
    operation: O extends { readonly action: true } ? never : O,
    input: InputOf<O>,
  ): Promise<OutputOf<O>>;
}

export type HandlerResult<C extends AnyOperation> = C extends { readonly undoable: true }
  ? { result: z.input<C["output"]>; inverse: Inverse }
  : z.input<C["output"]>;

export type Handler<C extends AnyOperation, Db, Id> = C extends { readonly action: true }
  ? (input: ParsedInputOf<C>, ctx: ActionContext<C, Id>) => Promise<HandlerResult<C>>
  : (input: ParsedInputOf<C>, ctx: OpContext<C, Db, Id>) => Promise<HandlerResult<C>>;

export interface Implementation<C extends AnyOperation = AnyOperation, Db = unknown, Id = unknown> {
  readonly definition: C;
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
  /**
   * The client's address, for `rateLimit: { per: "ip" }` (and `per: "user"`
   * when signed out). The HTTP adapter passes its `clientIp(request)`. Never
   * stored in the journal or shown to the handler.
   */
  clientIp?: string | null;
}

export interface SweepResult {
  delivered: number;
  retried: number;
  dead: number;
}

export interface PruneResult {
  /** Journal rows deleted. */
  journal: number;
  /** Delivered outbox rows deleted. */
  delivered: number;
  /** Dead outbox rows deleted. */
  dead: number;
}

/** What `authorize` is asked to check for one call. */
export interface AccessRequirement {
  /** From `access: { role }`: a role the caller must hold. */
  readonly role?: string;
  /** From `tenant`: the tenant the call acts in (its id read from the input) and the role it needs there. */
  readonly tenant?: { readonly kind: string; readonly id: string; readonly role?: string };
}

export interface AuthorizeContext<Db, Id> {
  /** The call's own transaction, so membership is read in the same snapshot the handler sees. */
  readonly db: Db;
  readonly identity: Id;
  readonly caller: Caller;
  readonly operation: AnyOperation;
  /** The parsed input. */
  readonly input: unknown;
}

/** What `instrument` is told about each call, for the app to open a tracing span (a Sentry span, say). */
export interface OpSpan {
  /** The operation name, `domain.verb`. */
  readonly name: string;
  readonly kind: OpKind;
  readonly surface: Surface;
}

export interface RetentionOptions {
  /** Journal rows older than this are pruned. Default and minimum 30 days. */
  journalMs?: number;
  /** Delivered outbox rows older than this are pruned. Default and minimum 7 days. */
  deliveredMs?: number;
  /** Dead outbox rows older than this are pruned. Default and minimum 30 days. */
  deadMs?: number;
}

export interface StartOptions {
  /** How often to deliver due outbox rows. Default 5 seconds. */
  sweepEveryMs?: number;
  /** How often to prune old journal and outbox rows. Default 1 hour. */
  pruneEveryMs?: number;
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
    /**
     * How long a claimed row belongs to one delivery. A row whose lease ran out
     * without being settled (its process died) is claimable again, and its
     * attempt still counts. Keep effect handlers well under it. Default 60 seconds.
     */
    leaseMs?: number;
  };
  /** How long `prune()` keeps journal and outbox rows. Each period may only be lengthened. */
  retention?: RetentionOptions;
  /**
   * Checks a definition's role (`access: { role }`) and tenant (`tenant`), inside
   * the call's transaction, before the handler runs. False refuses the call
   * with `forbidden`. Required once any definition declares a role or a tenant.
   */
  authorize?: (ctx: AuthorizeContext<Db, Id>, requirement: AccessRequirement) => Promise<boolean>;
  /** Wraps each call, for the app to open a span: `(span, run) => Sentry.startSpan({ name: span.name }, run)`. */
  instrument?: <T>(span: OpSpan, run: () => Promise<T>) => Promise<T>;
  /** How long a call waits for approval. Default 24 hours. */
  pendingTtlMs?: number;
  /** A running action older than this may be taken over by a repeat of its key. Default 5 minutes. */
  actionLeaseMs?: number;
  /** Counts calls to definitions with `rateLimit`. Default: `memoryRateLimiter()` on the runtime's clock, per process. */
  rateLimiter?: RateLimiter;
}

/** What the transports read through `runtime["~internals"]`. */
export interface RuntimeInternals<Db> {
  adapter: OpsAdapter<Db>;
  names: Names;
  logger: Logger;
  /**
   * A setting as of at most `SETTING_CACHE_MS` ago, for checks that run on
   * every request (the version gate). `settings.set` refreshes it at once in
   * this process; other processes see the change within the cache period.
   */
  cachedSetting(key: string): Promise<unknown>;
}

export interface Runtime<Db = unknown, Id extends OpsIdentity = OpsIdentity> {
  readonly definitions: readonly AnyOperation[];
  get(name: string): AnyOperation | undefined;
  call<C extends AnyOperation>(definition: C, input: InputOf<C>, options: CallOptions<Id>): Promise<Outcome<OutputOf<C>>>;
  /** For transports: untyped input, unknown and internal names are `not_found`. */
  callByName(name: string, input: unknown, options: CallOptions<Id>): Promise<Outcome>;
  undo(journalId: string, options: CallOptions<Id>): Promise<Outcome>;
  approve(journalId: string, options: CallOptions<Id>): Promise<Outcome>;
  decline(journalId: string, options: CallOptions<Id>): Promise<void>;
  pending(options: CallOptions<Id>): Promise<PendingConfirmation[]>;
  /** Deliver due outbox rows, one claim at a time. `start()` calls it on a timer. */
  sweep(options?: { limit?: number }): Promise<SweepResult>;
  /** Delete journal and outbox rows past their retention period. `start()` calls it on a timer. */
  prune(): Promise<PruneResult>;
  /** Run `sweep()` and `prune()` on unref'd timers until `stop()`. */
  start(options?: StartOptions): void;
  /** Clear the timers and wait for a running sweep, prune and in-process delivery to finish. */
  stop(): Promise<void>;
  /** Resolves once in-process deliveries started so far have settled. */
  idle(): Promise<void>;
  /** Feature flags in `ops_flags`: `set` and `list`, for scripts and admin operations. */
  readonly flags: RuntimeFlags;
  /** Settings in `ops_settings` (`minimum_app_version`, `update_url`, the app's own keys). */
  readonly settings: RuntimeSettings;
  /** For `@mrmeg/ops/testing` and the transports. */
  readonly "~internals": RuntimeInternals<Db>;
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
    implement<C extends AnyOperation>(definition: C, handler: Handler<C, Db, Id>): Implementation<C, Db, Id> {
      if (!isOperation(definition)) throw new Error("@mrmeg/ops: implement() takes a definition from defineOperation()");
      return Object.freeze({ definition, handler, "~ops": "implementation" as const });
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
  definition: AnyOperation;
  identity: Id | null;
  subject: string | null;
  caller: Caller;
  key: string | null;
  clientIp: string | null;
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
  delayMs: number;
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

/** Retention defaults, which are also the minimums. */
export const DEFAULT_RETENTION = Object.freeze({ journalMs: 30 * DAY_MS, deliveredMs: 7 * DAY_MS, deadMs: 30 * DAY_MS });
const DEFAULT_LEASE_MS = 60_000;
const DEFAULT_SWEEP_EVERY_MS = 5_000;
const DEFAULT_PRUNE_EVERY_MS = 60 * 60 * 1000;
const LEASE_EXPIRED = "the delivery did not finish before its lease ran out";
/** How long `cachedSetting` serves a value before reading it again. */
export const SETTING_CACHE_MS = 30_000;

function positive(name: string, value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value <= 0) throw new Error(`@mrmeg/ops: ${name} must be a positive number of milliseconds`);
  return value;
}

/** A timer that does not keep the process alive. */
function unref(handle: unknown): void {
  (handle as { unref?: () => void } | null)?.unref?.();
}

/** A refusal that retrying the same call cannot change: the definition's own codes, forbidden, invalid_input. */
function isPermanentRefusal(definition: AnyOperation, code: string): boolean {
  return code === "forbidden" || code === "invalid_input" || Object.prototype.hasOwnProperty.call(definition.errors ?? {}, code);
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

function journalInput(definition: AnyOperation, raw: unknown): unknown {
  if (!definition.sensitiveInput) return raw ?? null;
  return { sha256: createHash("sha256").update(stableJson(raw)).digest("hex") };
}

/** SHA-256 of a text, hex: what the memory of counted calls keeps instead of the whole input. */
async function digest(text: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function describeError(error: unknown): Record<string, unknown> {
  if (error instanceof OutputMismatch) return { name: error.name, message: error.message, issues: error.issues };
  if (error instanceof Error) return { name: error.name, message: error.message, stack: error.stack };
  return { value: String(error) };
}

class OpsRuntime<Db, Id extends OpsIdentity> implements Runtime<Db, Id> {
  readonly definitions: readonly AnyOperation[];
  readonly "~internals": RuntimeInternals<Db>;
  readonly flags: RuntimeFlags;
  readonly settings: RuntimeSettings;

  private readonly adapter: OpsAdapter<Db>;
  private readonly names: Names;
  private readonly logger: Logger;
  private readonly impls = new Map<string, Implementation<AnyOperation, Db, Id>>();
  private readonly effects = new Map<string, Effect>();
  private readonly versions: NonNullable<RuntimeOptions<Db, Id>["versions"]>;
  private readonly now: () => Date;
  private readonly retry: RetryOptions;
  private readonly outboxMaxAttempts: number;
  private readonly backoffMs: (attempt: number) => number;
  private readonly deliverAfterCommit: boolean;
  private readonly pendingTtlMs: number;
  private readonly actionLeaseMs: number;
  private readonly leaseMs: number;
  private readonly retention: Required<RetentionOptions>;
  private readonly authorizer: RuntimeOptions<Db, Id>["authorize"];
  private readonly instrument: RuntimeOptions<Db, Id>["instrument"];
  private readonly rateLimiter: RateLimiter;
  /** The runtime's own `app.config` implementation, run by `readAppConfig`. */
  private readonly appConfigImpl: Implementation<AnyOperation, Db, Id>;
  private readonly settingCache = new Map<string, { value: unknown; at: number }>();
  /**
   * Calls the limiter let through with an idempotency key, so a retry of one
   * is not counted again: window length -> (operation, caller, key, input) ->
   * when it expires. Within one window length, insertion order is expiry order.
   */
  private readonly countedCalls = new Map<number, Map<string, number>>();
  private readonly inflight = new Set<Promise<void>>();
  private timers: { sweep: ReturnType<typeof setInterval>; prune: ReturnType<typeof setInterval> } | null = null;
  private readonly ticks = new Set<Promise<void>>();

  constructor(options: RuntimeOptions<Db, Id>) {
    this.adapter = options.adapter;
    this.names = resolveNames(options.prefix);
    this.logger = options.logger ?? consoleLogger;
    for (const impl of options.operations) {
      const name = impl.definition.name;
      if (name === appConfig.name) {
        throw new Error(`@mrmeg/ops: "${appConfig.name}" is built into the runtime; remove your own implementation of it`);
      }
      if (this.impls.has(name)) throw new Error(`@mrmeg/ops: two operations are named "${name}"`);
      this.impls.set(name, impl as Implementation<AnyOperation, Db, Id>);
    }
    // Never run: runRead answers app.config through readAppConfig, which needs the package's tables.
    this.appConfigImpl = Object.freeze({
      definition: appConfig,
      handler: (async () => {
        throw new Error("app.config is answered by the runtime");
      }) as unknown as Handler<AnyOperation, Db, Id>,
      "~ops": "implementation" as const,
    });
    this.impls.set(appConfig.name, this.appConfigImpl);
    for (const effect of options.effects ?? []) {
      if (this.effects.has(effect.name)) throw new Error(`@mrmeg/ops: two effects are named "${effect.name}"`);
      this.effects.set(effect.name, effect);
    }
    this.definitions = [...this.impls.values()].map((impl) => impl.definition);
    this.versions = options.versions ?? {};
    this.now = options.now ?? (() => new Date());
    this.retry = options.retry ?? {};
    this.outboxMaxAttempts = options.outbox?.maxAttempts ?? 8;
    this.backoffMs = options.outbox?.backoffMs ?? ((attempt) => Math.min(3_600_000, 1000 * 2 ** (attempt - 1)));
    this.deliverAfterCommit = options.outbox?.deliverAfterCommit ?? true;
    this.pendingTtlMs = options.pendingTtlMs ?? DAY_MS;
    this.actionLeaseMs = options.actionLeaseMs ?? 5 * 60 * 1000;
    this.leaseMs = positive("outbox.leaseMs", options.outbox?.leaseMs, DEFAULT_LEASE_MS);
    this.retention = { ...DEFAULT_RETENTION };
    for (const key of Object.keys(DEFAULT_RETENTION) as (keyof RetentionOptions)[]) {
      const value = options.retention?.[key];
      if (value === undefined) continue;
      if (!Number.isFinite(value) || value < DEFAULT_RETENTION[key]) {
        throw new Error(
          `@mrmeg/ops: retention.${key} may only lengthen the default of ${DEFAULT_RETENTION[key] / DAY_MS} days (got ${value} ms)`,
        );
      }
      this.retention[key] = value;
    }
    this.authorizer = options.authorize;
    this.instrument = options.instrument;
    this.rateLimiter = options.rateLimiter ?? memoryRateLimiter({ now: () => this.now().getTime() });
    if (!this.authorizer) {
      for (const definition of this.definitions) {
        if (accessRole(definition) !== undefined || definition.tenant) {
          throw new Error(
            `@mrmeg/ops: "${definition.name}" declares a ${definition.tenant ? "tenant" : "role"}, so createRuntime needs an authorize function to check it`,
          );
        }
      }
    }
    this["~internals"] = {
      adapter: this.adapter,
      names: this.names,
      logger: this.logger,
      cachedSetting: (key) => this.cachedSetting(key),
    };
    this.flags = {
      set: async (name, setting) => {
        assertFlagName(name);
        assertFlagSetting(name, setting);
        return this.adapter.transaction("plain", (tx) => flagStore.upsertFlag(tx, this.names, name, setting, this.now()));
      },
      list: () => this.adapter.transaction("plain", (tx) => flagStore.listFlags(tx, this.names)),
    };
    this.settings = {
      get: async (key) => {
        assertSettingKey(key);
        const found = await this.adapter.transaction("plain", (tx) => flagStore.readSettings(tx, this.names, [key]));
        return found.get(key) ?? null;
      },
      set: async (key, value) => {
        assertSettingKey(key);
        assertSettingValue(key, value);
        await this.adapter.transaction("plain", (tx) => flagStore.writeSetting(tx, this.names, key, value));
        this.settingCache.set(key, { value, at: this.now().getTime() });
      },
    };
  }

  private async cachedSetting(key: string): Promise<unknown> {
    const at = this.now().getTime();
    const cached = this.settingCache.get(key);
    if (cached && at - cached.at < SETTING_CACHE_MS && at >= cached.at) return cached.value;
    const found = await this.adapter.transaction("plain", (tx) => flagStore.readSettings(tx, this.names, [key]));
    const value = found.get(key) ?? null;
    this.settingCache.set(key, { value, at });
    return value;
  }

  get(name: string): AnyOperation | undefined {
    return this.impls.get(name)?.definition;
  }

  // --- entry points ---

  async call<C extends AnyOperation>(definition: C, input: InputOf<C>, options: CallOptions<Id>): Promise<Outcome<OutputOf<C>>> {
    assertOutside("runtime.call");
    const impl = this.impls.get(definition.name);
    if (!impl) throw new OpError("not_found", { operation: definition.name }, `No operation named ${definition.name} is registered.`);
    return (await this.entry(impl, input, options)) as Outcome<OutputOf<C>>;
  }

  async callByName(name: string, input: unknown, options: CallOptions<Id>): Promise<Outcome> {
    assertOutside("runtime.callByName");
    const impl = this.impls.get(name);
    if (!impl || impl.definition.internal) throw new OpError("not_found", { operation: name });
    return this.entry(impl, input, options);
  }

  private async entry(impl: Implementation<AnyOperation, Db, Id>, input: unknown, options: CallOptions<Id>): Promise<Outcome> {
    const state = this.state(impl.definition, options, false);
    return this.span(impl.definition, state.caller, async () => {
      try {
        return await this.execute(impl, input, state);
      } catch (error) {
        throw this.normalize(impl.definition, error, state.log);
      }
    });
  }

  /** Run one call inside the app's `instrument`, when it has one. */
  private span<T>(definition: AnyOperation, caller: Caller, run: () => Promise<T>): Promise<T> {
    if (!this.instrument) return run();
    return this.instrument({ name: definition.name, kind: definition.kind, surface: caller.surface }, run);
  }

  /**
   * Ask the app's `authorize` about a definition's role and tenant, inside the
   * call's transaction. Nothing to check is a pass; false is `forbidden`.
   */
  private async checkAccess(definition: AnyOperation, state: CallState<Id>, db: Db, input: unknown): Promise<void> {
    const role = accessRole(definition);
    const tenant = definition.tenant;
    if (role === undefined && !tenant) return;
    if (!state.identity) throw new OpError("unauthenticated");
    const requirement: { role?: string; tenant?: { kind: string; id: string; role?: string } } = {};
    if (role !== undefined) requirement.role = role;
    if (tenant) {
      const id = (input as Record<string, unknown> | null)?.[tenant.input];
      if (typeof id !== "string" && typeof id !== "number") {
        throw new OpError("invalid_input", { field: tenant.input }, `Say which ${tenant.kind} this is for, then try again.`);
      }
      requirement.tenant = tenant.role === undefined ? { kind: tenant.kind, id: String(id) } : { kind: tenant.kind, id: String(id), role: tenant.role };
    }
    const authorize = this.authorizer;
    if (!authorize) throw new Error(`${definition.name} needs authorize, which the runtime was created without`);
    const allowed = await authorize({ db, identity: state.identity, caller: state.caller, operation: definition, input }, requirement);
    if (allowed !== true) throw new OpError("forbidden", { operation: definition.name });
  }

  private state(definition: AnyOperation, options: CallOptions<Id>, sub: boolean): CallState<Id> {
    const journalId = crypto.randomUUID();
    const caller = options.caller ?? APP_CALLER;
    return {
      definition,
      identity: options.identity ?? null,
      subject: options.identity?.subject ?? null,
      caller,
      key: options.idempotencyKey ?? null,
      clientIp: options.clientIp ?? null,
      at: this.now(),
      journalId,
      log: childLogger(this.logger, { operation: definition.name, journalId, surface: caller.surface }),
      sub,
    };
  }

  private async execute(impl: Implementation<AnyOperation, Db, Id>, raw: unknown, state: CallState<Id>): Promise<Outcome> {
    const definition = impl.definition;
    if (definition.access !== "public" && !state.identity) throw new OpError("unauthenticated");
    if (!state.sub && !allowsSurface(definition, state.caller.surface)) {
      throw new OpError("forbidden", { surface: state.caller.surface }, `This can't be done from the ${state.caller.surface}. Open the app to do it.`);
    }
    // Before input parsing and any transaction: every attempt counts, and a refused one costs no connection.
    const forget = !state.sub && definition.rateLimit ? await this.limit(definition, state, raw) : null;
    if (!forget) return this.executeCounted(impl, raw, state);
    try {
      return await this.executeCounted(impl, raw, state);
    } catch (error) {
      // Nothing ran to replay: a repeat of this key is a new attempt, and counts.
      forget();
      throw error;
    }
  }

  private async executeCounted(impl: Implementation<AnyOperation, Db, Id>, raw: unknown, state: CallState<Id>): Promise<Outcome> {
    const definition = impl.definition;
    const parsed = definition.input.safeParse(raw);
    if (!parsed.success) throw new OpError("invalid_input", { issues: parsed.error.issues });
    if (!state.sub && state.key !== null && !IDEMPOTENCY_KEY.test(state.key)) {
      throw new OpError("invalid_input", { field: "idempotencyKey" }, "The request key is not valid. Send 1 to 200 visible ASCII characters.");
    }
    if (definition.kind === "read") return this.runRead(impl, parsed.data, state);
    if (definition.kind === "create" && state.key === null) {
      throw new OpError("invalid_input", { field: "idempotencyKey" }, "Creating something needs an Idempotency-Key. Send one and retry with the same key.");
    }
    if (!state.sub && definition.confirm === "outside-app" && state.caller.surface !== "app") {
      return this.storePending(raw, parsed.data, state);
    }
    if (definition.action) return this.runAction(impl, raw, parsed.data, state, null);
    return this.runWrite(impl, raw, parsed.data, state, null);
  }

  /**
   * Count the call against its definition's `rateLimit`, keyed by the user
   * (signed out: the client address) or the client address. A call with no
   * key (no address known, as from a job or an assistant connection) is not
   * counted. A limiter that fails lets the call through and logs the error.
   *
   * A retry is not a new call: a call with an idempotency key that repeats one
   * this process already let through (same operation, caller, key and input)
   * is neither counted nor refused, so it reaches its replay. Returns how to
   * forget a call it counted, for when that call fails: a failed call left
   * nothing to replay, so a repeat of its key is counted again.
   */
  private async limit(definition: AnyOperation, state: CallState<Id>, raw: unknown): Promise<(() => void) | null> {
    const rule = definition.rateLimit!;
    const who = rule.per === "user" && state.subject !== null ? `user:${state.subject}` : state.clientIp ? `ip:${state.clientIp}` : null;
    if (who === null) return null;
    const windowMs = rule.windowSeconds * 1000;
    // The input is part of it: the same key with other input is a different call (and a conflict), never a retry.
    const retry = state.key === null ? null : `${definition.name}|${who}|${state.key}|${await digest(stableJson(raw))}`;
    if (retry !== null && this.wasCounted(windowMs, retry)) return null;
    let verdict: { allowed: boolean; retryAfterSeconds: number };
    try {
      verdict = await this.rateLimiter.hit(`${definition.name}|${who}`, rule.limit, rule.windowSeconds);
    } catch (error) {
      state.log.error("rate limiter failed; the call was let through", describeError(error));
      return null;
    }
    if (!verdict.allowed) {
      const seconds = Number.isFinite(verdict.retryAfterSeconds) ? Math.max(1, Math.ceil(verdict.retryAfterSeconds)) : rule.windowSeconds;
      throw new OpError("rate_limited", { retryAfterSeconds: seconds });
    }
    if (retry === null) return null;
    this.rememberCounted(windowMs, retry);
    return () => this.countedCalls.get(windowMs)?.delete(retry);
  }

  private wasCounted(windowMs: number, retry: string): boolean {
    const calls = this.countedCalls.get(windowMs);
    const expiresAt = calls?.get(retry);
    if (expiresAt === undefined) return false;
    if (expiresAt > this.now().getTime()) return true;
    calls!.delete(retry);
    return false;
  }

  /** Bounded like the limiter's keys: expired entries are swept from the front, and at the cap the oldest goes. */
  private rememberCounted(windowMs: number, retry: string): void {
    const at = this.now().getTime();
    let calls = this.countedCalls.get(windowMs);
    if (!calls) {
      calls = new Map();
      this.countedCalls.set(windowMs, calls);
    }
    calls.delete(retry);
    for (const [key, expiresAt] of calls) {
      if (expiresAt > at) break;
      calls.delete(key);
    }
    while (calls.size >= DEFAULT_MAX_KEYS) calls.delete(calls.keys().next().value as string);
    calls.set(retry, at + windowMs);
  }

  // --- reads and writes ---

  private async runRead(impl: Implementation<AnyOperation, Db, Id>, input: unknown, state: CallState<Id>): Promise<Outcome> {
    const data = await this.adapter.transaction("read", async (tx) => {
      await this.checkAccess(state.definition, state, tx.db, input);
      if (impl === this.appConfigImpl) return this.parseOutput(state.definition, await this.readAppConfig(tx, state));
      const ctx = this.opContext(state, tx, null);
      const returned = await scope.run({ kind: "handler" }, () => (impl.handler as AnyHandler)(input, ctx));
      return this.parseOutput(state.definition, returned);
    });
    return { status: "done", data, journalId: null, replayed: false };
  }

  /** `app.config`: every flag for this caller, and the minimum version and update link for its platform. */
  private async readAppConfig(tx: OpsTx<Db>, state: CallState<Id>): Promise<unknown> {
    const flags: Record<string, boolean> = {};
    for (const flag of await flagStore.listFlags(tx, this.names)) flags[flag.name] = isFlagOn(flag, state.subject);
    const settings = await flagStore.readSettings(tx, this.names, [MINIMUM_APP_VERSION, UPDATE_URL]);
    return {
      flags,
      minimumVersion: platformEntry(settings.get(MINIMUM_APP_VERSION), state.caller.platform),
      updateUrl: platformEntry(settings.get(UPDATE_URL), state.caller.platform),
    };
  }

  /** `ctx.flags`, memoized for one run of a handler. `read` runs the lookup (in the call's transaction, or a short one). */
  private flagReader(subject: string | null, read: (name: string) => Promise<Flag | null>): Flags {
    const seen = new Map<string, Promise<boolean>>();
    return {
      isOn: (name) => {
        let answer = seen.get(name);
        if (!answer) {
          answer = read(name).then((flag) => isFlagOn(flag, subject));
          seen.set(name, answer);
        }
        return answer;
      },
    };
  }

  /**
   * One SERIALIZABLE transaction, retried whole. `approving` is the pending
   * row being approved: it is locked and updated instead of inserted.
   */
  private async runWrite(
    impl: Implementation<AnyOperation, Db, Id>,
    raw: unknown,
    input: unknown,
    state: CallState<Id>,
    approving: store.JournalRow | null,
  ): Promise<Outcome> {
    const definition = state.definition;
    let queued: string[] = [];
    const outcome = await runWithRetry(
      () => {
        queued = [];
        return this.adapter.transaction("write", async (tx): Promise<Outcome> => {
          await this.checkAccess(definition, state, tx.db, input);
          if (approving) {
            const row = await store.findById(tx, this.names, approving.id, { lock: true });
            if (!row || row.status !== "pending") throw new OpError("conflict", { status: row?.status }, "This was already handled.");
          } else if (state.key) {
            const prior = await store.findByKey(tx, this.names, definition.name, state.subject, state.key);
            if (prior) return this.replay(definition, prior, raw);
          }
          const buffer: QueuedEffect[] = [];
          const ctx = this.opContext(state, tx, buffer);
          const returned = await scope.run({ kind: "handler" }, () => (impl.handler as AnyHandler)(input, ctx));
          const { result, inverse } = this.splitUndoable(definition, returned);
          const data = this.parseOutput(definition, result);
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
      operation: state.definition.name,
      kind: state.definition.kind,
      subject: state.subject,
      idempotencyKey: state.key,
      status,
      input: journalInput(state.definition, raw),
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
  private replay(definition: AnyOperation, prior: store.JournalRow, raw: unknown): Outcome {
    const outcome = this.replayOrNull(definition, prior, raw);
    if (!outcome) {
      const error = (prior.error ?? {}) as { code?: string; details?: unknown };
      throw new OpError(error.code ?? "internal", error.details);
    }
    return outcome;
  }

  private replayOrNull(definition: AnyOperation, prior: store.JournalRow, raw: unknown): Outcome | null {
    if (stableJson(prior.input) !== stableJson(journalInput(definition, raw))) {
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

  private splitUndoable(definition: AnyOperation, returned: unknown): { result: unknown; inverse: store.StoredInverse | null } {
    if (!definition.undoable) return { result: returned, inverse: null };
    const value = returned as { result?: unknown; inverse?: Inverse } | null;
    const inv = value?.inverse;
    if (!value || !inv || !isOperation(inv.operation) || !inv.guard) {
      throw new Error(`${definition.name} is undoable but its handler returned no { result, inverse }`);
    }
    if (!this.impls.has(inv.operation.name)) throw new Error(`inverse operation ${inv.operation.name} is not registered`);
    if (!this.versions[inv.guard.resource]) throw new Error(`no version check is registered for resource "${inv.guard.resource}"`);
    const checked = inv.operation.input.safeParse(inv.input);
    if (!checked.success) throw new OutputMismatch(`${definition.name} (inverse input)`, checked.error.issues);
    return {
      result: value.result,
      inverse: { operation: inv.operation.name, input: inv.input, guard: { ...inv.guard } },
    };
  }

  private parseOutput(definition: AnyOperation, value: unknown): unknown {
    const parsed = definition.output.safeParse(value);
    if (!parsed.success) throw new OutputMismatch(definition.name, parsed.error.issues);
    return parsed.data;
  }

  private opContext(state: CallState<Id>, tx: OpsTx<Db>, buffer: QueuedEffect[] | null): OpContext<AnyOperation, Db, Id> {
    return {
      db: tx.db,
      query: (text, params) => tx.query(text, params),
      identity: state.identity as Id,
      caller: state.caller,
      now: () => state.at,
      log: state.log,
      journalId: state.definition.kind === "read" ? null : state.journalId,
      flags: this.flagReader(state.subject, (name) => flagStore.readFlag(tx, this.names, name)),
      effects: {
        enqueue: (effect, input, options) => {
          if (!buffer) throw new Error(`${state.definition.name} is a read and cannot queue effects`);
          return this.bufferEffect(buffer, effect, input, options);
        },
      },
      refuse: (code, details) => new OpError(code, details, refusalMessage(state.definition, code)),
    };
  }

  // --- confirmation ---

  private async storePending(raw: unknown, input: unknown, state: CallState<Id>): Promise<Outcome> {
    return runWithRetry(
      () =>
        this.adapter.transaction("write", async (tx): Promise<Outcome> => {
          // Refuse now what approval would refuse anyway, so no one is asked to approve it.
          await this.checkAccess(state.definition, state, tx.db, input);
          if (state.key) {
            const prior = await store.findByKey(tx, this.names, state.definition.name, state.subject, state.key);
            if (prior) return this.replay(state.definition, prior, raw);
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
    let definition: AnyOperation | undefined;
    const log = childLogger(this.logger, { journalId, step: "approve" });
    try {
      const row = await this.ownedRow(journalId, options, true);
      const impl = this.impls.get(row.operation);
      if (!impl) throw new Error(`journal row names unknown operation ${row.operation}`);
      definition = impl.definition;
      if (row.status !== "pending") throw new OpError("conflict", { status: row.status }, "This was already handled.");
      if (row.expiresAt !== null && row.expiresAt <= this.now().getTime()) {
        await this.adapter.transaction("plain", (tx) =>
          store.updateJournal(tx, this.names, row.id, { status: "expired", at: this.now() }),
        );
        throw new OpError("conflict", { reason: "expired" }, "This waited too long for approval. Ask again.");
      }
      const parsed = definition.input.safeParse(row.input);
      if (!parsed.success) throw new OutputMismatch(`${row.operation} (stored input)`, parsed.error.issues);
      const state: CallState<Id> = {
        ...this.state(definition, { ...options, idempotencyKey: row.idempotencyKey }, false),
        journalId: row.id,
      };
      try {
        const approved = definition;
        return await this.span(approved, state.caller, () =>
          approved.action ? this.runAction(impl, row.input, parsed.data, state, row) : this.runWrite(impl, row.input, parsed.data, state, row),
        );
      } catch (error) {
        const refusal = this.normalize(definition, error, log);
        // A refusal a retry cannot change takes the row off the pending list;
        // a transient one (busy, internal, rate_limited) leaves it pending to approve again.
        if (!definition.action && isPermanentRefusal(definition, refusal.code)) {
          await this.adapter
            .transaction("plain", (tx) =>
              store.updateJournal(tx, this.names, row.id, { status: "failed", error: refusal.toJSON(), at: this.now() }),
            )
            .catch((cause) => log.error("could not record a failed approval", describeError(cause)));
        }
        throw refusal;
      }
    } catch (error) {
      throw this.normalize(definition, error, log);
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
      title: this.impls.get(row.operation)?.definition.title ?? row.operation,
      input: row.input,
      surface: row.surface,
      createdAt: new Date(row.createdAt).toISOString(),
      expiresAt: new Date(row.expiresAt ?? row.createdAt).toISOString(),
    }));
  }

  // --- undo ---

  async undo(journalId: string, options: CallOptions<Id>): Promise<Outcome> {
    assertOutside("runtime.undo");
    let definition: AnyOperation | undefined;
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
      definition = impl.definition;
      const state = this.state(definition, { ...options, idempotencyKey: null }, false);
      if (!allowsSurface(definition, state.caller.surface)) {
        throw new OpError("forbidden", { surface: state.caller.surface }, `This can't be undone from the ${state.caller.surface}. Open the app to undo it.`);
      }
      const parsed = definition.input.safeParse(inv.input);
      if (!parsed.success) throw new OutputMismatch(`${inv.operation} (stored inverse input)`, parsed.error.issues);

      let queued: string[] = [];
      const outcome = await this.span(definition, state.caller, () => runWithRetry(() => {
        queued = [];
        return this.adapter.transaction("write", async (tx): Promise<Outcome> => {
          await this.checkAccess(definition!, state, tx.db, parsed.data);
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
          const { result, inverse } = this.splitUndoable(definition!, returned);
          const data = this.parseOutput(definition!, result);
          await store.insertJournal(tx, this.names, this.journalRow(state, inv.input, "done", { result: data, inverse }));
          await store.updateJournal(tx, this.names, original.id, { status: "undone", undoneBy: state.journalId, at: state.at });
          await this.flushEffects(tx, buffer, state.journalId, state.at);
          queued = buffer.map((effect) => effect.id);
          return { status: "done", data, journalId: state.journalId, replayed: false };
        });
      }, this.retry));
      this.afterCommit(queued);
      return outcome;
    } catch (error) {
      throw this.normalize(definition, error, log);
    }
  }

  // --- actions ---

  private async runAction(
    impl: Implementation<AnyOperation, Db, Id>,
    raw: unknown,
    input: unknown,
    state: CallState<Id>,
    approving: store.JournalRow | null,
  ): Promise<Outcome> {
    const definition = state.definition;
    const claim = await this.adapter.transaction(
      "plain",
      async (tx): Promise<{ kind: "claimed"; journalId: string } | { kind: "replay"; outcome: Outcome }> => {
        // An action holds no transaction while it runs, so its own check runs in the claim.
        await this.checkAccess(definition, state, tx.db, input);
        if (approving) {
          const row = await store.findById(tx, this.names, approving.id, { lock: true });
          if (!row || row.status !== "pending") throw new OpError("conflict", { status: row?.status }, "This was already handled.");
          await store.updateJournal(tx, this.names, row.id, { status: "running", claimed: true, at: state.at });
          return { kind: "claimed", journalId: row.id };
        }
        const inserted = await store.insertJournal(tx, this.names, this.journalRow(state, raw, "running", { claimed: true }), true);
        if (inserted) return { kind: "claimed", journalId: state.journalId };
        const prior = await store.findByKey(tx, this.names, definition.name, state.subject, state.key ?? "", { lock: true });
        if (!prior) throw new Error("idempotency key conflict without a row");
        const stale = prior.status === "running" && (prior.claimedAt ?? 0) <= state.at.getTime() - this.actionLeaseMs;
        if (prior.status === "failed" || stale) {
          if (stableJson(prior.input) !== stableJson(raw)) return { kind: "replay", outcome: this.replay(definition, prior, raw) };
          await store.updateJournal(tx, this.names, prior.id, { status: "running", claimed: true, at: state.at });
          return { kind: "claimed", journalId: prior.id };
        }
        return { kind: "replay", outcome: this.replay(definition, prior, raw) };
      },
    );
    if (claim.kind === "replay") return claim.outcome;

    const journalId = claim.journalId;
    const log = childLogger(state.log, { journalId });
    let step = 0;
    const ctx: ActionContext<AnyOperation, Id> = {
      identity: state.identity as Id,
      caller: state.caller,
      now: () => state.at,
      log,
      flags: this.flagReader(state.subject, (name) =>
        this.adapter.transaction("plain", (tx) => flagStore.readFlag(tx, this.names, name)),
      ),
      journalId,
      idempotencyKey: state.key,
      refuse: (code, details) => new OpError(code, details, refusalMessage(definition, code)),
      run: async (operation, subInput) => {
        step += 1;
        const sub = this.impls.get((operation as AnyOperation).name);
        if (!sub) throw new Error(`ctx.run: ${(operation as AnyOperation).name} is not registered`);
        if (sub.definition.action) throw new Error("ctx.run cannot run another action");
        // A derived key makes a repeat of the action replay the steps it already committed.
        const key = sub.definition.kind === "read" ? null : `${state.key ?? journalId}~${step}`;
        const subState = this.state(sub.definition, { identity: state.identity, caller: state.caller, idempotencyKey: key }, true);
        const outcome = await this.span(sub.definition, state.caller, () => this.execute(sub, subInput, subState));
        if (outcome.status !== "done") throw new Error(`ctx.run: ${sub.definition.name} did not complete`);
        return outcome.data as never;
      },
    };
    try {
      const returned = await scope.run({ kind: "action" }, () => (impl.handler as AnyHandler)(input, ctx));
      const data = this.parseOutput(definition, returned);
      await this.adapter.transaction("plain", (tx) =>
        store.updateJournal(tx, this.names, journalId, { status: "done", result: data, at: this.now() }),
      );
      return { status: "done", data, journalId, replayed: false };
    } catch (error) {
      const refusal = this.normalize(definition, error, log);
      // An approved action that failed for a transient reason goes back to pending.
      const status = approving && !isPermanentRefusal(definition, refusal.code) ? "pending" : "failed";
      await this.adapter
        .transaction("plain", (tx) =>
          store.updateJournal(tx, this.names, journalId, { status, error: refusal.toJSON(), at: this.now() }),
        )
        .catch((cause) => log.error("could not record a failed action", describeError(cause)));
      throw refusal;
    }
  }

  // --- outbox ---

  private bufferEffect<I extends z.ZodType>(
    buffer: QueuedEffect[],
    effect: Effect<I>,
    input: z.input<I>,
    { delaySeconds = 0 }: EnqueueOptions = {},
  ): string {
    if (!Number.isFinite(delaySeconds) || delaySeconds < 0) throw new RangeError("delaySeconds must be finite and nonnegative");
    if (this.effects.get(effect.name) !== effect) throw new Error(`effect ${effect.name} is not registered with the runtime`);
    const checked = effect.input.safeParse(input);
    if (!checked.success) throw new OutputMismatch(`effect ${effect.name} (input)`, checked.error.issues);
    const id = crypto.randomUUID();
    buffer.push({ id, effect: effect.name, input, delayMs: Math.ceil(delaySeconds * 1000) });
    return id;
  }

  private async flushEffects(tx: OpsTx<Db>, buffer: QueuedEffect[], journalId: string | null, at: Date): Promise<void> {
    for (const effect of buffer) {
      // Saturate at the last JavaScript date for very large finite delays.
      const nextAttemptAt = new Date(Math.min(8.64e15, at.getTime() + effect.delayMs));
      await store.insertOutbox(tx, this.names, { ...effect, journalId, at, nextAttemptAt });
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
   * Claim one due row (or the given one) for a lease, in one short
   * transaction: `for update skip locked` hides a row another instance is
   * claiming, and a row whose lease has not run out is not due. The claim
   * counts the attempt, so a delivery whose process dies still uses one up;
   * a row whose lease ran out with no attempts left is marked dead here.
   */
  private async claim(id?: string): Promise<
    { kind: "claimed"; row: store.OutboxRow; effect: Effect | undefined; maxAttempts: number } | { kind: "dead"; row: store.OutboxRow } | null
  > {
    return this.adapter.transaction("plain", async (tx) => {
      const at = this.now();
      const row = await store.lockDueOutbox(tx, this.names, at, id);
      if (!row) return null;
      const effect = this.effects.get(row.effect);
      const maxAttempts = effect?.maxAttempts ?? this.outboxMaxAttempts;
      // A lease that ran out unsettled: the delivery holding it never finished.
      const abandoned = row.claimedUntil !== null;
      if (abandoned && row.attempts >= maxAttempts) {
        await store.settleOutbox(tx, this.names, row.id, {
          claimedAttempts: row.attempts,
          status: "dead",
          lastError: LEASE_EXPIRED,
          nextAttemptAt: at,
          at,
        });
        return { kind: "dead", row: { ...row, status: "dead", lastError: LEASE_EXPIRED } };
      }
      const attempts = row.attempts + 1;
      const lastError = abandoned ? LEASE_EXPIRED : row.lastError;
      const claimedUntil = new Date(at.getTime() + this.leaseMs);
      await store.claimOutbox(tx, this.names, row.id, { attempts, claimedUntil, lastError });
      return { kind: "claimed", row: { ...row, attempts, claimedUntil: claimedUntil.getTime(), lastError }, effect, maxAttempts };
    });
  }

  /**
   * Deliver one due row (or the given one): claim it, run its effect holding
   * no transaction and no connection, then settle it in a second short
   * transaction (delivered, retried after a backoff, or dead). The settle only
   * applies while the claim is still this one, so a delivery that outlived its
   * lease cannot overwrite the row another delivery has since claimed.
   */
  private async deliverOne(id?: string): Promise<"none" | "lost" | "delivered" | "retried" | "dead"> {
    const claim = await this.claim(id);
    if (!claim) return "none";
    if (claim.kind === "dead") {
      this.logger.error("effect is dead", { effect: claim.row.effect, outboxId: claim.row.id, attempt: claim.row.attempts, error: LEASE_EXPIRED });
      return "dead";
    }
    const { row, effect, maxAttempts } = claim;
    const attempt = row.attempts;
    const buffer: QueuedEffect[] = [];
    let failure: string | null = null;
    let permanent = false;
    try {
      if (!effect) throw new Error(`no effect named ${row.effect} is registered`);
      const input = effect.input.parse(row.input);
      await scope.exit(() => effect.handler(input, {
        id: row.id,
        attempt,
        enqueue: (child, value, options) => this.bufferEffect(buffer, child, value, options),
      }));
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      permanent = error instanceof PermanentEffectError;
    }
    const at = this.now();
    const dead = failure !== null && (permanent || attempt >= maxAttempts);
    const status = failure === null ? "delivered" : dead ? "dead" : "queued";
    const settled = await this.adapter.transaction("plain", async (tx) => {
      const updated = await store.settleOutbox(tx, this.names, row.id, {
        claimedAttempts: attempt,
        status,
        lastError: failure,
        nextAttemptAt: failure === null ? at : new Date(at.getTime() + this.backoffMs(attempt)),
        at,
      });
      if (updated && failure === null) await this.flushEffects(tx, buffer, row.journalId, at);
      return updated;
    });
    if (!settled) {
      this.logger.warn("delivery finished after its lease ran out; the row was claimed again", { effect: row.effect, outboxId: row.id, attempt });
      return "lost";
    }
    if (failure !== null) {
      this.logger[dead ? "error" : "warn"](dead ? "effect is dead" : "effect failed; will retry", {
        effect: row.effect,
        outboxId: row.id,
        attempt,
        error: failure,
      });
      return dead ? "dead" : "retried";
    }
    // What this delivery queued goes out at once, as after a call's own commit.
    // A sweep (no id) takes those rows on its next turn instead.
    if (id) this.afterCommit(buffer.map((child) => child.id));
    return "delivered";
  }

  async sweep({ limit = 100 }: { limit?: number } = {}): Promise<SweepResult> {
    assertOutside("runtime.sweep");
    const result: SweepResult = { delivered: 0, retried: 0, dead: 0 };
    for (let i = 0; i < limit; i++) {
      const outcome = await this.deliverOne();
      if (outcome === "none") break;
      if (outcome !== "lost") result[outcome] += 1;
    }
    return result;
  }

  // --- retention and timers ---

  async prune(): Promise<PruneResult> {
    assertOutside("runtime.prune");
    const at = this.now();
    const before = (ms: number) => new Date(at.getTime() - ms);
    return this.adapter.transaction("plain", async (tx) => ({
      journal: await store.pruneJournal(tx, this.names, before(this.retention.journalMs), at),
      delivered: await store.pruneOutbox(tx, this.names, "delivered", before(this.retention.deliveredMs)),
      dead: await store.pruneOutbox(tx, this.names, "dead", before(this.retention.deadMs)),
    }));
  }

  start(options: StartOptions = {}): void {
    assertOutside("runtime.start");
    if (this.timers) throw new Error("@mrmeg/ops: the runtime is already started; call stop() first");
    const sweepEveryMs = positive("sweepEveryMs", options.sweepEveryMs, DEFAULT_SWEEP_EVERY_MS);
    const pruneEveryMs = positive("pruneEveryMs", options.pruneEveryMs, DEFAULT_PRUNE_EVERY_MS);
    let sweeping = false;
    let pruning = false;
    const tick = (busy: () => boolean, setBusy: (value: boolean) => void, label: string, run: () => Promise<unknown>) => () => {
      if (busy()) return;
      setBusy(true);
      const done: Promise<void> = run()
        .then(
          () => undefined,
          (error) => this.logger.error(`${label} failed`, describeError(error)),
        )
        .finally(() => {
          setBusy(false);
          this.ticks.delete(done);
        });
      this.ticks.add(done);
    };
    // Outside any caller's scope, so a tick never looks like a nested call.
    this.timers = scope.exit(() => ({
      sweep: setInterval(tick(() => sweeping, (value) => (sweeping = value), "sweep", () => this.sweep()), sweepEveryMs),
      prune: setInterval(tick(() => pruning, (value) => (pruning = value), "prune", () => this.prune()), pruneEveryMs),
    }));
    unref(this.timers.sweep);
    unref(this.timers.prune);
  }

  async stop(): Promise<void> {
    if (this.timers) {
      clearInterval(this.timers.sweep);
      clearInterval(this.timers.prune);
      this.timers = null;
    }
    while (this.ticks.size > 0) await Promise.all([...this.ticks]);
    await this.idle();
  }

  // --- errors ---

  /**
   * Every failure leaves as an `OpError`. A declared or built-in refusal
   * passes with the definition's sentence; anything else (an undeclared code,
   * a bug, a broken result) becomes `internal` with a reference id, and the
   * detail goes to the log only.
   */
  private normalize(definition: AnyOperation | undefined, error: unknown, log: Logger): OpError {
    if (isOpError(error)) {
      if (isKnownCode(definition, error.code)) {
        const declared = definition?.errors?.[error.code];
        if (declared) return new OpError(error.code, error.details, declared);
        return error;
      }
      const reference = crypto.randomUUID();
      log.error("undeclared refusal code", { reference, code: error.code });
      return new OpError("internal", { reference });
    }
    const reference = crypto.randomUUID();
    log.error("operation failed", { reference, ...(definition?.sensitiveInput ? {} : describeError(error)) });
    return new OpError("internal", { reference });
  }
}
