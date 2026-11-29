# LLM Usage: @mrmeg/ops

## Imports

| Subpath | Contents |
|---|---|
| `@mrmeg/ops` | `defineOperation`, `OpError`, `isOpError`, refusal codes and statuses, `isAwaitingConfirmation`, types (`InputOf`, `OutputOf`, `CodesOf`) |
| `/server` | `opsFor` (`implement`, `createRuntime`), `defineEffect`, `inverse`, `install`, `uninstall`, `status`, `fromDrizzle`, `fromBunSql`, `DrizzleTx` |
| `/http` | `createHttpHandler(runtime, { resolveIdentity, resolveCaller?, basePath? })` |
| `/client` | `createOpsClient({ baseUrl, getToken, … })`, `newIdempotencyKey` |
| `/react-query` | `opQuery`, `opMutation`, `invalidationKeys` |
| `/mcp` | `createAssistantTools(runtime)` (`tools`, `callTool`), `listAssistantTools`, `describeTool` |
| `/testing` | `asCaller`, `refusalOf`, `readJournal`, `readOutbox`, `memoryLogger` |

The root, `/client` and `/react-query` run in Hermes and browsers. `/server`,
`/http`, `/mcp` and `/testing` are server code: never import them into an app
bundle. zod 4 is the only peer; the package ships no database driver.

## Setup

1. Definitions in a shared file (`shared/ops/events.ts`): `defineOperation({ name,
   title, kind, openWorld, access, input, output, errors? })`.
2. Server, once: `export const { implement, createRuntime } = opsFor<Tx, AppIdentity>()`,
   where `Tx = DrizzleTx<typeof db>` and `AppIdentity` has a `subject` string.
3. Handlers: `implement(definition, async (input, ctx) => output)` in server files.
4. Runtime: `createRuntime({ adapter: fromDrizzle(db, { sql }), operations, effects?,
   versions?, authorize? })`; `await install(adapter)` on boot;
   `runtime.start()` for the outbox and pruning timers.
5. Mount: `createHttpHandler(runtime, { resolveIdentity })` as `GET` and `POST`
   of `app/api/ops/[...path]+api.ts`.
6. App: `createOpsClient({ baseUrl, getToken })`; `useQuery(opQuery(client, def, input))`,
   `useMutation(opMutation(client, def))`.

## Rules

- **Definitions carry no server imports.** A definitions file imports only
  `@mrmeg/ops` and zod: no database, no `/server`, no app server modules. The app
  bundle imports it.
- **Handlers never call another operation.** `runtime.call` inside a handler
  throws. Share logic through plain functions that take `ctx` (`loadEvent(ctx,
  id)`). Only an `action: true` operation runs operations, with `ctx.run`.
- **Refuse with `throw ctx.refuse("code")`.** Declare each code in `errors` with
  one sentence saying what to do next (`snake_case` codes). Built-ins a handler
  may use: `forbidden`, `invalid_input`, `rate_limited`. Any other thrown error,
  or an undeclared code, reaches the caller as `internal` with only a reference.
- **Dates are ISO strings** in input and output: `z.iso.datetime()`, and
  `row.startsAt.toISOString()` in the handler. Never `z.date()`: the value crosses
  JSON on every surface.
- **Never a loose object as output.** `output` is the field allowlist: list every
  field in a `z.object`; never `z.any()`, `z.unknown()`, `z.looseObject()`,
  `.loose()` or `.passthrough()`. Returning a whole row is fine: unlisted columns
  are stripped.
- **Use `ctx.db`, never the app's global `db`,** inside a handler: it is the
  call's transaction. Read the time from `ctx.now()`.
- **Side effects go through the outbox:** `ctx.effects.enqueue(effect, input)`,
  never an email or HTTP call inside the handler (the transaction may retry).
  An effect may run more than once: dedupe on `meta.id`. An outside call whose
  answer the operation needs (a charge) belongs in an action.
- **Identity comes from the transport.** `resolveIdentity(request)` verifies the
  token; derive the surface from the credential, never from a header the caller
  sets. Never send a user id in the input to stand for the caller: use
  `ctx.identity.subject`.
- **Creates need an idempotency key.** The client sends one per call and reuses
  it on its retries; pass `{ idempotencyKey }` to reuse it across a form's resubmits.
- **Access:** `"public"`, `"user"` or `{ role }`; `tenant: { kind, input, role? }`
  names the input field carrying the tenant id. Roles and tenants need
  `authorize` on the runtime, which runs in the call's transaction.
- **Surfaces opt in:** `assistant` needs a `description` and is forbidden with the
  `money` tag; `confirm: "outside-app"` makes other surfaces wait for approval in
  the app. `internal: true` hides an operation from HTTP and tools.
- **`invalidates` lists the reads a write makes stale.** Wire a `MutationCache`
  `onSuccess` that invalidates `mutation.meta.invalidates` once (README).
- **Undo:** an `undoable` handler returns `{ result, inverse: inverse(op, input,
  { resource, id, version }) }`, and the runtime needs `versions[resource]`.
- **Own SQL against the package's tables** casts JSON as `$1::text::jsonb` and
  dates as `$1::timestamptz` ISO strings.
