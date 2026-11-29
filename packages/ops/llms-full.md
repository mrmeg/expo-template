# @mrmeg/ops Full Reference

Package-owned: operation definitions and their rules, the runtime (one
transaction per call, retries, output parsing, the nested-call guard), the
journal (idempotency keys, undo, confirmation) and the outbox, three installable
tables and their migrations, the HTTP transport, the client, React Query
options, assistant tool descriptors, and test helpers. App-owned: the Postgres
database and driver, token verification (`resolveIdentity`), which surface a
credential maps to, `authorize` for roles and tenants, `versions` for undo
guards, the effects' outside services, and the MCP server itself.

Entrypoints: `.` (definitions, refusals, wire types), `/server`, `/http`,
`/client`, `/react-query`, `/mcp`, `/testing`. `.`, `/client` and
`/react-query` run in Hermes and browsers and import no Node built-in;
`/server` uses `node:async_hooks`.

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
not tagged money), `action?`, `internal?` (no surfaces).

A read cannot be undoable, confirm, be an action, invalidate, or be queued
offline. An action cannot be undoable. `isOperation`, `allowsSurface`,
`accessRole`, `refusalMessage`, `isKnownCode`. Types: `InputOf`,
`ParsedInputOf`, `OutputOf`, `CodesOf`, `RefusalCodeOf`, `AnyOperation`.

## Refusals

`OpError(code, details?, message?)`, `isOpError` (works across two copies of
the module). Built-in codes and statuses: `unauthenticated` 401, `forbidden`
403, `invalid_input` 400, `not_found` 404, `conflict` 409, `rate_limited` 429,
`busy` 503, `internal` 500; a declared code is 422. `unreachable` is raised by
the client only. Handlers may raise the declared codes plus `forbidden`,
`invalid_input`, `rate_limited`.

## Server

`opsFor<Db, Identity extends { subject: string }>()` returns `implement(definition,
handler)` and `createRuntime(options)`. A handler is `(input, ctx)`; `ctx`:
`db`, `identity` (null only for public), `caller` (`{ surface, connectionId?,
appVersion?, platform? }`), `now()`, `log`, `effects.enqueue(effect, input)`,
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
`actionLeaseMs?` (5 min).

`Runtime`: `call(definition, input, { identity, caller?, idempotencyKey? })`
and `callByName(name, input, options)` resolve to `{ status: "done", data,
journalId, replayed }` or `{ status: "awaiting_confirmation", journalId,
message }`; `undo(journalId, options)`, `approve`, `decline`, `pending`,
`sweep({ limit: 100 })` (`{ delivered, retried, dead }`), `prune()` (`{
journal, delivered, dead }`), `start({ sweepEveryMs: 5000, pruneEveryMs:
3600000 })`, `stop()`, `idle()`, `get(name)`, `definitions`.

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
`<prefix>outbox` in the connection's `search_path`; migrations 1 (tables) and 2
(the outbox lease, pruning indexes); an advisory lock and an ownership comment.

Adapters: `OpsAdapter<Db>` is `transaction(mode, fn(tx: { db, query(text,
params) }))`. `fromDrizzle(db, { sql })` (`DrizzleTx<typeof db>` is the handler's
`ctx.db`; postgres.js, node-postgres or Bun underneath) and `fromBunSql(sql)`.
Package SQL binds strings, numbers, booleans and null only: ISO strings for
dates, text for JSON.

## HTTP

`createHttpHandler(runtime, { resolveIdentity(request), resolveCaller?(request,
identity), basePath? })` returns `(Request) => Promise<Response>`. `GET
<base>/<name>?input=<json>` for reads, `POST <base>/<name>` with a JSON body and
`Idempotency-Key` for the rest, `POST _undo | _approve | _decline` with `{
journalId }`, `GET _pending`. 200 `{ data, journalId }` (`Idempotent-Replayed:
true` on a replay), 202 awaiting confirmation, refusals `{ error: { code,
message, details? } }` with `Retry-After: 1` on 429 and 503. A public read with
`cache` skips identity and is `public, max-age=…`; everything else `no-store` or
`private, no-store`. Headers read: `X-App-Version`, `X-App-Platform`.

## Client and React Query

`createOpsClient({ baseUrl, basePath?, getToken?, fetch?, appVersion?,
platform?, validateOutput?, retries?: 2, retryDelayMs?, generateKey? })`:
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
