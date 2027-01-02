/**
 * Operation definitions: what an operation is, as data, with no server code.
 *
 * A definitions file imports only this module and zod, so the app, the server,
 * the assistant tool list and tests can all import it. The handler is bound
 * separately with `implement` from `@mrmeg/ops/server`.
 */
import type * as z from "zod";

import { BUILTIN_REFUSALS, isBuiltinCode, type BuiltinCode } from "./errors";

export type OpKind = "read" | "create" | "update" | "delete";
export type Surface = "app" | "assistant" | "siri" | "widget";
export const SURFACES: readonly Surface[] = ["app", "assistant", "siri", "widget"];
/**
 * Who may call: anyone, any signed-in user, or a signed-in user holding a
 * role. A role is checked by the runtime's `authorize`, inside the transaction.
 */
export type Access = "public" | "user" | { readonly role: string };
export type ConfirmMode = "never" | "outside-app";
/** `"queue"`: the app may hold the call while offline and send it later. */
export type OfflineMode = "queue";

/**
 * A tenant check: the call acts inside the tenant whose id is in the input
 * field `input`, and `authorize` decides whether the caller belongs to it
 * (holding `role` there, when set).
 */
export interface TenantAccess {
  /** What a tenant is in this app: `"team"`, `"workspace"`, `"household"`. */
  readonly kind: string;
  /** The top-level input field that carries the tenant id. */
  readonly input: string;
  /** A role the caller must hold in that tenant. */
  readonly role?: string;
}

export interface CacheLifetime {
  /** Seconds any cache, shared ones included, may serve the response. */
  readonly maxAge: number;
  /** Seconds a stale response may still be served while it is refetched. */
  readonly staleWhileRevalidate?: number;
}

/**
 * At most `limit` calls per `windowSeconds`, counted per signed-in user (an
 * anonymous caller by client address) or per client address. Checked by the
 * runtime before the transaction opens; a call over the limit is `rate_limited`.
 */
export interface RateLimit {
  readonly per: "user" | "ip";
  readonly limit: number;
  readonly windowSeconds: number;
}

export interface OperationDef {
  /** `domain.verb`, unique within a runtime. */
  readonly name: `${string}.${string}`;
  readonly title: string;
  /** Required once `surfaces` includes `"assistant"`: the model reads it to pick the tool. */
  readonly description?: string;
  readonly kind: OpKind;
  /** True when the operation reaches outside this app (payments, email, third-party APIs). */
  readonly openWorld: boolean;
  /** A delete always is; set it for an update that destroys something (cancelling, archiving). */
  readonly destructive?: boolean;
  readonly input: z.ZodType;
  /** Also the field allowlist: the server parses every result through it and strips unknown fields. */
  readonly output: z.ZodType;
  readonly access: Access;
  /** Checked by the runtime's `authorize`, inside the transaction, before the handler. Needs a signed-in caller. */
  readonly tenant?: TenantAccess;
  /** Surfaces beyond the app, which is always allowed. */
  readonly surfaces?: readonly Surface[];
  readonly tags?: readonly string[];
  /** The handler returns `{ result, inverse }`; the runtime stores the inverse for `undo`. */
  readonly undoable?: boolean;
  /** `"outside-app"`: a call from any other surface waits for the user to approve it in the app. */
  readonly confirm?: ConfirmMode;
  /** The refusals the handler may raise: code -> one sentence saying what to do next. */
  readonly errors?: { readonly [code: string]: string };
  /** Public reads only: how long a response may be cached. */
  readonly cache?: CacheLifetime;
  /** An action: no transaction, may call outside services, runs operations with `ctx.run`. */
  readonly action?: boolean;
  /** Not served over HTTP or listed as a tool: only reachable through `ctx.run` from an action. */
  readonly internal?: boolean;
  /** The read definitions this write makes stale: a client refetches them after it succeeds. */
  readonly invalidates?: readonly AnyOperation[];
  /** Metadata for the app's offline queue. Only a write that is not tagged money may set it. */
  readonly offline?: OfflineMode;
  /** Calls allowed per user or per client address in a window, checked before the transaction opens. */
  readonly rateLimit?: RateLimit;
  /** Journal only a digest of the input for a transactional write without confirmation or undo. */
  readonly sensitiveInput?: true;
}

export type Operation<D extends OperationDef = OperationDef> = D & {
  readonly destructive: boolean;
  readonly "~ops": "operation";
};

export type AnyOperation = Operation<OperationDef>;

/** What a caller passes. */
export type InputOf<C extends AnyOperation> = z.input<C["input"]>;
/** What the handler receives (after parsing). */
export type ParsedInputOf<C extends AnyOperation> = z.output<C["input"]>;
/** What a caller gets back. */
export type OutputOf<C extends AnyOperation> = z.output<C["output"]>;
/** The refusal codes the definition declares. */
export type CodesOf<C> = C extends { readonly errors: infer E } ? Extract<keyof E, string> : never;
/** Every code a caller of the definition can see. */
export type RefusalCodeOf<C> = CodesOf<C> | BuiltinCode;

// --- define-time checks that TypeScript can express --------------------------

