# @mrmeg/ops

Declare each server function once, as an **operation definition**: its name,
kind, zod input and output, and who may call it. Bind one server-only handler to
it. Every caller then reaches the same function, with the same checks: screens
through a typed client, web loaders, widgets, Siri, assistants (as MCP tools),
and scheduled jobs.

The runtime opens one transaction per call, parses the input before the handler
sees it and the output before anyone else does, refuses with codes a caller can
branch on, records every write in a journal (idempotency keys, undo,
confirmation outside the app), and delivers side effects through an outbox after
commit. It runs on the app's own Postgres through a small adapter; the package
imports no driver. Around that it keeps an app honest once it ships: feature
flags and one public `app.config` read, a minimum-app-version gate,
per-operation rate limits, ESLint rules for the layers, and a check that
released definitions only change by addition.

**Status:** not on npm yet. Its first release is pending, so the command below
does not resolve today. This repo uses it as a workspace package
(`"@mrmeg/ops": "workspace:*"`), and the template's own server functions run on
it (`core/`, `server/ops/`, `/api/ops`).

```bash
bun add @mrmeg/ops zod
```

zod 4 is the only required peer. ESLint 9+ is an optional peer, used only by
`./eslint`. Node 22+ or Bun on the server; the root entry, `./client` and
`./react-query` also run in Hermes and browsers.

## Contents

