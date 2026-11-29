# @mrmeg/ops Full Reference

Package-owned: operation definitions and their rules, the runtime (one
transaction per call, retries, output parsing, the nested-call guard), the
journal (idempotency keys, undo, confirmation) and the outbox, five installable
tables and their migrations, rate limits, feature flags and settings, the
built-in `app.config` read and the minimum-version gate, the HTTP transport,
the client, React Query options, assistant tool descriptors, the layer lint
rules, the snapshot check, and test helpers. App-owned: the Postgres database
and driver, token verification (`resolveIdentity`), which surface a credential
maps to, which proxy header carries the client address (`clientIp`),
`authorize` for roles and tenants, `versions` for undo guards, the effects'
outside services, the update screen, and the MCP server itself.

Entrypoints: `.` (definitions, `appConfig`, refusals, wire types), `/server`,
`/http`, `/client`, `/react-query`, `/mcp`, `/testing`, `/eslint`; bin
`ops-snapshot`. `.`, `/client` and `/react-query` run in Hermes and browsers
and import no Node built-in; `/server` uses `node:async_hooks`; `/eslint`
imports ESLint's types only (ESLint 9+ is an optional peer).

## Definitions

`defineOperation<const D>(definition): Operation<D>` (`.`). Fields: `name`
(`domain.verb`, lowerCamelCase), `title`, `description?` (required with the
`assistant` surface), `kind` (`read | create | update | delete`), `openWorld`,
`destructive?` (always true for a delete), `input`, `output` (zod; the output is
the field allowlist), `access` (`"public" | "user" | { role }`), `tenant?`
(`{ kind, input, role? }`: `input` names a top-level input field; needs a
non-public `access`), `surfaces?` (`assistant | siri | widget`; the app is
always allowed), `tags?` (`money` forbids `assistant` and `offline`),
`undoable?`, `confirm?` (`never | outside-app`), `errors?` (snake_case code to
sentence), `cache?` (`{ maxAge, staleWhileRevalidate? }`, public reads only),
`invalidates?` (read definitions; writes only), `offline?` (`"queue"`; a write
not tagged money), `action?`, `internal?` (no surfaces), `rateLimit?` (`{ per:
"user" | "ip", limit, windowSeconds }`, whole numbers of at least 1; not on an
internal operation).

A read cannot be undoable, confirm, be an action, invalidate, or be queued
offline. An action cannot be undoable. `isOperation`, `allowsSurface`,
`accessRole`, `refusalMessage`, `isKnownCode`. Types: `InputOf`,
`ParsedInputOf`, `OutputOf`, `CodesOf`, `RefusalCodeOf`, `AnyOperation`.

## Refusals

`OpError(code, details?, message?)`, `isOpError` (works across two copies of
the module). Built-in codes and statuses: `unauthenticated` 401, `forbidden`
403, `invalid_input` 400, `not_found` 404, `conflict` 409, `rate_limited` 429,
`update_required` 426, `busy` 503, `internal` 500; a declared code is 422.
`unreachable` is raised by
the client only. Handlers may raise the declared codes plus `forbidden`,
`invalid_input`, `rate_limited`.

## Server

