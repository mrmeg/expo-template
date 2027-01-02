## Project Guidance

Bun-managed Expo template with nine reusable workspace packages. Code directly
unless the user asks for a plan.

### How To Work

- Reusable code goes in its package: UI in `packages/ui`; media contracts and processing in `packages/media`; RevenueCat purchases, entitlement state and webhook helpers in `packages/purchases`; event tracking, analytics tables, metrics and the dashboard in `packages/analytics`; operation definitions and their runtime in `packages/ops`; branded email in `packages/email`, with the starter's brand in `server/email/brand.ts`. App integrations stay under `client/`, `server/`, `app/api/` or `shared/`.
- Durable template guidance goes in `docs/` or the relevant package README, where the next agent will find it.
- Report a test, build, UI check or CI run as passing only from output produced in this session. A remembered pass describes an earlier tree.

### Docs

| Doc | Path | Purpose |
|-----|------|---------|
| README | [`README.md`](README.md) | What the template is, what you get, how to try it; setup, optional features, the production server, operations, scripts, architecture, CI, deployment |
| Contributing | [`CONTRIBUTING.md`](CONTRIBUTING.md) | Code style, workflow, the verify gates, package tasks |
| LLM Entry Point | [`llms.txt`](llms.txt) | Index of fetchable LLM docs for external consumers |
| LLM Bundle | [`llms-full.txt`](llms-full.txt) | Generated concat of the LLM docs; rebuild with `bun run docs:llms` |
| LLM Examples Index | [`llms-examples.txt`](llms-examples.txt) | Generated raw-URL index of demo routes, screens, components, server files |
| Template Guide | [`docs/template-modernization-guide.md`](docs/template-modernization-guide.md) | LLM-facing component, screen-template, and modernization reference |
| Migration Guide | [`docs/migration-guide.md`](docs/migration-guide.md) | Portable, self-contained guide for migrating an external Expo app to this baseline |
| Upgrading | [`docs/upgrading.md`](docs/upgrading.md) | The steps an app follows to take the current `@mrmeg/expo-ui` and `@mrmeg/expo-metro`; update it in the PR that bumps either. Also the template changes an existing app carries over in order, such as media ownership |
| Server Guide | [`docs/server-guide.md`](docs/server-guide.md) | Server output, rendering, web document scrolling, API routes, the database, operations (`/api/ops`, the Tasks demo), data loaders, middleware, replication checklist |
| Bundle Analysis | [`docs/bundle-analysis.md`](docs/bundle-analysis.md) | What a first visit costs, the wire budget, export-content, bundle-size and first-load guards, baseline update steps |
| Styling Engine Comparison | [`docs/styling-engine-comparison.md`](docs/styling-engine-comparison.md) | Measured styling-engine pilots and the decision to keep `StyleSheet` in `@mrmeg/expo-ui` |
| Brand | [`docs/brand.md`](docs/brand.md) | Positioning, palette, type, radii/elevation/rhythm, the mark and its SVG masters, what a fork replaces |
| Design System Sync | [`docs/design-system-sync.md`](docs/design-system-sync.md) | Re-syncing the Claude design system artifact from `packages/ui`: `bun run design-system:build` (bundle, types, token check), `bun run design-system:email` (the email cards), `bun run design-system:preview` (cards in headless Chrome), what stays by hand, publishing as a separate step |
| Error Tracking | [`docs/error-tracking.md`](docs/error-tracking.md) | Sentry runtime (native + web) and native upload setup |
| E2E Tests | [`docs/e2e.md`](docs/e2e.md) | Maestro blank-env smoke suite: flows, setup, selector conventions, CI status |
| Media Worker Migration | [`docs/media-worker-migration.md`](docs/media-worker-migration.md) | Shared media Worker contract and migration checklist |
| Media Worker | [`workers/media/README.md`](workers/media/README.md) | The Cloudflare Worker behind the shared media API: deploy and token provisioning; outside the Bun workspace |
| Blocks | [`client/blocks/README.md`](client/blocks/README.md) | What a block is, its rules, adding one |
| UI Package | [`packages/ui/README.md`](packages/ui/README.md) | `@mrmeg/expo-ui` install, setup, components, theming, publishing |
| UI Source Map | [`packages/ui/src/README.md`](packages/ui/src/README.md) | For changing the kit: which file holds what, near copies that change together, and traps the tests do not catch |
| Media Package | [`packages/media/README.md`](packages/media/README.md) | `@mrmeg/expo-media` install, setup, processing, server handlers |
| Purchases Package | [`packages/purchases/README.md`](packages/purchases/README.md) | `@mrmeg/expo-purchases` RevenueCat client, entitlement store, gating, pure webhook/ledger helpers, setup and store-review checklists |
| Analytics Package | [`packages/analytics/README.md`](packages/analytics/README.md) | `@mrmeg/expo-analytics` web and native trackers, ingest server, installable Postgres tables, metric definitions, privacy, dashboard and query API, CLI |
| Ops Package | [`packages/ops/README.md`](packages/ops/README.md) | `@mrmeg/ops` operation definitions, `implement` and the transactional runtime (journal, undo, confirmation, outbox by lease, pruning), roles and tenants via `authorize`, `fromDrizzle` / `fromBunSql`, HTTP routes, client, React Query, assistant tools, flags and settings, the version gate, rate limits, the ESLint config and `ops-snapshot`, scratch Postgres for its database suites |
| Platform Package | [`packages/platform/README.md`](packages/platform/README.md) | Push definitions and handlers, app link associations, calendar files and iOS scene lifecycle |
| Email Package | [`packages/email/README.md`](packages/email/README.md) | `@mrmeg/email` brand and its checks, blocks, `renderEmail` and what it refuses, the thirteen default templates, sending with SES v2 and `fetch`, the Cognito templates and code detection, `mrmeg-email preview`, rules for email words |
| Lint Package | [`packages/lint/README.md`](packages/lint/README.md) | `@mrmeg/eslint-plugin-expo-ui` rules, CLI (`bun lint:ui`), settings, style contracts, adoption in other projects, troubleshooting, release |
| Metro Package | [`packages/metro/README.md`](packages/metro/README.md) | `@mrmeg/expo-metro` `withBundleOptimizations`: tree-shaking env flags, zod locale stub, composing with other resolver wrappers, opting out; `barrel-imports`; `expo-export-check` and how to pick a marker |
| Agent Evals | [`evals/agents/README.md`](evals/agents/README.md) | Does package guidance help agents? Task set, guidance variants, deterministic scoring, isolation probe, spend gate; `node scripts/run-agent-evals.mjs --dry-run`; real runs cost money |