type Includes<List, Item> = List extends readonly (infer E)[] ? (Item extends E ? true : false) : false;

/**
 * A type that no literal satisfies, carrying the rule in its name. Intersecting
 * a property with it (instead of with a disjoint literal) keeps the error on
 * that property; a disjoint literal would collapse the whole definition to
 * `never` and report every line.
 */
type Rule<Message extends string> = { readonly "~rule": Message };

type DescriptionCheck<D> =
  D extends { readonly surfaces: infer S }
    ? Includes<S, "assistant"> extends true
      ? D extends { readonly description: string }
        ? unknown
        : { readonly surfaces: Rule<"the assistant surface requires a description"> }
      : unknown
    : unknown;

type MoneyCheck<D> =
  D extends { readonly tags: infer T; readonly surfaces: infer S }
    ? Includes<T, "money"> extends true
      ? Includes<S, "assistant"> extends true
        ? { readonly surfaces: Rule<"a definition tagged money may not list the assistant surface"> }
        : unknown
      : unknown
    : unknown;

type DeleteCheck<D> = D extends { readonly kind: "delete"; readonly destructive: false }
  ? { readonly destructive: Rule<"a delete is always destructive"> }
  : unknown;

type ReadCheck<D> = D extends { readonly kind: "read" }
  ? (D extends { readonly undoable: true } ? { readonly undoable: Rule<"a read cannot be undoable"> } : unknown) &
      (D extends { readonly confirm: "outside-app" } ? { readonly confirm: Rule<"a read cannot require confirmation"> } : unknown) &
      (D extends { readonly action: true } ? { readonly action: Rule<"an action cannot be a read"> } : unknown)
  : unknown;

type CacheCheck<D> = D extends { readonly cache: object }
  ? D extends { readonly kind: "read"; readonly access: "public" }
    ? unknown
    : { readonly cache: Rule<"only a public read may declare a cache lifetime"> }
  : unknown;

type InvalidatesCheck<D> = D extends { readonly invalidates: infer L }
  ? D extends { readonly kind: "read" }
    ? { readonly invalidates: Rule<"a read makes nothing stale"> }
    : L extends readonly { readonly kind: "read" }[]
      ? unknown
      : { readonly invalidates: Rule<"invalidates lists read definitions only"> }
  : unknown;

type OfflineCheck<D> = D extends { readonly offline: "queue" }
  ? D extends { readonly kind: "read" }
    ? { readonly offline: Rule<"a read cannot be queued offline"> }
    : D extends { readonly tags: infer T }
      ? Includes<T, "money"> extends true
        ? { readonly offline: Rule<"a definition tagged money cannot be queued offline"> }
        : unknown
      : unknown
  : unknown;

type TenantCheck<D> = D extends { readonly tenant: { readonly input: infer K }; readonly input: infer I extends z.ZodType }
  ? D extends { readonly access: "public" }
    ? { readonly tenant: Rule<"a tenant check needs a signed-in caller: set access to user or a role"> }
    : K extends keyof z.input<I>
      ? unknown
      : { readonly tenant: Rule<"tenant.input must name a field of the input"> }
  : unknown;

export type DefChecks<D> = DescriptionCheck<D> &
  MoneyCheck<D> &
  DeleteCheck<D> &
  ReadCheck<D> &
  CacheCheck<D> &
  InvalidatesCheck<D> &
  OfflineCheck<D> &
  TenantCheck<D>;

// --- runtime checks ------------------------------------------------------------

const NAME = /^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$/;
const CODE = /^[a-z][a-z0-9_]*$/;

function fail(name: string, message: string): never {
  throw new Error(`@mrmeg/ops: operation "${name}": ${message}`);
}

function isSchema(value: unknown): value is z.ZodType {
  return typeof value === "object" && value !== null && typeof (value as { safeParse?: unknown }).safeParse === "function";
}

/**
 * Define an operation definition. Every rule TypeScript cannot express is
 * checked here, so a bad definition fails at import time, not on first call.
 */
