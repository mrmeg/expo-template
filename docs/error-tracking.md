# Error Tracking (Sentry)

## Runtime Setup

1. Create a project at [sentry.io](https://sentry.io) and copy the DSN.
2. Add to `.env`: `EXPO_PUBLIC_SENTRY_DSN=https://your-dsn@sentry.io/123`
3. Restart the dev server.

Sentry initializes only when the DSN is set; an empty DSN is a no-op.

| | Native | Web |
|---|---|---|
| Module | `client/lib/sentry.ts` | `client/lib/sentry.web.ts` |
| SDK | `@sentry/react-native` | `@sentry/react` — keep pinned to the version `@sentry/react-native` depends on, so both platforms report through one release |
| Load | lazy `import()`, so the SDK never sits in the eager bundle | lazy `import()` deferred to `requestIdleCallback` (3 s cap) after hydration |
| Extra | — | `browserTracingIntegration()` must be passed explicitly or `tracesSampleRate` is inert in the browser SDK |

`captureException` forces the load immediately on both platforms. The server render
has no `window`, so the web module is inert there. Both use `debug: __DEV__` and
`tracesSampleRate` 1.0 in development, 0.2 in production.

`packages/ui` does not depend on Sentry. `RootErrorBoundary`
(`client/features/app/`) passes `onError` to the kit's `ErrorBoundary`, forwarding
caught errors to `captureException` with the React `componentStack` under
`contexts.react`.

### The Lazy Load on Web

`client/logic/lazyReporter.ts` does the waiting and knows nothing about Sentry's
options, so an app can take the file as it is and keep its own `init` in
`client/lib/sentry.web.ts`:

```ts
const reporter = createLazyReporter<typeof import("@sentry/react")>({
  isEnabled: () => !!getDsn() && typeof window !== "undefined",
  load: async () => {
    const Sentry = await import("@sentry/react");
    Sentry.init({ dsn: getDsn() /* this app's options */ });
    return Sentry;
  },
});

reporter.setup(); // once, at startup
reporter.use((Sentry) => Sentry.setUser({ id })); // any SDK call
```

- Errors from the global `error` and `unhandledrejection` events, and every `use`
  call, wait in order until the SDK is up (20 at most, the first ones). Then it
  stops listening, because the SDK listens for itself.
- A failed load is tried again at the next call or uncaught error, at most every
  5 seconds, and what was waiting is still sent. The chunk is a network request:
  it fails offline, and in a page left open across a deploy. Keeping the failed
  promise instead would end reporting for that tab at the moment it has the most
  to report.

## Stale Chunks After a Deploy

A deploy removes the previous build's hashed chunks, so a page that stayed open
fails the next lazy chunk it asks for. `React.lazy` keeps that failure and throws
it into the nearest error boundary on every render, so only a new document fixes
it. On web, `RootErrorBoundary` reloads the page that failed, once, and does not
report it.

| File | Holds |
|---|---|
| `client/logic/staleChunk.ts` | which errors are stale chunks, and whether a reload is allowed; no framework, no globals |
| `client/lib/staleChunkReload.ts`, `client/lib/reloadPage.ts` | the browser: `sessionStorage`, `navigator.onLine`, the reload |
| `client/features/app/RootErrorBoundary.tsx` | the boundary, the error screen and the reporting |

- **What counts.** Expo's `AsyncRequireError`, Metro's `Requiring unknown module "N"`,
  and Expo's `Chunk … did not finish registering its modules`. A test reads the
  installed runtimes and fails if an upgrade rewords them.
- **When it does not reload.** Offline; for a failure this tab already reloaded for;
  within a minute of any other such reload; when `sessionStorage` is blocked, since
  nothing could then stop a loop. The error screen shows and the error is reported.
  "Try again" there reloads too, except offline, and the browser's Back leaves the
  failed page. It does not reload by itself when the connection returns.
- **Only from the root boundary.** The boundary has already taken the screen down, so
  the reload loses nothing more. A rejected `import()` in an event handler or an
  effect never reloads, because the page still works and may hold unsaved input:
  catch it and let the next press try again, as the kit's overlays do.
- **Limits.** A failed script request looks the same for a missing file and a dropped
  connection, and `navigator.onLine` can be true without a working one: that costs one
  reload. Not covered: the page's first scripts failing before React runs, and a lazy
  chunk above the boundary (Clerk's, in `AuthProviderGate`). A route's own
  `ErrorBoundary` export catches the failure before the root one does.

## Source Maps (Production)

```bash
bun run build-web

npx sentry-cli sourcemaps upload \
  --org YOUR_ORG \
  --project YOUR_PROJECT \
  --auth-token YOUR_AUTH_TOKEN \
  dist/
```

## Native Upload Integration

Native debug-symbol and source-map upload is gated separately from the runtime DSN,
so the template still builds before Sentry is set up. Set all three in your local
shell or EAS secrets before `expo prebuild` / native builds:

```bash
SENTRY_AUTH_TOKEN=sntrys_...
SENTRY_ORG=your-org
SENTRY_PROJECT=your-project
```

With all three present, `app.config.ts` registers both config plugins —
`@sentry/react-native` and `@sentry/react-native/expo` (passed `organization` and
`project`) — wiring sentry-cli into the iOS and Android build phases. If any is
missing, neither plugin is registered and native builds skip Sentry upload entirely
instead of invoking sentry-cli without credentials.

## Disabling Sentry

- No `EXPO_PUBLIC_SENTRY_DSN` → runtime tracking is inert.
- Any of `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` missing → both
  config plugins are skipped and native builds run with no sentry-cli steps.