### Tech Stack

| Layer | Tech | Notes |
|-------|------|-------|
| Package manager | Bun | `bun.lock`, which CI installs with `--frozen-lockfile`; the version is pinned in `.bun-version`, the one place every CI job reads it from |
| App runtime | Expo SDK 58, React 19.3, React Native 0.88 | Expo Router entry, native and web targets |
| Router | Expo Router 58 | Typed routes, API routes, server output and rendering, middleware, data loaders |
| Language | TypeScript 6 strict | `@/*` points at the repo root |
| UI | `@mrmeg/expo-ui` | Components, tokens, theme state; motion on Reanimated 4 in `.native` files only and plain CSS on web, so the web bundle carries no animation library; on npm |
| Media | `@mrmeg/expo-media` | Client hooks, processing, S3/R2 server handlers; on npm |
| Purchases | `@mrmeg/expo-purchases` | RevenueCat client, entitlement store, gating, webhook helpers; not used by the template app; not on npm |
| Analytics | `@mrmeg/expo-analytics` | First-party trackers, ingest and reports on the host's own Postgres, admin dashboard; counts the template's domain events (`server/analytics/`) and screen views (`client/lib/analytics/`, off without `EXPO_PUBLIC_ANALYTICS_ENABLED`), dashboard closed; on npm; database suites need `ANALYTICS_TEST_DATABASE_URL` |
| Operations | `@mrmeg/ops` | Each server function declared once and served to the app, web loaders, widgets, Siri and assistants; runs the template's own server functions (`/api/ops`, the Tasks demo); database suites need `OPS_TEST_DATABASE_URL` (`packages/ops/scripts/pg.sh up`); not on npm |
| Email | `@mrmeg/email` | Branded HTML and text email as pure functions; sends nothing (`toSesV2Input` shapes SES input); `bun run email:preview`, `bun run auth:emails`; on npm |
| Lint | `@mrmeg/eslint-plugin-expo-ui` | Design-system rules; not on npm, so no consuming app runs them yet |
| Metro | `@mrmeg/expo-metro` | `withBundleOptimizations` for `metro.config.js`, `barrel-imports` for `babel.config.js`, and `expo-export-check` over the web export (`export-checks.json`, `bun run export-check`); Node only, never bundled; on npm |
| State/data | Zustand 5, TanStack React Query 5 | Persisted client stores; query defaults in app providers |
| Auth | Clerk or AWS Amplify/Cognito | Optional, env-selected (Cognito wins when both are set) behind a shared `AuthClient`/`TokenVerifier`; `bun run init --auth` removes the unused provider's SDKs |
| Billing | Stripe hosted-external baseline | Optional; off without Stripe and server env |
| Database | Postgres through Drizzle, migrations by `drizzle-kit` | Optional, off without `DATABASE_URL`; one schema and one login role per app; `bun run db:local` starts a scratch cluster; the app's database suites need `TEMPLATE_TEST_DATABASE_URL` |
| Server | Bun (`server.bun.ts`) | Expo Server adapter, compression, CORS, rate limits, security headers |
| Observability | `@sentry/react-native` (native), `@sentry/react` (web, lazy) | Runtime DSN and native upload are separately env-gated |
| Testing | Jest 30, jest-expo, RNTL 14 | `bun run verify` runs exactly what CI's `validate` job runs; the gates are in [`CONTRIBUTING.md#verify-gates`](CONTRIBUTING.md#verify-gates) |

