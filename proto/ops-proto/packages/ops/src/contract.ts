/**
 * Operation contracts: what an operation is, as data, with no server code.
 *
 * A contracts file imports only this module and zod, so the app, the server,
 * the assistant tool list and tests can all import it. The handler is bound
 * separately with `implement` from `@mrmeg/ops/server`.
 */
import type * as z from "zod";

import { BUILTIN_REFUSALS, isBuiltinCode, type BuiltinCode } from "./errors.ts";

export type OpKind = "read" | "create" | "update" | "delete";
export type Surface = "app" | "assistant" | "siri" | "widget";
export const SURFACES: readonly Surface[] = ["app", "assistant", "siri", "widget"];
export type Access = "public" | "user";
export type ConfirmMode = "never" | "outside-app";

export interface CacheLifetime {
  /** Seconds any cache, shared ones included, may serve the response. */
  readonly maxAge: number;
  /** Seconds a stale response may still be served while it is refetched. */
  readonly staleWhileRevalidate?: number;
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
}

export type Contract<D extends OperationDef = OperationDef> = D & {
  readonly destructive: boolean;
  readonly "~ops": "contract";
};

export type AnyContract = Contract<OperationDef>;

/** What a caller passes. */
export type InputOf<C extends AnyContract> = z.input<C["input"]>;
/** What the handler receives (after parsing). */
export type ParsedInputOf<C extends AnyContract> = z.output<C["input"]>;
/** What a caller gets back. */
export type OutputOf<C extends AnyContract> = z.output<C["output"]>;
/** The refusal codes the contract declares. */
export type CodesOf<C> = C extends { readonly errors: infer E } ? Extract<keyof E, string> : never;
/** Every code a caller of the contract can see. */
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
        ? { readonly surfaces: Rule<"a contract tagged money may not list the assistant surface"> }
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

export type DefChecks<D> = DescriptionCheck<D> & MoneyCheck<D> & DeleteCheck<D> & ReadCheck<D> & CacheCheck<D>;

// --- runtime checks ------------------------------------------------------------

const NAME = /^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$/;
const CODE = /^[a-z][a-z0-9_]*$/;

function fail(name: string, message: string): never {
  throw new Error(`@mrmeg/ops: contract "${name}": ${message}`);
}

function isSchema(value: unknown): value is z.ZodType {
  return typeof value === "object" && value !== null && typeof (value as { safeParse?: unknown }).safeParse === "function";
}

/**
 * Define an operation contract. Every rule TypeScript cannot express is
 * checked here, so a bad contract fails at import time, not on first call.
 */
export function defineOperation<const D extends OperationDef>(checked: D & DefChecks<D>): Contract<D> {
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
    fail(name, "a contract tagged money may not list the assistant surface");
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
  if (def.action && def.undoable) fail(name, "an action cannot be undoable (undo the operations it ran instead)");
  if (def.internal && surfaces.length > 0) fail(name, "an internal operation has no surfaces");
  for (const [code, sentence] of Object.entries(def.errors ?? {})) {
    if (!CODE.test(code)) fail(name, `refusal code "${code}" must be snake_case`);
    if (typeof sentence !== "string" || !sentence.trim()) fail(name, `refusal "${code}" needs a sentence`);
  }
  return Object.freeze({
    ...def,
    destructive: def.kind === "delete" || def.destructive === true,
    "~ops": "contract",
  }) as Contract<D>;
}

export function isContract(value: unknown): value is AnyContract {
  return typeof value === "object" && value !== null && (value as { "~ops"?: unknown })["~ops"] === "contract";
}

/** The app is always allowed; other surfaces only when listed. Internal operations allow none. */
export function allowsSurface(contract: AnyContract, surface: Surface): boolean {
  if (contract.internal) return false;
  return surface === "app" || (contract.surfaces ?? []).includes(surface);
}

/** The sentence for a code: the contract's own, else the built-in one. */
export function refusalMessage(contract: AnyContract | undefined, code: string): string {
  const declared = contract?.errors?.[code];
  if (declared) return declared;
  return isBuiltinCode(code) ? BUILTIN_REFUSALS[code].message : code;
}

/** A code the contract may surface to a caller: declared, or built in. */
export function isKnownCode(contract: AnyContract | undefined, code: string): boolean {
  return isBuiltinCode(code) || Object.prototype.hasOwnProperty.call(contract?.errors ?? {}, code);
}
