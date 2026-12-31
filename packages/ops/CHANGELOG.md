# Changelog

All notable changes to `@mrmeg/ops` are documented here. This project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.0]

### Added

- `./client`: `createOfflineQueue(options)` keeps a write whose definition says
  `offline: "queue"` on the device while the server cannot be reached, and sends
  it later in order, under the idempotency key it was first sent with. Each item
  belongs to the person who made it (`open(userId)`); a refusal is kept with its
  sentence for `retry`, `edit` or `discard`; an item older than 28 days is no
  longer sent, since the server's journal may have forgotten its key.
- `./react-query`: `opQueuedMutation(queue, definition, { lane })`.
- `createOpsClient({ timeoutMs })`: a limit for each try, reading the token
  included. A try that takes longer counts as no answer.

### Changed

- A 200 whose body is not an operation's answer (`{ data, journalId }`) is
  refused as `internal` instead of resolving to `undefined`: a hotel's sign-in
  page or a proxy must not pass for a saved write.

## [0.2.1]

### Added

- `./eslint`: a `loaderFiles` option naming web loader modules (default
  `["loader.ts", "*.loader.ts"]`, a whole file name or `*` and a suffix).
  `ops/no-server-in-client` lets those files import `server/` from `client/`
  or `app/`, since a loader runs on the server only and is how a web route
  runs an operation in-process; every other rule still applies to them.

## [0.2.0]

The guards an app needs once it uses operations. Everything is additive: a
0.1.0 app keeps working, and `install()` on its next boot adds the two new
tables.

### Added

- `./eslint`: `opsLint(options?)`, flat-config objects for the layer rules
  (`ops/core-imports`, `ops/client-logic-imports`, `ops/no-server-in-client`,
  `ops/no-client-in-server`, `ops/definition-no-server-imports`,
  `ops/no-loose-output`, `ops/refuse-with-ctx`), with the folder names,
  aliases, files and ignores as options. ESLint 9+ is a new optional peer,
  used only by this entry (which imports its types only).
- Rate limits: `rateLimit: { per: "user" | "ip", limit, windowSeconds }` on a
  definition, counted before the transaction opens by `createRuntime({
  rateLimiter })` (default `memoryRateLimiter()`, in memory per process);
  `createHttpHandler({ clientIp })` supplies the client address, and a refused
  call is `rate_limited` with `Retry-After`. A retry (the same idempotency key,
  caller and input as a call this process let through) is not counted again,
  so it reaches its replay.
- Feature flags and settings: migration 3 adds `ops_flags` and `ops_settings`.
  `ctx.flags.isOn(name)` in handlers (a `percent` flag buckets users by a stable
  hash of the flag name and user id); `runtime.flags.set` / `list` and
  `runtime.settings.get` / `set` for scripts and admin operations.
- `appConfig` (`app.config`), a built-in public read every runtime implements:
  the caller's flags, and the minimum version and update link for its platform.
- The version gate: with `X-App-Platform` and an `X-App-Version` below the
  `minimum_app_version` setting, every route but `app.config` is refused
  with the new built-in refusal `update_required` (426).
  `createOpsClient({ onUpdateRequired })` is called once when that happens.
- The `ops-snapshot` bin (run with Bun): `write` records each released
  definition's kind, access, surfaces, error codes and input and output JSON
  Schema, and the zod version that emitted them; `check` fails when one
  changed in any way but a new optional input field, output field, error code
  or surface, and names the fix: a new operation name (or, when the snapshot
  came from another zod version, says the upgrade may be the cause).

### Changed

- `Retry-After` on a 429 is the limiter's wait in seconds; a handler's own
  `ctx.refuse("rate_limited")` still sends 1.
- `runtime.definitions` includes the built-in `app.config`, and defining an
  operation named `app.config` yourself now throws in `createRuntime`.

## [0.1.0]

First release: declare each server function once as an operation definition,
bind one handler to it, and reach it from every caller.

### Added

- `defineOperation`: name, kind, zod input and output, access (`public`,
  `user` or a role), tenant, surfaces (`assistant`, `siri`, `widget` opt in),
  tags, undo, confirmation outside the app, declared refusals, cache lifetime,
  `invalidates`, `offline: "queue"`, actions and internal operations; rules
  checked by the types and again at import.
- `./server`: `opsFor` (`implement`, `createRuntime`) with one runtime-opened
  transaction per call (a read-only snapshot for reads, serializable and
  retried for the rest), the nested-call guard, output parsing, idempotency
  keys, a journal row per write, undo through a stored inverse and a version
  guard, confirmation with approve, decline and a pending list, the outbox with
  lease-based delivery, actions with `ctx.run`, `authorize` for roles and
  tenants, `instrument`, `prune()` with retention periods, and `start()` /
  `stop()` timers. `install`, `uninstall` and `status` for the `ops_` tables.
  Driver-free adapters `fromDrizzle(db, { sql })` and `fromBunSql(sql)`.
- `./http`: `createHttpHandler`, a web-standard handler with the routes,
  statuses and cache headers.
- `./client`: `createOpsClient`, with input checks on the device, one
  idempotency key per write reused on its retries, and typed refusals.
- `./react-query`: `opQuery`, `opMutation` (with `meta.invalidates`) and
  `invalidationKeys`.
- `./mcp`: assistant tool descriptors and `callTool`, with no MCP SDK.
- `./testing`: `asCaller`, `refusalOf`, `readJournal`, `readOutbox`,
  `memoryLogger`.
