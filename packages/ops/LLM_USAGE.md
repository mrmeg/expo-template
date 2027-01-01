# LLM Usage: @mrmeg/ops

## Imports

| Subpath | Contents |
|---|---|
| `@mrmeg/ops` | `defineOperation`, `appConfig`, `OpError`, `isOpError`, refusal codes and statuses, `isAwaitingConfirmation`, types (`InputOf`, `OutputOf`, `CodesOf`) |
| `/server` | `opsFor` (`implement`, `createRuntime`), `defineEffect`, `inverse`, `install`, `uninstall`, `status`, `fromDrizzle`, `fromBunSql`, `DrizzleTx`, `memoryRateLimiter` |
| `/http` | `createHttpHandler(runtime, { resolveIdentity, resolveCaller?, clientIp?, basePath? })` |
| `/client` | `createOpsClient({ baseUrl, getToken, onUpdateRequired?, … })`, `newIdempotencyKey` |
| `/react-query` | `opQuery`, `opMutation`, `invalidationKeys` |
| `/mcp` | `createAssistantTools(runtime)` (`tools`, `callTool`), `listAssistantTools`, `describeTool` |
| `/testing` | `asCaller`, `refusalOf`, `readJournal`, `readOutbox`, `memoryLogger` |
| `/eslint` | `opsLint(options?)`: the layer rules as flat-config objects |
| `ops-snapshot` (bin) | `write --registry <module> --out <file>`, `check --registry <module> --snapshot <file>` |

The root, `/client` and `/react-query` run in Hermes and browsers. `/server`,
`/http`, `/mcp` and `/testing` are server code: never import them into an app
bundle. zod 4 is the only required peer (ESLint 9+ is optional, for `/eslint`);
the package ships no database driver.

## Setup

1. Definitions in `core/` (`core/events/operations.ts`): `defineOperation({ name,
   title, kind, openWorld, access, input, output, errors?, rateLimit? })`.
2. Server, once: `export const { implement, createRuntime } = opsFor<Tx, AppIdentity>()`,
   where `Tx = DrizzleTx<typeof db>` and `AppIdentity` has a `subject` string.
3. Handlers: `implement(definition, async (input, ctx) => output)` in server files.
4. Runtime: `createRuntime({ adapter: fromDrizzle(db, { sql }), operations, effects?,
   versions?, authorize? })`; `await install(adapter)` on boot;
   `runtime.start()` for the outbox and pruning timers.
5. Mount: `createHttpHandler(runtime, { resolveIdentity, clientIp })` as `GET`
   and `POST` of `app/api/ops/[...path]+api.ts`.
6. App: `createOpsClient({ baseUrl, getToken, appVersion, platform, onUpdateRequired })`;
   `client.call(appConfig, {})` at start; `useQuery(opQuery(client, def, input))`,
   `useMutation(opMutation(client, def))`.
7. Lint: `...opsLint()` at the end of `eslint.config.mjs`. Release:
   `ops-snapshot write`, commit the file; CI: `ops-snapshot check`.

## Rules

- **Definitions carry no server imports.** A definitions file imports only
  `@mrmeg/ops`, zod and files inside `core/` (by relative path): no database,
  no `/server`, no app server modules. The app bundle imports it. Internal
  definitions (`internal: true`, run only by an action's `ctx.run`) live in
  `core/` too, never next to their handler.
  `ops/core-imports` and `ops/definition-no-server-imports` hold it.
- **Layers:** `core/` (definitions, pure rules), `client/logic/` (no React,
  React Native, Expo, TanStack Query or `@mrmeg/expo-ui`), `server/`
  (handlers; never imports `client/` or non-API `app/`), `client/` and `app/`
  (views; only `import type` from `server/`). The one exception is a web loader
  module, named `loader.ts` or `*.loader.ts` (`loaderFiles`): it runs only on
  the server and may load `server/` to run an operation in-process. Fix a lint
  report as its message says; never disable the rule.
- **Handlers never call another operation.** `runtime.call` inside a handler
  throws. Share logic through plain functions that take `ctx` (`loadEvent(ctx,
  id)`). Only an `action: true` operation runs operations, with `ctx.run`.
- **Refuse with `throw ctx.refuse("code")`,** never `throw new OpError(…)` in a
  handler file (`ops/refuse-with-ctx`). Declare each code in `errors` with
  one sentence saying what to do next (`snake_case` codes). Built-ins a handler
  may use: `forbidden`, `invalid_input`, `rate_limited`. Any other thrown error,
  or an undeclared code, reaches the caller as `internal` with only a reference.
- **Dates are ISO strings** in input and output: `z.iso.datetime()`, and
  `row.startsAt.toISOString()` in the handler. Never `z.date()`: the value crosses
  JSON on every surface.
- **Never a loose object as output.** `output` is the field allowlist: list every
  field in a `z.object`; never `z.any()`, `z.unknown()`, `z.looseObject()`,
  `.loose()`, `.passthrough()` or `.catchall()` (`ops/no-loose-output`).
  Returning a whole row is fine: unlisted columns are stripped.
- **Use `ctx.db`, never the app's global `db`,** inside a handler: it is the
  call's transaction. Read the time from `ctx.now()`.
- Pass `{ delaySeconds }` to `ctx.effects.enqueue` or `meta.enqueue`. A
  follow-up queued by an effect handler commits with its successful settlement.
  Throw `PermanentEffectError` with a log-safe reason to skip retries.
- Use `ctx.query(sql, params)` for portable SQL in a handler's transaction.
  Mark transactional writes without confirmation or undo as `sensitiveInput`
  if their operation journals should store only an input digest.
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
- **Rate limits live on the definition:** `rateLimit: { per: "user" | "ip",
  limit, windowSeconds }`, not in path-based middleware (one `/api/ops` route
  cannot tell operations apart). Give `createHttpHandler` a `clientIp` that
  reads the header your proxy sets. Over the limit is `rate_limited` (429 with
  `Retry-After`). A retry with the same idempotency key and input is not
  counted again, so it reaches its replay; a new key is a new call.
- **Flags:** `await ctx.flags.isOn("name")` in a handler; change them with
  `runtime.flags.set(name, { mode: "on" | "off" | "percent" | "users", percent?,
  userIds? })` from a script or an admin operation. Signed out, `percent` and
  `users` flags are off.
- **Version gate:** `runtime.settings.set("minimum_app_version", { ios, android })`
  and `"update_url"`. Below the minimum, every route but `app.config` is
  `update_required` (426); the client's `onUpdateRequired` fires once. Send
  `appVersion` and `platform` from the client, or nothing is gated.
- **A released definition only changes by addition:** a new optional input
  field, output field, error code or surface. Anything else is a new operation
  name (`events.updateV2`); `ops-snapshot check` fails otherwise.
