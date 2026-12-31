# Changelog

All notable changes to `@mrmeg/expo-analytics` are documented here. This project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0]

### Added

- `tracker.discard()`: drops everything not sent yet, in memory and in storage,
  with the open session and acquisition, so it cannot go out with the next
  user's headers. `reset()` only tries to flush, and leaves queued what the
  server did not take. Call `discard()` after it, and whenever the signed-in
  user changes or leaves without a sign-out.
- `clientEvents` on `createAnalyticsServer`: the only event names the public
  ingest endpoint takes, besides the reserved `$` ones. Without it anyone can
  post an event your server counts with `track()`. Default: every valid name.

### Changed

- The ingest endpoint answers 400 to a batch whose `context.platform` is
  `server`, the mark of the host's own events. A process of yours that posted
  with `createTracker({ platform: "server" })` should call `track()` instead.

### Fixed

- A cookieless session no longer moves to the next user when one signs out and
  another signs in within 30 minutes, or when two signed-in people share an
  address and user agent. Each gets a session of their own.
- After `setEnabled(false)`, a send still waiting for `headers()` no longer
  sends the events that were dropped, and a flush after `setEnabled(true)` no
  longer waits for the old one.

## [0.1.1]

### Fixed

- An idle tracker no longer calls the host's `headers()` every flush interval.
  It read them before checking for queued events, so an app whose `headers`
  returns an auth token had its token getter (and any refresh behind it) run
  every 30 seconds with nothing to send. Headers are now read once per batch,
  only when a send follows; the first batch still reads them synchronously, so
  `reset()` sends with the headers of the user signing out.
- `setEnabled(false)` during the tracker's first storage read no longer lets
  that read bring the stored queue back once the tracker is enabled again. A
  host that drops the queue when a user signs out (off, then on) could
  otherwise send the previous user's stored events under the next one.

### Added

- `trackEventId(appId, name, id)` is exported from `./server`: the id server
  `track` stores for a non-UUID `id`, for hosts that need to find their own
  events.

## [0.1.0]

First release: self-hosted, first-party analytics for Expo and web apps, stored
in the host's own Postgres.

### Added

- Trackers: `createTracker` (`@mrmeg/expo-analytics`, transport and storage
  injected), `createWebTracker` (`/web`: cookieless by default, `persist` for a
  localStorage id and idle sessions, automatic pageviews from the History API,
  landing-URL acquisition, unload flush by beacon) and `createNativeTracker`
  (`/native`: injected AsyncStorage-compatible storage, `AppState` sessions).
  Typed event maps, batching, retries with backoff, `setEnabled` consent (a
  tracker created with `enabled: false` attaches no History wrapper, listener,
  `AppState` subscription, timer, storage access or request until enabled),
  `reset` on sign-out. The web tracker's `sanitizePath` rewrites or skips every
  path read from the location (pageviews, landing path, the path of later
  events), for routes that carry tokens.
- `createAnalyticsServer` (`/server`): `POST <basePath>/e` ingest with
  server-side user resolution (`resolveUserId`), cookieless visitor ids from a
  daily-rotated salt (client IP from `cf-connecting-ip`, then
  `x-forwarded-for`, then `x-real-ip`), sessions maintained at ingest, bot
  filtering, and an origin check; `track` (any stable provider `id`, mapped to a
  deterministic UUID; refused events reported to `onError`), `identify` (with
  `createdAt` backfill and `excluded`), `recordRevenueEvents` (times as ms,
  `Date` or ISO string), tracked links (`/go/:channel`), and `prune`. `sql` may
  be a function, called on first database use.
- Mounting: `handle(request)` for Fetch runtimes (Expo Router API routes,
  Next.js, Bun) and `toNodeHandler` for Express and `node:http`.
- Seven tables installed by `install()` or `expo-analytics install`, in the
  connection's schema with a prefix (default) or a dedicated schema; `status()`,
  and `uninstall()` that drops exactly those tables. The CLI names its target
  (host, port, database, placement, prefix; never credentials) before acting. No foreign keys to host
  tables. `fromPostgresJs` and `fromPg` adapters; the package ships no driver.
- Reports: overview, product (active users, new users, activation), retention
  (three modes, daily cohorts, weekly grid), funnels, acquisition by channel,
  web traffic, and revenue (MRR, movements, trial conversion, churn, totals),
  as `server.metrics.*`, an admin-only JSON and CSV query API, and a built-in
  dashboard closed until `isAdmin` is supplied.
- `/metrics`: the report types, the pure functions behind every figure,
  `resolveDateRange`, `toCsv`, and display formatting.