`opsFor<Db, Identity extends { subject: string }>()` returns `implement(definition,
handler)` and `createRuntime(options)`. A handler is `(input, ctx)`; `ctx`:
`db`, `identity` (null only for public), `caller` (`{ surface, connectionId?,
appVersion?, platform? }`), `now()`, `log`, `effects.enqueue(effect, input)`,
`flags.isOn(name)` (async, the call's transaction, memoized per run),
`journalId`, `refuse(code, details?)`. An action's `ctx` has no `db` and adds
`run(operation, input)` and `idempotencyKey`. An undoable handler returns
`{ result, inverse: inverse(operation, input, { resource, id, version }) }`.

`createRuntime` options: `adapter`, `operations`, `effects?`, `versions?`,
`authorize?(ctx: { db, identity, caller, operation, input }, requirement: {
role?, tenant?: { kind, id, role? } }) => Promise<boolean>` (required when a
definition declares a role or tenant; runs inside the call's transaction before
the handler, and before storing a pending call, claiming an action, or running
an inverse; false is `forbidden`), `instrument?(span: { name, kind, surface },
run)`, `prefix?` (`ops_`), `logger?`, `now?`, `retry?` (`{ maxAttempts: 5,
sleep, random, onRetry }`), `outbox?` (`{ maxAttempts: 8, backoffMs, deliverAfterCommit:
true, leaseMs: 60000 }`), `retention?` (`{ journalMs: 30 d, deliveredMs: 7 d,
deadMs: 30 d }`, each only lengthened), `pendingTtlMs?` (24 h),
`actionLeaseMs?` (5 min), `rateLimiter?` (`{ hit(key, limit, windowSeconds) =>
Promise<{ allowed, retryAfterSeconds }> }`; default `memoryRateLimiter({ now?,
maxKeys?: 10000 })`, fixed windows per process on the runtime's clock).
Defining your own `app.config` throws: the runtime implements it.

`Runtime`: `call(definition, input, { identity, caller?, idempotencyKey?,
clientIp? })`
and `callByName(name, input, options)` resolve to `{ status: "done", data,
journalId, replayed }` or `{ status: "awaiting_confirmation", journalId,
message }`; `undo(journalId, options)`, `approve`, `decline`, `pending`,
`sweep({ limit: 100 })` (`{ delivered, retried, dead }`), `prune()` (`{
journal, delivered, dead }`), `start({ sweepEveryMs: 5000, pruneEveryMs:
3600000 })`, `stop()`, `idle()`, `get(name)`, `definitions`, `flags.set(name,
{ mode, percent?, userIds? })` (omitted fields keep their stored values),
`flags.list()`, `settings.get(key)` (null when unset), `settings.set(key,
value)`; each flags and settings call is its own `plain` transaction.

Rate limits: counted after the access and surface checks, before input parsing
and any transaction; key `<name>|user:<subject>` (signed out: `|ip:<address>`)
or `<name>|ip:<address>`; no key, not counted; `ctx.run` steps, approvals and
undos never counted; a limiter that throws lets the call through and logs.
Refused: `rate_limited` with `details.retryAfterSeconds`. A call with an
idempotency key repeating one this process let through (same operation, caller,
key and SHA-256 of the input) within the window is neither counted nor refused;
the call that was counted is forgotten if it fails. The memory holds at most
10,000 entries per window length (`DEFAULT_MAX_KEYS`), oldest first out.

Flags: modes `on`, `off`, `percent` (bucket = FNV-1a 32 then MurmurHash3 fmix32
of UTF-8 `name + "\0" + subject`, mod 100; on below `percent`), `users` (on for
`userIds`). Signed out: off for `percent` and `users`; an unknown flag is off.

`app.config` (`appConfig`, public read, app surface only, no `cache`): `{ flags:
Record<string, boolean>, minimumVersion: string | null, updateUrl: string |
null }`, the last two from the settings `minimum_app_version` and `update_url`
(objects of platform to string) for `caller.platform`.

Transactions: `read` is repeatable read, read only, never retried; `write` is
serializable, retried whole on 40001 and 40P01 with jittered backoff, `busy` when
exhausted; `plain` is read committed, for bookkeeping. One journal row per
non-read call, committed with the handler's writes. A create needs a key; keys
are scoped to operation, subject and key, and a repeat with other input is
`conflict`.

`defineEffect({ name, input, handler(input, { id, attempt }), maxAttempts? })`.
Effects are queued in the transaction and delivered by lease: claim (short
transaction, `for update skip locked`, `claimed_until`, attempt counted), run
(no transaction, no connection), settle (short transaction, fenced on the
claimed attempt). An unsettled lease that runs out makes the row claimable
again; with no attempts left it is marked dead.

`install(adapter, { prefix? })`, `uninstall(adapter, { prefix? }, { cascade? })`,
`status(adapter, { prefix? })`: tables `<prefix>migrations`, `<prefix>journal`,
`<prefix>outbox`, `<prefix>flags`, `<prefix>settings` in the connection's
`search_path`; migrations 1 (tables), 2 (the outbox lease, pruning indexes) and
3 (flags and settings); an advisory lock and an ownership comment.

Adapters: `OpsAdapter<Db>` is `transaction(mode, fn(tx: { db, query(text,
params) }))`. `fromDrizzle(db, { sql })` (`DrizzleTx<typeof db>` is the handler's
`ctx.db`; postgres.js, node-postgres or Bun underneath) and `fromBunSql(sql)`.
Package SQL binds strings, numbers, booleans and null only: ISO strings for
dates, text for JSON.

## HTTP

`createHttpHandler(runtime, { resolveIdentity(request), resolveCaller?(request,
identity), clientIp?(request), basePath? })` returns `(Request) =>
Promise<Response>`. `GET
<base>/<name>?input=<json>` for reads, `POST <base>/<name>` with a JSON body and
`Idempotency-Key` for the rest, `POST _undo | _approve | _decline` with `{
journalId }`, `GET _pending`. 200 `{ data, journalId }` (`Idempotent-Replayed:
true` on a replay), 202 awaiting confirmation, refusals `{ error: { code,
message, details? } }` with `Retry-After` on 429 (the limiter's
`retryAfterSeconds`, else 1) and 503 (1). A public read with `cache` skips
identity and is `public, max-age=…`; everything else `no-store` or `private,
no-store`. Headers read: `X-App-Version`, `X-App-Platform`.

The gate: with both headers and a version below the platform's
`minimum_app_version` (leading dotted numbers compared part by part, missing
parts 0), every route but `app.config`, the journal routes included, is 426
`update_required` with `details: { minimumVersion, updateUrl }`. No headers, an
unreadable version, no minimum for the platform, or a failed settings read:
not gated. The setting is cached 30 s per process (`SETTING_CACHE_MS`);
`settings.set` refreshes it in its own process.

## Client and React Query

`createOpsClient({ baseUrl, basePath?, getToken?, fetch?, appVersion?,
platform?, validateOutput?, retries?: 2, retryDelayMs?, generateKey?,
onUpdateRequired? })` (`onUpdateRequired` once per client, on the first
`update_required`):
`call` (throws `OpError`), `safeCall` (`done | awaiting_confirmation |
refused`), `undo`, `approve(definition, journalId)`, `decline`, `pending`. Input
is parsed before sending; one key per write, reused across retries of network
failures and 502/503/504.

`opQuery(client, definition, input)` is `{ queryKey: [name, input], queryFn }`;
`opMutation(client, definition)` is `{ mutationKey: [name], meta: {
invalidates }, mutationFn }` and reuses its key per variables object;
`invalidationKeys(definition)` is `[[name], …]` for each read in `invalidates`.

## Assistant tools

`createAssistantTools(runtime)` returns `{ tools, callTool(name, args, {
identity, connectionId?, idempotencyKey? }) }`; `listAssistantTools(definitions)`,
`describeTool(definition)`, `toolName(name)` (`.` to `_`, at most 64
characters). Descriptors carry `inputSchema`, `outputSchema` (absent when the
call may wait for confirmation), `annotations` (`readOnlyHint`,
`destructiveHint`, `openWorldHint`) and `_meta["mrmeg/operation"]`.

## ESLint

`opsLint({ root?, core?, clientLogic?, client?, app?, appApi?, server?,
aliases?, loaderFiles?, files?, ignores? })` (`/eslint`) returns `Linter.Config[]` registering
the plugin as `ops`; `plugin` is the same rules. Defaults: folders `core`,
`client/logic`, `client`, `app`, `app/api`, `server` relative to `root` (ESLint's
cwd); `aliases` `{ "@/": "" }`; `loaderFiles` `["loader.ts", "*.loader.ts"]`
(web loader modules, exempt from `ops/no-server-in-client`); every JS and TS
file; tests ignored. Rules:
`ops/core-imports` (core/: zod and its subpaths, `@mrmeg/ops`, relative paths
inside core/), `ops/client-logic-imports` (client/logic/: no `react`,
`react-dom`, `react-native`, `expo`, `expo-*`, `@expo/*`, `@tanstack/react-query`,
`@mrmeg/expo-ui`, subpaths included), `ops/no-server-in-client` (client/ and
app/ outside app/api/ and `app/+middleware.*`, but not a `loaderFiles` file: no
value import resolving into server/), `ops/no-client-in-server` (server/: nothing resolving into client/ or
non-API app/), `ops/definition-no-server-imports` (outside core/, a file calling
`defineOperation` imports only zod, `@mrmeg/ops` and files in core/),
`ops/no-loose-output` (`z.looseObject`, `.loose()`, `.passthrough()`,
`.catchall()` in a `defineOperation` output, through same-file variables),
`ops/refuse-with-ctx` (`throw new OpError` in a file calling `implement`).
Type-only imports (`import type`, all-`type` specifiers, `export type … from`,
import types) are exempt only from `ops/no-server-in-client`.

## Snapshot check

Bin `ops-snapshot`, run with Bun. `write --registry <module>… --out <file>`;
`check --registry <module>… --snapshot <file>`; exit 0 passed, 1 breaking, 2
usage or load error. The file is `{ version: 1, zod, operations: { [name]: {
kind, access, surfaces, errors, input, output } } }` (`zod`: the version that
emitted the schemas; sorted; JSON Schema with `io: "input"` and `io:
"output"`; internal definitions left out). A failing check against a snapshot
from another zod version leads with that: the differences may be the upgrade's,
and `write` is the fix when the definitions did not change. Allowed against
it: a new operation, a new optional input field, a new output field (nested
objects too), a new error code, a new surface. Anything else is breaking,
required to optional and back included, and the report says the fix is a new
operation name.
