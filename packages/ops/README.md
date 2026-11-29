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
imports no driver.

```bash
bun add @mrmeg/ops zod
```

zod 4 is the only peer dependency. Node 22+ or Bun on the server; the root
entry, `./client` and `./react-query` also run in Hermes and browsers.

## Contents

- [Entry points](#entry-points)
- [A worked example: save an event](#a-worked-example-save-an-event)
- [Defining an operation](#defining-an-operation)
- [Implementing it](#implementing-it)
- [The runtime](#the-runtime)
- [Tables and `install()`](#tables-and-install)
- [Adapters](#adapters)
- [Roles and tenants](#roles-and-tenants)
- [HTTP routes](#http-routes)
- [The client](#the-client)
- [React Query](#react-query)
- [Undo](#undo)
- [Confirmation outside the app](#confirmation-outside-the-app)
- [Effects and the outbox](#effects-and-the-outbox)
- [Actions](#actions)
- [Assistant tools](#assistant-tools)
- [Tracing](#tracing)
- [Testing operations](#testing-operations)
- [Developing this package](#developing-this-package)

## Entry points

| Import | Contents | Runs in |
|---|---|---|
| `@mrmeg/ops` | `defineOperation`, refusals (`OpError`, codes, statuses), wire types | everywhere: no server code, imports only zod's types |
| `@mrmeg/ops/server` | `opsFor` (`implement`, `createRuntime`), `defineEffect`, `inverse`, `install` / `uninstall` / `status`, `fromDrizzle`, `fromBunSql` | Node, Bun (uses `node:async_hooks`) |
| `@mrmeg/ops/http` | `createHttpHandler(runtime, options)`: `(Request) => Promise<Response>` | any web-standard server: Expo Router API routes, Bun.serve, Node 22+ |
| `@mrmeg/ops/client` | `createOpsClient(options)`, `newIdempotencyKey` | Hermes, browsers, servers (`fetch` only) |
| `@mrmeg/ops/react-query` | `opQuery`, `opMutation`, `invalidationKeys` (plain option objects; imports nothing from TanStack) | Hermes, browsers |
| `@mrmeg/ops/mcp` | `listAssistantTools`, `describeTool`, `createAssistantTools` (`tools`, `callTool`); no MCP SDK | Node, Bun |
| `@mrmeg/ops/testing` | `asCaller`, `refusalOf`, `readJournal`, `readOutbox`, `memoryLogger` | tests |

Keep definitions in a file every caller can import (`shared/` or a feature's
`core/`), and handlers in server code. A definitions file imports only
`@mrmeg/ops` and zod.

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
| `offline` | `"queue"`: metadata for an app's offline queue. Only a write not tagged `money`. |
| `action` | An action: no transaction, may call outside services, runs operations with `ctx.run`. See [Actions](#actions). |
| `internal` | Not served over HTTP or listed as a tool: reachable only through `ctx.run`. |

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

The runtime: `call(definition, input, { identity, caller?, idempotencyKey? })`,
`callByName(name, input, options)` (for transports: unknown and internal names
are `not_found`), `undo`, `approve`, `decline`, `pending`, `sweep({ limit })`,
`prune()`, `start({ sweepEveryMs, pruneEveryMs })` (defaults 5 s and 1 h, timers
unref'd), `stop()` (clears the timers and waits for running work), `idle()`
(waits for in-process deliveries), `get(name)` and `definitions`.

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

`install(adapter, { prefix? })` creates three tables in the connection's
`search_path`: `ops_migrations`, `ops_journal` (one row per non-read call: its
key, caller, input, the allowlisted result, a stored inverse, the pending
confirmations) and `ops_outbox` (effects queued in a transaction). It runs in one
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

## HTTP routes

```ts
// app/api/ops/[...path]+api.ts (Expo Router), or Bun.serve({ fetch: handler })
import { createHttpHandler } from "@mrmeg/ops/http";

const handler = createHttpHandler(runtime, {
  resolveIdentity: async (request) => verifyBearer(request), // AppIdentity | null, before any transaction
  resolveCaller: async (request, identity) => ({ surface: surfaceOfCredential(request) }), // default: the app
  basePath: "/api/ops", // default
});
export const GET = handler;
export const POST = handler;
```

Derive the surface from the credential (an OAuth grant scoped to the assistant,
a widget token), never from a header the caller sets.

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
| 429 `rate_limited`, 503 `busy` | with `Retry-After: 1` |
| 500 `internal` | `details` is only `{ reference }`; the detail is in the log |

Caching: a public read with `cache` is served without resolving identity, so
the answer is the same for everyone, with
`Cache-Control: public, max-age=<maxAge>[, stale-while-revalidate=<n>]`.
Everything else is `no-store`, and `private, no-store` once the caller is signed
in. A read over `POST`, or a write over `GET`, is `invalid_input`. The client's
`X-App-Version` and `X-App-Platform` headers reach `ctx.caller`.

## The client

```ts
import { createOpsClient } from "@mrmeg/ops/client";

export const ops = createOpsClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL!,
  getToken: () => auth.getToken(), // null when signed out
  appVersion: "1.4.0",
  platform: Platform.OS,
  validateOutput: __DEV__, // parse every answer through the definition's output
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
- A cacheable public read is sent without the token, so a shared cache may hold it.
- A definition with `confirm: "outside-app"` may resolve to
  `isAwaitingConfirmation(result)` instead of its output.
- `ops.undo(journalId)`, `ops.approve(definition, journalId)`,
  `ops.decline(journalId)` and `ops.pending()` reach the journal routes.

It uses only `fetch`, `setTimeout`, `encodeURIComponent` and JSON, and makes
keys with `crypto.randomUUID` or `crypto.getRandomValues` when the runtime has
them (falling back to a time-and-random key), so it needs no polyfill in Hermes.

## React Query

```ts
import { opMutation, opQuery } from "@mrmeg/ops/react-query";

const events = useQuery(opQuery(ops, listEvents, { limit: 20 })); // queryKey: ["events.list", { limit: 20 }]
const save = useMutation(opMutation(ops, saveEvent)); // mutationKey: ["events.save"], meta.invalidates
```

`opMutation` remembers the idempotency key per variables object, so TanStack's
own retries (which pass the same object) replay instead of running twice.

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
database driver; the root, `./client` and `./react-query` import no Node
built-in, and `node:async_hooks` (in `./server`) is the only one used. A test
enforces both.

## License

MIT