- [Entry points](#entry-points)
- [A worked example: save an event](#a-worked-example-save-an-event)
- [Defining an operation](#defining-an-operation)
- [Implementing it](#implementing-it)
- [The runtime](#the-runtime)
- [Tables and `install()`](#tables-and-install)
- [Adapters](#adapters)
- [Roles and tenants](#roles-and-tenants)
- [Rate limits](#rate-limits)
- [Feature flags and settings](#feature-flags-and-settings)
- [`app.config` and the version gate](#appconfig-and-the-version-gate)
- [HTTP routes](#http-routes)
- [The client](#the-client)
- [Offline](#offline)
- [React Query](#react-query)
- [Undo](#undo)
- [Confirmation outside the app](#confirmation-outside-the-app)
- [Effects and the outbox](#effects-and-the-outbox)
- [Actions](#actions)
- [Assistant tools](#assistant-tools)
- [Tracing](#tracing)
- [Testing operations](#testing-operations)
- [Layers and the ESLint config](#layers-and-the-eslint-config)
- [The snapshot check](#the-snapshot-check)
- [Developing this package](#developing-this-package)

## Entry points

| Import | Contents | Runs in |
|---|---|---|
| `@mrmeg/ops` | `defineOperation`, the built-in `appConfig` definition, refusals (`OpError`, codes, statuses), wire types | everywhere: no server code, imports only zod |
| `@mrmeg/ops/server` | `opsFor` (`implement`, `createRuntime`), `defineEffect`, `inverse`, `install` / `uninstall` / `status`, `fromDrizzle`, `fromBunSql`, `memoryRateLimiter` | Node, Bun (uses `node:async_hooks`) |
| `@mrmeg/ops/http` | `createHttpHandler(runtime, options)`: `(Request) => Promise<Response>` | any web-standard server: Expo Router API routes, Bun.serve, Node 22+ |
| `@mrmeg/ops/client` | `createOpsClient(options)`, `createOfflineQueue(options)`, `newIdempotencyKey` | Hermes, browsers, servers (`fetch` only) |
| `@mrmeg/ops/react-query` | `opQuery`, `opMutation`, `opQueuedMutation`, `invalidationKeys` (plain option objects; imports nothing from TanStack) | Hermes, browsers |
| `@mrmeg/ops/mcp` | `listAssistantTools`, `describeTool`, `createAssistantTools` (`tools`, `callTool`); no MCP SDK | Node, Bun |
| `@mrmeg/ops/testing` | `asCaller`, `refusalOf`, `readJournal`, `readOutbox`, `memoryLogger` | tests |
| `@mrmeg/ops/eslint` | `opsLint(options?)`: flat-config objects for the layer rules | ESLint 9+ (an optional peer) |
| `ops-snapshot` (bin) | `write` and `check` a snapshot of released definitions | Bun |

Keep definitions in `core/`, where every caller can import them, and handlers
in `server/`. A definitions file imports only `@mrmeg/ops` and zod
([Layers](#layers-and-the-eslint-config) has the rules and the lint config that
holds them).

## A worked example: save an event

The package's own test app rebuilds a "favorite this event" route as two
operations (`test/app/saved/`), and `test/saved.db.test.ts` runs it from four
callers against a real Postgres.

The definitions, shared by the app, the server and the assistant tool list:

```ts
// definitions.ts: no server code
import * as z from "zod";
import { defineOperation } from "@mrmeg/ops";

const saved = z.object({ eventId: z.uuid(), saved: z.boolean() });

export const saveEvent = defineOperation({
  name: "events.save",
  title: "Save an event",
  description: "Add an event to the person's saved list. Saving it twice changes nothing. Can be undone.",
  kind: "update",
  openWorld: false,
  access: "user",
  surfaces: ["assistant", "siri"],
  undoable: true,
  input: z.object({ eventId: z.uuid() }),
  output: saved,
  errors: { event_not_found: "That event no longer exists. Pick another." },
});

export const unsaveEvent = defineOperation({
  name: "events.unsave",
  title: "Remove a saved event",
  description: "Take an event off the person's saved list.",
  kind: "update",
  openWorld: false,
  access: "user",
  surfaces: ["assistant", "siri"],
  input: z.object({ eventId: z.uuid() }),
  output: saved,
});
```

The handlers, server only. No `Request`, no `Response`, no auth code, no
validation code:

```ts
// handlers.ts
import { and, eq } from "drizzle-orm";
import { inverse } from "@mrmeg/ops/server";

export const saveEventHandler = implement(saveEvent, async (input, ctx) => {
  const event = await loadEvent(ctx, input.eventId);
  if (!event) throw ctx.refuse("event_not_found");
  await ctx.db.insert(eventFavorites).values({ userId: ctx.identity.subject, eventId: event.id }).onConflictDoNothing();
  return {
    result: { eventId: event.id, saved: true },
    inverse: inverse(unsaveEvent, { eventId: event.id }, { resource: "events", id: event.id, version: event.version }),
  };
});

export const unsaveEventHandler = implement(unsaveEvent, async (input, ctx) => {
  await ctx.db
    .delete(eventFavorites)
    .where(and(eq(eventFavorites.userId, ctx.identity.subject), eq(eventFavorites.eventId, input.eventId)));
  return { eventId: input.eventId, saved: false };
});
```

What each caller then gets, with nothing more written:

- **The app**: `await client.call(saveEvent, { eventId })` is typed by the
  definition. A bad id is refused `invalid_input` on the device, before any
  request; a missing event comes back as `event_not_found` with its sentence.
- **An assistant**: `events_save` is listed as an MCP tool with a JSON Schema
  input, `readOnlyHint: false`, `destructiveHint: false`, and `callTool` runs it
  as the assistant surface.
- **Siri** (or a widget): the same HTTP route, with a credential that maps to the
  `siri` surface. `events.create` lists no `siri` surface, so Siri is refused
  `forbidden` there.
- **Undo**: `client.undo(journalId)` runs the stored inverse (`events.unsave`)
  while the event is still at the version the save saw.
- **The journal** records who did what: `events.save app undone`,
  `events.save assistant done`, `events.save siri done`, `events.unsave app done`.

## Defining an operation

`defineOperation(definition)` checks every rule TypeScript can express at
compile time (the error lands on the offending property) and every rule at
import time, so a bad definition never reaches its first call.

| Field | Meaning |
|---|---|
| `name` | `domain.verb` in lowerCamelCase (`events.save`), unique within a runtime. Also the HTTP path and the query key. |
| `title` | Short, for the app's lists and the tool's title. |
| `description` | Required once `surfaces` lists `assistant`: the model reads it to choose the tool. |
| `kind` | `read`, `create`, `update` or `delete`. A read runs read-only and is never journaled; a create needs an idempotency key. |
| `openWorld` | True when the operation reaches outside the app (payments, email, third-party APIs). |
| `destructive` | Always true for a delete; set it on an update that destroys something (cancel, archive). |
| `input`, `output` | zod schemas. The output is also the field allowlist: every result is parsed through it and unknown fields are stripped, so a row with internal columns can be returned as is. Never `z.any()` or a loose object. |
| `access` | `"public"` (anyone, `ctx.identity` may be null), `"user"` (signed in) or `{ role: "admin" }` (signed in and holding the role; see [Roles and tenants](#roles-and-tenants)). |
| `tenant` | `{ kind: "team", input: "teamId", role?: "admin" }`: the input field that carries the tenant id, checked by `authorize`. Needs a signed-in `access`. |
| `surfaces` | Beyond the app, which is always allowed: `assistant`, `siri`, `widget` each opt in. |
| `tags` | Free-form. `money` forbids the `assistant` surface and `offline`. |
| `undoable` | The handler returns `{ result, inverse }`. Not on a read or an action. |
| `confirm` | `"never"` (default) or `"outside-app"`: a call from any other surface waits for the user to approve it in the app. Not on a read. |
| `errors` | The refusals the handler may raise: `snake_case` code to one sentence saying what to do next. |
| `cache` | `{ maxAge, staleWhileRevalidate? }` in seconds. Public reads only: served without resolving identity and marked `public`. |
| `invalidates` | The read definitions this write makes stale: `[listEvents, getEvent]`. Writes only. See [React Query](#react-query). |
| `offline` | `"queue"`: the write may wait on the device ([Offline](#offline)). Only a write not tagged `money`. |
| `action` | An action: no transaction, may call outside services, runs operations with `ctx.run`. See [Actions](#actions). |
| `internal` | Not served over HTTP or listed as a tool: reachable only through `ctx.run`. |
| `rateLimit` | `{ per: "user" \| "ip", limit, windowSeconds }`: calls allowed per signed-in user or per client address in a window. See [Rate limits](#rate-limits). |

`InputOf<typeof def>`, `ParsedInputOf`, `OutputOf`, `CodesOf` and
`RefusalCodeOf` give the types a caller and a handler see.

## Implementing it

Bind the app's transaction type and identity type once:

```ts
// server/ops.ts
import { opsFor, type DrizzleTx } from "@mrmeg/ops/server";

export type Tx = DrizzleTx<typeof db>;
export interface AppIdentity {
  subject: string; // the only field the package reads: a stable user id
  email: string;
}
export const { implement, createRuntime } = opsFor<Tx, AppIdentity>();
```

A handler is `(input, ctx) => Promise<output>`. `input` is already parsed.
`ctx` carries:

- `ctx.db`: the app's own transaction handle (Drizzle's `tx`, Bun's `tx`),
  opened by the runtime for this call.
- `ctx.identity`: the caller, never null unless `access` is `"public"`.
- `ctx.caller`: `{ surface, connectionId?, appVersion?, platform? }`.
- `ctx.now()`: the time of the call, fixed for its whole run (and every retry).
- `ctx.log`: a logger with the operation, journal id and surface attached.
- `ctx.effects.enqueue(effect, input)`: queue a side effect in this
  transaction (writes only).
- `await ctx.flags.isOn(name)`: a feature flag, evaluated for this caller and
  read in this call's transaction. See [Feature flags](#feature-flags-and-settings).
- `ctx.journalId`: the call's journal row (null for a read).
- `throw ctx.refuse(code, details?)`: a refusal. Only the definition's own codes
  and `forbidden`, `invalid_input` and `rate_limited` type-check.

Rules the runtime enforces:

- **One transaction per call.** A read runs in a `REPEATABLE READ READ ONLY`
  snapshot and is never retried. Every other kind runs `SERIALIZABLE` and is
  retried from scratch on a serialization failure or deadlock (40001, 40P01);
  running out of attempts is the refusal `busy`. The handler's writes, its
  journal row and its queued effects commit together.
- **A handler never calls another operation.** `runtime.call` inside a handler
  throws: share logic through plain functions that take `ctx`. (Only an action
  runs operations, with `ctx.run`.)
- **Every result is parsed through `output`** inside the transaction. A result
  that does not match rolls back and is `internal`, with the detail in the log.
- **Anything that is not a refusal is `internal`**: the caller gets a reference
  id, the log gets the error. An undeclared code is `internal` too.

## The runtime

```ts
// server/runtime.ts
import { sql } from "drizzle-orm";
import { fromDrizzle, install } from "@mrmeg/ops/server";

export const adapter = fromDrizzle(db, { sql });
export const runtime = createRuntime({
  adapter,
  operations: [saveEventHandler, unsaveEventHandler /* … */],
  effects: [notifyAttendees],
  versions: { events: eventVersion }, // for undo guards
  authorize, // needed once any definition has a role or a tenant
});

await install(adapter); // on boot: idempotent
runtime.start(); // sweep the outbox and prune old rows on timers
```

`createRuntime(options)`:

| Option | Default | |
|---|---|---|
| `adapter` | required | [Adapters](#adapters) |
| `operations` | required | the `implement(...)` results; names must be unique |
| `effects` | `[]` | every effect a handler may enqueue |
| `versions` | `{}` | `{ resource: (db, id) => version \| null }`, the current version of a resource, for undo guards |
| `authorize` | none | `(ctx, requirement) => Promise<boolean>`; required when a definition has a role or tenant |
| `instrument` | none | `(span, run) => run()` around each call; see [Tracing](#tracing) |
| `prefix` | `"ops_"` | table name prefix; must match `install()` |
| `logger` | warnings and errors to the console | `{ info, warn, error }` |
| `now` | `() => new Date()` | the clock, for tests |
| `retry` | 5 attempts | `{ maxAttempts, sleep, random, onRetry }` for serializable retries |
| `outbox.maxAttempts` | 8 | deliveries before an effect is dead (an effect may set its own) |
| `outbox.backoffMs` | 1 s doubling, capped at 1 h | delay before the next delivery after `attempt` failures |
| `outbox.deliverAfterCommit` | `true` | deliver queued effects in-process right after commit |
| `outbox.leaseMs` | 60 s | how long a claimed delivery owns its row |
| `retention` | 30 d / 7 d / 30 d | `{ journalMs, deliveredMs, deadMs }`; each may only be lengthened |
| `pendingTtlMs` | 24 h | how long a call waits for approval |
| `actionLeaseMs` | 5 min | when a repeat of a running action's key may take it over |
| `rateLimiter` | `memoryRateLimiter()` on the runtime's clock | counts calls to definitions with `rateLimit`; see [Rate limits](#rate-limits) |

The runtime: `call(definition, input, { identity, caller?, idempotencyKey?, clientIp? })`,
`callByName(name, input, options)` (for transports: unknown and internal names
are `not_found`), `undo`, `approve`, `decline`, `pending`, `sweep({ limit })`,
`prune()`, `start({ sweepEveryMs, pruneEveryMs })` (defaults 5 s and 1 h, timers
unref'd), `stop()` (clears the timers and waits for running work), `idle()`
(waits for in-process deliveries), `get(name)`, `definitions` (with the
built-in `app.config`), and `flags` and `settings` ([Feature
flags](#feature-flags-and-settings)).

A call resolves to an outcome:
`{ status: "done", data, journalId, replayed }` or
`{ status: "awaiting_confirmation", journalId, message }`. A refusal rejects
with an `OpError` (`code`, `message`, `details`).

**Identity is resolved before anything opens**: the transport verifies the
token and passes `identity`; the runtime never reads a request.

**Idempotency keys** are scoped to the operation, the user and the key: a repeat
with the same key and the same input answers the stored result (`replayed:
true`) without running the handler; the same key with different input is a
`conflict`. A create without a key is refused `invalid_input`. Keys are 1 to 200
visible ASCII characters.

**Pruning.** `prune()` deletes journal rows older than 30 days (keeping any still
waiting for approval), delivered outbox rows older than 7 days and dead outbox
rows older than 30. A journal row's key replays until it is pruned, and its
inverse can be undone until then.

## Tables and `install()`

`install(adapter, { prefix? })` creates five tables in the connection's
`search_path`: `ops_migrations`, `ops_journal` (one row per non-read call: its
key, caller, input, the allowlisted result, a stored inverse, the pending
confirmations), `ops_outbox` (effects queued in a transaction), `ops_flags`
(feature flags: `name`, `mode`, `percent`, `user_ids`, `updated_at`) and
`ops_settings` (`key`, `value` as JSON). Migration 3 adds the last two, so an
install from 0.1.0 gains them on its next boot. It runs in one
transaction under an advisory lock keyed on the prefix, applies only the missing
migrations, and stamps each table with an ownership comment. It refuses to adopt
a host table that merely shares a name, and is safe to call on every boot,
concurrently.

`uninstall(adapter, { prefix? }, { cascade? })` drops exactly the tables it
created; `status(adapter, { prefix? })` reports
`{ installed, version, latest, tables }`. Nothing references a host table:
`subject` is the user id as text. A second prefix (`billing_ops_`) installs a
second, independent set.

## Adapters

The package runs its SQL through an `OpsAdapter<Db>`: `transaction(mode, fn)`
opens a transaction in one of three modes (`read`: repeatable read, read only;
`write`: serializable; `plain`: read committed, for the package's bookkeeping),
and hands `fn` the app's own handle as `db` plus `query(text, params)` for the
package's SQL on the same transaction.

```ts
// Drizzle (postgres.js, node-postgres or Bun SQL underneath)
import { sql } from "drizzle-orm";
import { fromDrizzle, type DrizzleTx } from "@mrmeg/ops/server";
const adapter = fromDrizzle(db, { sql }); // you pass Drizzle's sql tag: the package imports nothing from drizzle-orm
type Tx = DrizzleTx<typeof db>; // what handlers get as ctx.db

// Bun's built-in Postgres client
import { SQL } from "bun";
import { fromBunSql } from "@mrmeg/ops/server";
const adapter = fromBunSql(new SQL(process.env.DATABASE_URL!)); // ctx.db is Bun's transaction: await ctx.db`select …`
```

Writing another adapter: the package's SQL uses `$1`-style placeholders and
binds only strings, numbers, booleans and null. Dates are sent as ISO strings
(`$1::timestamptz`) and JSON as text (`$1::text::jsonb`), and it selects JSON as
text and times as epoch milliseconds, because Drizzle replaces postgres.js's
Date and JSON serializers with pass-throughs: a raw `Date` or object parameter
would break there.

## Roles and tenants

A definition with `access: { role }` or a `tenant` is checked by the app:

```ts
const renameTeam = defineOperation({
  name: "teams.rename",
  // …
  access: "user",
  tenant: { kind: "team", input: "teamId", role: "admin" },
  input: z.object({ teamId: z.uuid(), title: z.string() }),
  output: team,
});

const runtime = createRuntime({
  // …
  authorize: async (ctx, requirement) => {
    // requirement: { role?: string; tenant?: { kind, id, role? } }, the id read from input.teamId
    if (requirement.role && !ctx.identity.roles.includes(requirement.role)) return false;
    if (!requirement.tenant) return true;
    const [member] = await ctx.db.select().from(members)
      .where(and(eq(members.teamId, requirement.tenant.id), eq(members.userId, ctx.identity.subject)));
    return !!member && (!requirement.tenant.role || member.role === requirement.tenant.role);
  },
});
```

The runtime calls `authorize(ctx, requirement)` inside the call's own
transaction (so membership is read in the snapshot the handler would see) and
before the handler; false refuses `forbidden`. `ctx` is
`{ db, identity, caller, operation, input }`. A write's transaction may be
retried, and `authorize` with it, so keep it free of side effects. A signed-out
caller is `unauthenticated` before `authorize` is asked. It also runs before a call from
outside the app is stored for approval (and again on approval), before an
action is claimed, and for an inverse being undone. `createRuntime` throws when
a definition declares a role or a tenant and no `authorize` is given.

## Rate limits

```ts
export const reportUnit = defineOperation({
  name: "units.report",
  // …
  rateLimit: { per: "user", limit: 5, windowSeconds: 3600 },
});
```

A definition's `rateLimit` allows `limit` calls per `windowSeconds`, counted
per signed-in user (`per: "user"`; a signed-out caller is counted by client
address) or per client address (`per: "ip"`). The runtime counts the call
before it parses the input or opens a transaction, so a refused call costs no
connection; it is `rate_limited` with `details.retryAfterSeconds`, and the HTTP
route answers 429 with that `Retry-After`. A retry is not a new call: a call
whose idempotency key, caller and input repeat one this process already let
through in the window is not counted again, so the client's retry after a lost
answer reaches its replay (a call that failed is forgotten, so repeating its key
counts). Actions are limited like any call;
the steps an action runs with `ctx.run`, approvals and undos are not. A call
with no key to count by (no client address, as from a job or an assistant
connection) is not limited.

The client address comes from the transport: `createHttpHandler(runtime, {
clientIp })` (see [HTTP routes](#http-routes)), or `clientIp` in the call
options. It is never stored in the journal or shown to the handler.

The default `rateLimiter` counts fixed windows in this process's memory
(`memoryRateLimiter({ now?, maxKeys? })`: a window starts at a key's first
call; at most 10,000 keys per window length, the oldest restarting first).
Several processes each count on their own. A shared limiter implements one
method, `hit(key, limit, windowSeconds) => Promise<{ allowed,
retryAfterSeconds }>`; a limiter that throws lets the call through and logs
the error.

## Feature flags and settings

```ts
await runtime.flags.set("newCheckout", { mode: "percent", percent: 10 });
await runtime.flags.set("beta", { mode: "users", userIds: ["user_1", "user_2"] });
await runtime.flags.set("newCheckout", { mode: "off" }); // a kill switch: the 10 is kept for later

implement(checkoutPage, async (input, ctx) => {
  if (await ctx.flags.isOn("newCheckout")) return newCheckout(ctx, input);
  return oldCheckout(ctx, input);
});
```

A flag's `mode` is `on` or `off` (for everyone), `percent` (on for that share
of signed-in users) or `users` (on for the listed user ids). A signed-out
caller gets off for `percent` and `users`, and an unknown flag is off. A
`percent` flag hashes the flag name and the user id into a bucket from 0 to 99
(FNV-1a, then MurmurHash3's finalizer) and is on below the percent: each user
gets the same answer from every server and every release, raising the percent
only turns users on, and two flags at the same percent reach different users.

`ctx.flags.isOn(name)` reads in the call's own transaction (an action's in a
short one), once per flag per handler run. For scripts and admin operations:

| Method | |
|---|---|
| `runtime.flags.set(name, { mode, percent?, userIds? })` | create or change a flag; a field left out keeps its stored value. Returns the flag. |
| `runtime.flags.list()` | every flag: `{ name, mode, percent, userIds, updatedAt }`, by name |
| `runtime.settings.get(key)` | a JSON value from `ops_settings`, or null when unset |
| `runtime.settings.set(key, value)` | store a JSON value (null clears it) |

Each runs in its own short transaction, so an admin operation may call them
from its handler (they commit on their own, before the call does). Settings
keys are lowercase (`app.theme`). The package reads two: `minimum_app_version`
and `update_url`, below.

## `app.config` and the version gate

Every runtime implements one built-in public read, `appConfig` from
`@mrmeg/ops` (`app.config`, no shared-cache lifetime), for the app to call at
start:

```ts
import { appConfig } from "@mrmeg/ops";

const config = await ops.call(appConfig, {});
// { flags: { newCheckout: true, beta: false }, minimumVersion: "1.4.0", updateUrl: "https://apps.apple.com/app/id…" }
```

`flags` is every flag, evaluated for the caller when a valid credential is
present. `minimumVersion` and `updateUrl` are the entries for the caller's
platform (`X-App-Platform`, which the client sends from `platform`) in two
settings:

```ts
await runtime.settings.set("minimum_app_version", { ios: "1.4.0", android: "1.3.2" });
await runtime.settings.set("update_url", {
  ios: "https://apps.apple.com/app/id0000000000",
  android: "https://play.google.com/store/apps/details?id=com.example.app",
});
```

**The gate.** When a request carries `X-App-Platform` and an `X-App-Version`
below that platform's minimum, the HTTP route refuses it `update_required`
(426, "This version of the app is no longer supported. Update to continue.",
`details: { minimumVersion, updateUrl }`): every operation and journal route
but `app.config`, so an outdated app can still learn where to update. A
request without both headers is never gated, and neither is a version or a
platform the setting cannot be compared with. Versions compare by their
leading dotted numbers (`1.4` is `1.4.0`; `1.4.0-beta.2` and `1.4.0 (52)` are
`1.4.0`). The route reads the setting at most every 30 seconds per process
(`SETTING_CACHE_MS`); `runtime.settings.set` refreshes it at once in the
process that set it. A failed read gates nothing and logs a warning.

`createOpsClient({ onUpdateRequired })` is called once, the first time any call
is refused `update_required`; the call is still refused. Show the update
screen there, linking to `updateUrl` from `app.config`.

## HTTP routes

```ts
// app/api/ops/[...path]+api.ts (Expo Router), or Bun.serve({ fetch: handler })
import { createHttpHandler } from "@mrmeg/ops/http";

const handler = createHttpHandler(runtime, {
  resolveIdentity: async (request) => verifyBearer(request), // AppIdentity | null, before any transaction
  resolveCaller: async (request, identity) => ({ surface: surfaceOfCredential(request) }), // default: the app
  clientIp: (request) => request.headers.get("cf-connecting-ip"), // for rate limits: the header your proxy sets
  basePath: "/api/ops", // default
});
export const GET = handler;
export const POST = handler;
```

Derive the surface from the credential (an OAuth grant scoped to the assistant,
a widget token), never from a header the caller sets. `clientIp` decides which
proxy header to trust for the client address; without it a `per: "ip"` limit
counts nothing (the handler logs which operations once).

| Route | |
|---|---|
| `GET /api/ops/<name>?input=<json>` | a read |
| `POST /api/ops/<name>` | any other kind: JSON body, `Idempotency-Key` header |
| `POST /api/ops/_undo` | `{ journalId }` |
| `POST /api/ops/_approve`, `_decline` | `{ journalId }`, from the app only |
| `GET /api/ops/_pending` | the signed-in user's calls waiting for approval |

| Answer | Body |
|---|---|
| 200 | `{ data, journalId }`; `Idempotent-Replayed: true` on a replay |
| 202 | `{ status: "awaiting_confirmation", journalId, message }` |
| 400 `invalid_input`, 401 `unauthenticated`, 403 `forbidden`, 404 `not_found`, 409 `conflict` | `{ error: { code, message, details? } }` |
| 422 | a refusal the definition declares (`errors`) |
| 426 `update_required` | `details: { minimumVersion, updateUrl }`; see [the version gate](#appconfig-and-the-version-gate) |
| 429 `rate_limited`, 503 `busy` | with `Retry-After`: the limiter's seconds for a rate limit, else 1 |
| 500 `internal` | `details` is only `{ reference }`; the detail is in the log |

Caching: a public read with `cache` is served without resolving identity, so
the answer is the same for everyone, with
`Cache-Control: public, max-age=<maxAge>[, stale-while-revalidate=<n>]`.
Everything else is `no-store`, and `private, no-store` once the caller is signed
in. A read over `POST`, or a write over `GET`, is `invalid_input`. The client's
`X-App-Version` and `X-App-Platform` headers reach `ctx.caller`, and drive the
version gate.

## The client

```ts
import { createOpsClient } from "@mrmeg/ops/client";

export const ops = createOpsClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL!,
  getToken: () => auth.getToken(), // null when signed out
  appVersion: "1.4.0",
  platform: Platform.OS,
  validateOutput: __DEV__, // parse every answer through the definition's output
  onUpdateRequired: () => updateGate.show(), // once, the first time a call is refused update_required
});

const event = await ops.call(getEvent, { id }); // OutputOf<typeof getEvent>; throws an OpError on a refusal
const result = await ops.safeCall(saveEvent, { eventId }); // { status: "done" | "awaiting_confirmation" | "refused", … }
if (result.status === "refused" && result.error.code === "event_not_found") { /* typed: only codes this definition can produce */ }
```

- Input is parsed on the device: invalid input is refused before any request.
- Every write gets one idempotency key, reused on every retry: a write the
  server already committed replays instead of running twice. Pass
  `{ idempotencyKey }` to reuse one across your own retries (a resubmitted form).
- A network failure or a 502, 503 or 504 is retried twice by default
  (`retries`, `retryDelayMs`); no answer after that is the client-only refusal
  `unreachable`.
- `timeoutMs` limits each try, reading the token included. Set it in an app: on
  weak signal a request can hang for minutes. There is no limit by default.
- A 200 that is not an operation's answer, such as a hotel's sign-in page, is
  refused as `internal`.
- A cacheable public read is sent without the token, so a shared cache may hold it.
- A definition with `confirm: "outside-app"` may resolve to
  `isAwaitingConfirmation(result)` instead of its output.
- `ops.undo(journalId)`, `ops.approve(definition, journalId)`,
  `ops.decline(journalId)` and `ops.pending()` reach the journal routes.

It uses only `fetch`, `setTimeout`, `encodeURIComponent` and JSON, and makes
keys with `crypto.randomUUID` or `crypto.getRandomValues` when the runtime has
them (falling back to a time-and-random key), so it needs no polyfill in Hermes.

## Offline

A write whose definition says `offline: "queue"` can wait on the device while the
server cannot be reached:

```ts
import { createOfflineQueue } from "@mrmeg/ops/client";

export const queue = createOfflineQueue({
  client: ops,
  storage: AsyncStorage, // or localStorage
  operations: [createTask, completeTask], // every definition it may have to send
  isOnline: () => onlineManager.isOnline(),
  onSettled: ({ sent, refused }) => refetchReadsOf([...sent, ...refused]),
});

queue.open(user.id); // on sign-in and at start; open(null) on sign-out
queue.flush(); // when the connection returns, and when the app comes to the foreground

const result = await queue.submit(completeTask, { id, expectedVersion });
if (result.queued) showWaiting(result.id);
else offerUndo(result.journalId);
```

- **What waits.** `submit` tries the server first, for at most `submitTimeoutMs`
  (10 s). No answer, `busy`, `rate_limited` and a missing token queue the write.
  Any other refusal throws at once, as `call` does. A write without `offline:
  "queue"`, or with nobody signed in, never waits.
- **Once.** An item keeps the idempotency key of its first try, so a write that
  was saved while its answer got lost is replayed, not repeated. The server's
  journal keeps keys for 30 days: an item older than `maxAgeMs` (28 days) fails
  with `expired` instead of being sent.
- **Order.** Items are sent one at a time, oldest first. Pass a `lane` when
  writes to different things need no order. Only a server failure (`internal`)
  holds a lane, and after five of them the item fails.
- **Whose.** Items belong to the owner passed to `open`. Another person's stay
  on the device, unseen and unsent, until they sign in again; `clear(owner)`
  deletes them.
- **Refusals.** `failed()` lists each refused write with its input and the
  server's sentence. Show them, with `retry(id)`, `edit(id, input)` (a new write
  under a new key) and `discard(id)`: nothing else tells the person that
  something they entered was not saved.
- **The screen.** Refetch the reads of refused writes too: a refusal often means
  that the screen shows something old. Put sent writes into your cache before the
  refetch, which may fail on the same weak signal.
- **Changes to shared things.** A write sent an hour late lands on whatever is
  there by then. Send the version the person was looking at, and refuse an older
  one with a code of your own (`errors: { task_changed: "…" }`). For a create,
  accept an optional id made by the app, so the new thing can be changed before
  it was ever sent.
- `state()` with `subscribe` fits `useSyncExternalStore`; `blocked` says why
  sending stopped. In a browser pass `lock` (`navigator.locks`), since tabs share
  the storage.

## React Query

```ts
import { opMutation, opQuery } from "@mrmeg/ops/react-query";

const events = useQuery(opQuery(ops, listEvents, { limit: 20 })); // queryKey: ["events.list", { limit: 20 }]
const save = useMutation(opMutation(ops, saveEvent)); // mutationKey: ["events.save"], meta.invalidates
```

`opMutation` remembers the idempotency key per variables object, so TanStack's
own retries (which pass the same object) replay instead of running twice.

`opQueuedMutation(queue, saveEvent, { lane })` does the same through the
[offline queue](#offline), and resolves to `{ queued, … }`. Its `networkMode` is
`"always"`, because TanStack's default would hold the write back itself while
offline. Skip the invalidation below when `data.queued` is true, and do it in the
queue's `onSettled`.

A write's `invalidates` becomes `meta.invalidates` on its mutation:
`invalidationKeys(definition)` is one `[name]` key per stale read, and an
`opQuery` key starts with the name, so each one matches every input of that
read. Invalidate them once, for every mutation, in the `MutationCache`:

```ts
import { MutationCache, QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: async (_data, _variables, _onMutateResult, mutation) => {
      const keys = (mutation.meta?.invalidates ?? []) as readonly (readonly unknown[])[];
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  }),
});
```

## Undo

An `undoable` handler returns `{ result, inverse }`, built with
`inverse(operation, input, guard)`: the operation that puts things back, its
input (type-checked against that operation), and a guard
`{ resource, id, version }`. The runtime stores the inverse on the journal row.

`runtime.undo(journalId, { identity })` (or `client.undo`) runs the inverse in a
serializable transaction only while `versions[resource](db, id)` still returns
the guard's version, and marks the original `undone`. Anything that changed the
row since is a `conflict` ("This was changed after you made it…"). Only the
caller who made the call can undo it, once, from a surface the inverse allows;
the undo is itself journaled, and undoable if its handler returns an inverse.

## Confirmation outside the app

A definition with `confirm: "outside-app"` runs at once from the app. From any
other surface the call is stored as a pending journal row (after its input and
access are checked) and answers `awaiting_confirmation`; nothing changes yet. The
app lists them with `pending()` (operation, title, input, surface, times) and
calls `approve(journalId)` or `decline(journalId)`: from the app only, by the
same user. Approval runs the handler with the stored input. A refusal a retry
cannot change (the definition's own codes, `forbidden`, `invalid_input`) takes
the row off the list; a transient one (`busy`) leaves it pending. A pending call
expires after `pendingTtlMs`, and a repeat of the original request with its key
answers whatever happened to it.

## Effects and the outbox

An effect is a side effect that must happen after commit, at least once:

```ts
import { defineEffect } from "@mrmeg/ops/server";

export const notifyAttendees = defineEffect({
  name: "events.notifyAttendees",
  input: z.object({ eventId: z.uuid(), reason: z.string().nullable() }),
  maxAttempts: 8,
  // meta.id is the outbox row id, stable across retries: the provider's idempotency key.
  handler: async (input, meta) => notifier.send({ key: meta.id, ...input }),
});

// in a handler: committed with the handler's writes, or not at all
ctx.effects.enqueue(notifyAttendees, { eventId: event.id, reason: input.reason ?? null });
```

Delivery is by lease. A short `plain` transaction claims a due row
(`FOR UPDATE SKIP LOCKED`), sets `claimed_until` to now plus `outbox.leaseMs`
and counts the attempt; the effect handler then runs with no transaction and no
connection held; a second short transaction marks the row delivered, schedules
the retry after `backoffMs`, or marks it dead after its last attempt. A row is
not due again while its lease lasts, so two instances never run one row at the
same time. A delivery whose process died leaves a lease that runs out: the row is
claimable again, the lost attempt still counts, and a row with no attempts left
is marked dead. A delivery that finishes after its lease ran out cannot settle a
row another delivery has claimed since. Keep effect handlers well under the
lease, and make them idempotent on `meta.id`: at least once means sometimes twice.

Queued effects are delivered in-process right after commit
(`outbox.deliverAfterCommit`); `sweep()` delivers whatever is still due (a
failed attempt, a crashed process) and `start()` calls it every
`sweepEveryMs`. `readOutbox` (testing) shows the rows.

## Actions

An action is an operation that must call outside services (charge a card) and
so cannot run in a transaction:

```ts
export const checkout = defineOperation({
  name: "events.checkout",
  kind: "create",
  action: true,
  tags: ["money"],
  // …
});

implement(checkout, async (input, ctx) => {
  const event = await ctx.run(getEvent, { id: input.eventId }); // its own transaction, as the same caller
  const charge = await payments.charge({ amountCents: event.priceCents, idempotencyKey: ctx.idempotencyKey ?? ctx.journalId });
  if (!charge.ok) throw ctx.refuse("payment_declined");
  const { paymentId } = await ctx.run(recordPayment, { eventId: event.id, chargeId: charge.id }); // an internal operation
  return { paymentId, chargeId: charge.id };
});
```

An action has no `ctx.db`. It runs transactional operations (never another
action) with `ctx.run`, each in its own transaction with a key derived from the
action's, so a repeat of the action replays the steps it already committed. Its
journal row is claimed before it runs: a repeat with the same key while it runs
is `busy`, a finished one replays its result, a failed one may run again, and a
running one older than `actionLeaseMs` may be taken over. Pass
`ctx.idempotencyKey` to the outside service so it dedupes too.

## Assistant tools

```ts
import { createAssistantTools } from "@mrmeg/ops/mcp";

const { tools, callTool } = createAssistantTools(runtime);
// tools/list: return tools
// tools/call: return await callTool(name, args, { identity, connectionId })
```

Every definition whose `surfaces` list `assistant` becomes an MCP tool
descriptor: `events.save` is `events_save` (64 characters at most), with its
title, description, input and output as JSON Schema (both must be `z.object`),
and `readOnlyHint`, `destructiveHint` and `openWorldHint` from `kind`,
`destructive` and `openWorld`. A definition that may wait for confirmation has no
output schema. `callTool` runs the call as the `assistant` surface (a create gets
a fresh key unless the host passes one) and answers its result as text and
structured content, a refusal as its sentence, and a pending call as an
instruction to approve it in the app. There is no MCP SDK dependency: an app's
MCP server returns these from its own handlers.

## Tracing

```ts
import * as Sentry from "@sentry/node";

createRuntime({
  // …
  instrument: (span, run) =>
    Sentry.startSpan({ name: span.name, op: `ops.${span.kind}`, attributes: { surface: span.surface } }, run),
});
```

`instrument` wraps each call (including approvals, undos and an action's
`ctx.run` steps) with `{ name, kind, surface }`. A refusal rejects through it as
an `OpError`.

## Testing operations

```ts
import { asCaller, readJournal, refusalOf } from "@mrmeg/ops/testing";

const alice = asCaller(runtime, { subject: "alice" });
const event = await alice.data(createEvent, input, "key-1"); // the output, or throws
const outcome = await asCaller(runtime, alice.identity, { surface: "assistant" }).call(cancelEvent, { id: event.id });
expect((await refusalOf(alice.call(getEvent, { id: "nope" }))).code).toBe("invalid_input");
expect((await readJournal(runtime, outcome.journalId))?.status).toBe("pending");
```

`asCaller(runtime, identity, caller?)` has `call`, `data`, `undo`, `approve`,
`decline` and `pending`; `memoryLogger()` keeps every log entry. Run these
against a real Postgres: the guarantees are the database's.

## Layers and the ESLint config

An app built on operations keeps four layers:

| Folder | Holds | May import |
|---|---|---|
| `core/` | operation definitions and pure rules | zod, the `@mrmeg/ops` root entry, relative paths inside `core/` |
| `client/logic/` | framework-free client modules (draft validation, optimistic patches) | anything but React, React DOM, React Native, Expo (`expo`, `expo-*`, `@expo/*`), TanStack Query and `@mrmeg/expo-ui`; `core/` and `@mrmeg/ops/client` are fine |
| `server/` | handlers, the runtime | nothing from `client/`, or from `app/` outside `app/api/` |
| `client/`, `app/` | views and bindings | no value import from `server/` (`import type` is fine); `app/api/` and `app/+middleware.ts` are server code |

`@mrmeg/ops/eslint` holds them:

```js
// eslint.config.mjs
import { opsLint } from "@mrmeg/ops/eslint";

export default [
  ...appConfig, // the app's own config, which sets the TypeScript parser
  ...opsLint(),
];
```

| Rule | Reports |
|---|---|
| `ops/core-imports` | in `core/`: anything but zod, `@mrmeg/ops` and relative paths inside `core/` (an `@/` alias is refused too: `core/` is also loaded outside the app) |
| `ops/client-logic-imports` | in `client/logic/`: a framework import |
| `ops/no-server-in-client` | in `client/` and `app/` (outside `app/api/` and `app/+middleware.ts`): a value import from `server/`, except in a web loader module (`loaderFiles`) |
| `ops/no-client-in-server` | in `server/`: any import from `client/`, or from `app/` outside `app/api/` |
| `ops/definition-no-server-imports` | anywhere outside `core/`: a file that calls `defineOperation` importing anything but zod, `@mrmeg/ops` and files inside `core/` |
| `ops/no-loose-output` | a `defineOperation` output built with `z.looseObject`, `.loose()`, `.passthrough()` or `.catchall(…)`, followed through variables in the same file |
| `ops/refuse-with-ctx` | in a file that calls `implement(…)`: `throw new OpError(…)` (use `throw ctx.refuse(code)`) |

Every message names the fix. Static imports, re-exports, `import x =
require(…)`, dynamic imports, `require(…)` and TypeScript's import types all
count. `opsLint(options)`:

| Option | Default | |
|---|---|---|
| `core`, `clientLogic`, `client`, `app`, `appApi`, `server` | `core`, `client/logic`, `client`, `app`, `app/api`, `server` | the folder names |
| `root` | ESLint's working directory | what the folders are relative to |
| `aliases` | `{ "@/": "" }` | import prefixes that point into the project (`@/server/db` is `server/db`) |
| `loaderFiles` | `["loader.ts", "*.loader.ts"]` | file names of web loader modules (a whole name, or `*` and a suffix): a loader runs only on the server, so `ops/no-server-in-client` lets it import `server/` to run an operation in-process; keep it the only `client/` or `app/` file that does |
| `files` | every `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts`, `.cts` file | |
| `ignores` | tests: `**/__tests__/**`, `**/*.test.*`, `**/*.spec.*` | tests may import across layers |

It sets no parser: put it after the block that parses the app's TypeScript.
`plugin` is the same rules as a plugin object, to register under `ops` and
configure rule by rule.

## The snapshot check

Installed app versions keep calling the operations they were built against,
so a released definition may only change by addition. `ops-snapshot` holds
that, run with Bun (which imports a TypeScript registry as it is):

```bash
bunx ops-snapshot write --registry core/index.ts --out core/operations.snapshot.json   # on release; commit the file
bunx ops-snapshot check --registry core/index.ts --snapshot core/operations.snapshot.json   # in CI
```

The registry module exports definitions (or implementations, lists of either,
or a runtime) under any names; `--registry` may repeat. `write` records each
definition's name, kind, access, surfaces, error codes, and the JSON Schema of
its input (as a caller sends it) and output (as a caller receives it), with the
zod version that emitted the schemas. An `internal` definition is not recorded.

`check` passes when every definition in the snapshot is still there and
changed, if at all, only by:

- a new operation;
- a new optional input field (a field with a default counts as optional), at
  the top or in a nested object;
- a new output field, at the top or nested;
- a new error code;
- a new surface.

Anything else fails, with each difference and the fix: a new operation name.
That includes a removed or renamed field, a changed type or constraint
(`max(120)` to `max(80)`), a new enum value, a field turning required or
optional, a new required input field, a removed surface or error code, a
changed kind or access, and a definition removed or made internal. Rewording a
refusal's sentence is not a change. When the snapshot was written with another
zod version, a failing report says so first: a zod upgrade can change the
schemas of definitions that did not change, and if so the fix is `write`. Exit codes: 0 passed, 1 a breaking change,
2 a usage or loading error.

## Developing this package

```bash
bun run pkg ops typecheck        # src and tests, plus the portable entries with no Node types
bun run pkg ops test             # unit suites; the *.db.test.ts suites skip without a database
packages/ops/scripts/pg.sh up    # a scratch Postgres (initdb + pg_ctl, 127.0.0.1:54471, no Docker)
OPS_TEST_DATABASE_URL=$(packages/ops/scripts/pg.sh url) bun run --cwd packages/ops test:db
packages/ops/scripts/pg.sh down
bun run pkg ops consumer-smoke   # pack, install with only zod, typecheck (bundler, nodenext), load under Node and Bun
```

The database suites run against `OPS_TEST_DATABASE_URL`, each in its own
throwaway schema; the harness refuses a host that is not loopback or a database
name without `test`. `test:db` sets `REQUIRE_TEST_DB=1`, so a missing URL fails
instead of skipping; CI sets both. The consumer smoke also runs one write and
one read through `fromBunSql` when `OPS_TEST_DATABASE_URL` is set. The fixture
app the suites use, an events domain on Drizzle, is in `test/app/`.

Nothing under `src` imports React, React Native, Expo, TanStack, Drizzle or a
database driver, and nothing but zod, except `./eslint`, which imports ESLint's
types only (so it loads without ESLint installed). The root, `./client` and
`./react-query` import no Node built-in; `node:async_hooks` (in `./server`) and
the file system in the `ops-snapshot` bin are the only ones used. A test
enforces all of it. The `./eslint` rules have `RuleTester` suites with a file in
every layer (`test/eslint.test.ts`), and the consumer smoke lints a fixture
app with them under the packed tarball and runs `ops-snapshot write` and
`check` against it.

## License

MIT