export function defineOperation<const D extends OperationDef>(checked: D & DefChecks<D>): Operation<D> {
  const def: OperationDef = checked;
  const name = String(def.name);
  if (!NAME.test(name)) fail(name, "name must be `domain.verb` in lowerCamelCase, like `events.create`");
  if (!def.title?.trim()) fail(name, "title is required");
  if (!isSchema(def.input) || !isSchema(def.output)) fail(name, "input and output must be zod schemas");
  const surfaces = def.surfaces ?? [];
  for (const surface of surfaces) {
    if (!(["app", "assistant", "siri", "widget"] as const).includes(surface)) fail(name, `unknown surface "${surface}"`);
  }
  if (surfaces.includes("assistant") && !def.description?.trim()) {
    fail(name, "description is required once surfaces include the assistant");
  }
  if (def.tags?.includes("money") && surfaces.includes("assistant")) {
    fail(name, "a definition tagged money may not list the assistant surface");
  }
  if (def.kind === "delete" && def.destructive === false) fail(name, "a delete is always destructive");
  if (def.kind === "read") {
    if (def.undoable) fail(name, "a read cannot be undoable");
    if (def.confirm === "outside-app") fail(name, "a read cannot require confirmation");
    if (def.action) fail(name, "an action cannot be a read");
  }
  if (def.cache) {
    if (def.kind !== "read" || def.access !== "public") fail(name, "only a public read may declare a cache lifetime");
    if (!Number.isInteger(def.cache.maxAge) || def.cache.maxAge < 0) fail(name, "cache.maxAge must be whole seconds");
  }
  if (def.sensitiveInput && (def.kind === "read" || def.action || def.confirm === "outside-app" || def.undoable)) {
    fail(name, "sensitiveInput requires a transactional write without confirmation or undo");
  }
  // The offline queue keeps the input on the device as it was typed.
  if (def.sensitiveInput && def.offline !== undefined) fail(name, "sensitiveInput cannot be queued offline");
  if (def.action && def.undoable) fail(name, "an action cannot be undoable (undo the operations it ran instead)");
  const access: unknown = def.access;
  const role = typeof access === "object" && access !== null ? (access as { role?: unknown }).role : undefined;
  if (access !== "public" && access !== "user" && (typeof role !== "string" || !role.trim())) {
    fail(name, 'access must be "public", "user" or { role: "<role>" }');
  }
  if (def.tenant) {
    const { kind, input, role: tenantRole } = def.tenant;
    if (typeof kind !== "string" || !kind.trim()) fail(name, "tenant.kind is required");
    if (typeof input !== "string" || !input.trim()) fail(name, "tenant.input must name the input field that carries the tenant id");
    if (tenantRole !== undefined && (typeof tenantRole !== "string" || !tenantRole.trim())) fail(name, "tenant.role must be a role name");
    if (def.access === "public") fail(name, 'a tenant check needs a signed-in caller: set access to "user" or a role');
    const shape = (def.input as { shape?: unknown }).shape;
    if (shape && typeof shape === "object" && !Object.prototype.hasOwnProperty.call(shape, input)) {
      fail(name, `tenant.input "${input}" is not a field of the input`);
    }
  }
  if (def.invalidates !== undefined) {
    if (def.kind === "read") fail(name, "a read makes nothing stale; only a write lists invalidates");
    for (const stale of def.invalidates) {
      if (!isOperation(stale)) fail(name, "invalidates lists definitions from defineOperation()");
      if (stale.kind !== "read") fail(name, `invalidates lists read definitions only ("${stale.name}" is a ${stale.kind})`);
    }
  }
  if (def.offline !== undefined) {
    if (def.offline !== "queue") fail(name, 'offline must be "queue"');
    if (def.kind === "read") fail(name, "a read cannot be queued offline");
    if (def.tags?.includes("money")) fail(name, "a definition tagged money cannot be queued offline");
  }
  if (def.internal && surfaces.length > 0) fail(name, "an internal operation has no surfaces");
  if (def.rateLimit !== undefined) {
    const { per, limit, windowSeconds } = def.rateLimit;
    if (per !== "user" && per !== "ip") fail(name, 'rateLimit.per must be "user" or "ip"');
    if (!Number.isInteger(limit) || limit < 1) fail(name, "rateLimit.limit must be a whole number of calls, at least 1");
    if (!Number.isInteger(windowSeconds) || windowSeconds < 1) fail(name, "rateLimit.windowSeconds must be whole seconds, at least 1");
    if (def.internal) fail(name, "an internal operation is only run by an action's ctx.run, which is never rate limited; limit the action instead");
  }
  for (const [code, sentence] of Object.entries(def.errors ?? {})) {
    if (!CODE.test(code)) fail(name, `refusal code "${code}" must be snake_case`);
    if (typeof sentence !== "string" || !sentence.trim()) fail(name, `refusal "${code}" needs a sentence`);
  }
  return Object.freeze({
    ...def,
    destructive: def.kind === "delete" || def.destructive === true,
    "~ops": "operation",
  }) as Operation<D>;
}

export function isOperation(value: unknown): value is AnyOperation {
  return typeof value === "object" && value !== null && (value as { "~ops"?: unknown })["~ops"] === "operation";
}

/** The role `access` names, if any. */
export function accessRole(definition: AnyOperation): string | undefined {
  return typeof definition.access === "object" ? definition.access.role : undefined;
}

/** The app is always allowed; other surfaces only when listed. Internal operations allow none. */
export function allowsSurface(definition: AnyOperation, surface: Surface): boolean {
  if (definition.internal) return false;
  return surface === "app" || (definition.surfaces ?? []).includes(surface);
}

/** The sentence for a code: the definition's own, else the built-in one. */
export function refusalMessage(definition: AnyOperation | undefined, code: string): string {
  const declared = definition?.errors?.[code];
  if (declared) return declared;
  return isBuiltinCode(code) ? BUILTIN_REFUSALS[code].message : code;
}

/** A code the definition may surface to a caller: declared, or built in. */
export function isKnownCode(definition: AnyOperation | undefined, code: string): boolean {
  return isBuiltinCode(code) || Object.prototype.hasOwnProperty.call(definition?.errors ?? {}, code);
}
