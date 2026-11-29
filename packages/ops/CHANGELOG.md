# Changelog

All notable changes to `@mrmeg/ops` are documented here. This project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