### Project Notes

- Use the scripts in `package.json` rather than generic Expo or npm commands: they carry this repo's setup (`bun run start` is the Bun production server, not `expo start`; `bun run build` raises Node's heap and precompresses the output). Package tasks are `bun run pkg <ui|media|purchases|lint|metro|analytics|ops|email|platform> <typecheck|test|build|pack|consumer-smoke|release>`; publishing is in [`README.md#publishing-packages`](README.md#publishing-packages).
- Quote route paths in shell commands (`'app/(main)/(tabs)/index.tsx'`), since zsh treats parentheses and brackets as glob syntax.
- The design-system lint rules apply to `app/`, `client/` and `shared/`, but `bun run lint`, the verify gate, lints only `app/`, `core/`, `client/logic/` and `server/`. The rest of `client/` and all of `shared/` are checked only by `bun lint:ui`, so run `bun lint:ui --changed` after UI edits. Use the token, variant or component a message names. A disable comment needs a `-- reason`; nothing checks that, but without one the next agent cannot tell a deliberate exception from a mistake.
- App UI follows the screen layout in [`packages/ui/LLM_USAGE.md`](packages/ui/LLM_USAGE.md#screen-layout) and the copy and motion rules in [`docs/brand.md`](docs/brand.md#copy-and-motion). No check covers copy: sentence case, no em dashes in UI strings (a lone `"—"` stays as the empty-value placeholder), and no invented testimonials, ratings, deltas or metrics in demos, where sample figures say they are samples.
- Auth, billing, media, Sentry and the database fail closed when their env is missing, so a blank `.env` keeps the template explorable (no `DATABASE_URL`: `/api/ops/*` answers 503 `not_configured` and the Tasks demo shows its not-configured state).
- Where logic goes: `core/` holds operation definitions and pure rules, `client/logic/` framework-free client code, `server/` handlers, the operations runtime and the database, and `client/` and `app/` are views and bindings. `bun run lint:layers` holds the boundaries and its messages name the layer. The one designed exception is a web loader: a module named `loader.ts` or `*.loader.ts` runs only on the server and may load `server/` with a dynamic `import()` inside the loader body, because Metro leaves it out of client bundles (`metro/resolverRules.js`). Put every in-process loader in such a file.
- Route files hold no logic: a screen route declares `generateMetadata = routeMetadata`, which puts its title and description from `client/lib/pageSeo.ts` in the server's HTML, and re-exports its screen (or declares `loader` and `default`, as `app/(main)/(demos)/tasks.tsx` does), and an `app/api/**/+api.ts` file hands the request to a `server/` function. That keeps behavior inside the layers above.
- A new server function is an operation, not a new `+api.ts` route, so every caller (app, loader, assistant) reaches it the same way: `bun run generate operation <domain.verb>` writes the definition, handler, database test and registry line. Run `bun run ops:snapshot` when releasing. The Tasks demo (`core/tasks/`, `server/tasks/`, `client/features/tasks/`) is the worked example; see [`docs/server-guide.md`](docs/server-guide.md#operations).
- Each analytics event has one sender, by the map it is in (`core/analytics/events.ts`). A domain event (`ServerEvents`) comes from the operation's handler, `track(ctx, "task_completed", { task_id })` from `server/analytics/track.ts`, so it counts once whatever surface called and only if the write commits. A screen sends views and interactions only (`ClientEvents`), with `useScreenViewed` and `track` from `client/lib/analytics`. Properties are ids and enums, never what a person typed ([`docs/server-guide.md`](docs/server-guide.md#analytics)).
- A chunk that loads on mount is invisible to `first-load`, which reads only the HTML. `bun run wire-budget` counts what a first visit really transfers, so run it after touching a route's imports, `entry.web.js`, a lazy boundary or a dependency ([`docs/bundle-analysis.md`](docs/bundle-analysis.md#wire-budget)).
- Web is server-rendered per request, and the server has no DOM: anything the first render needs comes off the request (`shared/ssrViewport.ts`, `shared/ssrColorScheme.ts`), and styles must be registered at module scope for `client/features/app/SsrStyleFlush.tsx` to serialize them ([`docs/server-guide.md`](docs/server-guide.md)). Jest and `tsc` do not exercise that path, so verify web changes in a browser against `bun run build && bun run start`.
- On web the browser scrolls the page (`<UIProvider webDocumentScroll>`) so mobile toolbars collapse. A screen root that scrolls is `Screen scroll`, not a raw `ScrollView`; chrome that must stay put is `position: sticky`; an overlay that covers the window uses `webFixedFill` and, if modal, `useWebDocumentScrollLock`, and wraps its content in `WebDocumentScrollOff` so a `Screen scroll` inside keeps its own scroller (the kit's overlays already do). Virtualized-list screens keep their own scroller. See [`docs/server-guide.md`](docs/server-guide.md#web-document-scrolling).
- The app's tabs, their titles and the pages beside them are one list, `client/features/navigation/navDestinations.ts`; how to choose them, and the side-by-side check to run before calling a screen done, are in [`docs/brand.md`](docs/brand.md#tabs). Its colors are in `shared/config/brandTheme.ts`.
- The gallery routes under `app/(main)/(demos)` are one-line lazy shells; their bodies are in `client/showcase/*Screen.tsx`, and Looks reference values come from `client/showcase/lookReference.ts`, not typed by hand.
- `README.md`, `AGENTS.md` and `llms.txt` state versions, counts (component families, screen templates, blocks), the package list and the docs index, and `bun run docs:versions:check` holds them to the code: fix the doc it names. Each package README says whether npm has the package on a `**Status:**` line, and `README.md`'s package table repeats it; change both in the PR that prepares a package's first release, since `bun run packages:drift-check` fails once npm has a package those still call unpublished.
- Generated files (icon modules, template and block registries, the expo-ui component index and `llms-full.md`, `llms-full.txt`, `llms-examples.txt`) come from sources that `bun run gen --list` names: edit the source and run `bun run gen`, since a hand edit is overwritten and fails `gen --check`. Rasterizing tab icons needs `rsvg-convert`.

## Agent Workflow

<!-- agent-framework:v12 -->

Use this workflow only for planned work; normal coding requests proceed directly. `grill` or `wayfinder` → `write-spec` → `shift` → `review-shift`, with `review-spec` optional; the skills carry the spec and PR lifecycle.

- Specs and decision maps live in the maintainers' notes vault, never in this repo. `VAULT_ROOT` is its folder and `VAULT_REPO` its git remote; your own agent instructions or environment set them. `vault specs` lists this repo's queue, and changes go in only by `vault commit`.
- Specs, `agent/*` branches, and their worktrees hold only live work; nothing outlives its PR.
- Create no report, plan, summary, or handoff files; that content belongs in the reply or the PR description.
- Project memory is this repo's note in the vault; follow the vault's own rules for agents.
- In a cloud session or on another machine, use the vault clone in the environment, or clone `$VAULT_REPO` to `$VAULT_ROOT`. With neither set, or if you can't reach the vault, say so; don't keep notes or specs anywhere else.
- Local credentials and private test data live in the ignored `/.secrets/` folder, never in the vault.
- Keep target branches clean and synchronized. Verify with fresh command output.
