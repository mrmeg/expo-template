## Project Guidance

Bun-managed Expo template with reusable UI and media packages. Code directly
unless the user asks for a plan.

### How To Work

- Read this file first, then load only what the task needs.
- Validate with fresh command output; never claim tests, builds, UI checks, or CI passed from memory.
- Keep durable template guidance in `docs/` or the relevant package README.
- Reusable UI goes in `packages/ui`; reusable media contracts and processing in `packages/media`; reusable RevenueCat purchases, entitlement state, and webhook helpers in `packages/purchases`; reusable event tracking, analytics tables, metrics, and the analytics dashboard in `packages/analytics`; operation definitions and the runtime that serves them to every caller in `packages/ops`.
- App integrations stay under `client/`, `server/`, `app/api/`, or `shared/`.

### Docs

| Doc | Path | Purpose |
|-----|------|---------|
| LLM Entry Point | [`llms.txt`](llms.txt) | Index of fetchable LLM docs for external consumers |
| LLM Bundle | [`llms-full.txt`](llms-full.txt) | Generated concat of the LLM docs; rebuild with `bun run docs:llms` |
| LLM Examples Index | [`llms-examples.txt`](llms-examples.txt) | Generated raw-URL index of demo routes, screens, components, server files |
| Template Guide | [`docs/template-modernization-guide.md`](docs/template-modernization-guide.md) | LLM-facing component, screen-template, and modernization reference |
| Migration Guide | [`docs/migration-guide.md`](docs/migration-guide.md) | Portable, self-contained guide for migrating an external Expo app to this baseline |
| Server Guide | [`docs/server-guide.md`](docs/server-guide.md) | Server output, rendering, web document scrolling, API routes, the database, operations (`/api/ops`, the Tasks demo), data loaders, middleware, replication checklist |
| Bundle Analysis | [`docs/bundle-analysis.md`](docs/bundle-analysis.md) | Bundle-size guard usage and baseline update steps |
| Brand | [`docs/brand.md`](docs/brand.md) | Positioning, palette, type, radii/elevation/rhythm, the mark and its SVG masters, what a fork replaces |
| Error Tracking | [`docs/error-tracking.md`](docs/error-tracking.md) | Sentry runtime (native + web) and native upload setup |
| E2E Tests | [`docs/e2e.md`](docs/e2e.md) | Maestro blank-env smoke suite: flows, setup, selector conventions, CI status |
| Media Worker Migration | [`docs/media-worker-migration.md`](docs/media-worker-migration.md) | Shared media Worker contract, consumer migration checklists, legacy-worker teardown |
| UI Package | [`packages/ui/README.md`](packages/ui/README.md) | `@mrmeg/expo-ui` install, setup, components, theming, publishing |
| Media Package | [`packages/media/README.md`](packages/media/README.md) | `@mrmeg/expo-media` install, setup, processing, server handlers |
| Purchases Package | [`packages/purchases/README.md`](packages/purchases/README.md) | `@mrmeg/expo-purchases` RevenueCat client, entitlement store, gating, pure webhook/ledger helpers, setup and store-review checklists |
| Analytics Package | [`packages/analytics/README.md`](packages/analytics/README.md) | `@mrmeg/expo-analytics` web and native trackers, ingest server, installable Postgres tables, metric definitions, privacy, dashboard and query API, CLI |
| Ops Package | [`packages/ops/README.md`](packages/ops/README.md) | `@mrmeg/ops` operation definitions, `implement` and the transactional runtime (journal, undo, confirmation, outbox by lease, pruning), roles and tenants via `authorize`, `fromDrizzle` / `fromBunSql`, HTTP routes, client, React Query, assistant tools, flags and settings, the version gate, rate limits, the ESLint config and `ops-snapshot`, scratch Postgres for its database suites |
| Lint Package | [`packages/lint/README.md`](packages/lint/README.md) | `@mrmeg/eslint-plugin-expo-ui` rules, CLI (`bun lint:ui`), settings, style contracts, adoption in other projects, troubleshooting, release |
| Metro Package | [`packages/metro/README.md`](packages/metro/README.md) | `@mrmeg/expo-metro` `withBundleOptimizations`: tree-shaking env flags, zod locale stub, composing with other resolver wrappers, opting out |
| Agent Evals | [`evals/agents/README.md`](evals/agents/README.md) | Does package guidance help agents? Task set, guidance variants, deterministic scoring, isolation probe, spend gate; `node scripts/run-agent-evals.mjs --dry-run`; real runs cost money |

### Tech Stack

| Layer | Tech | Notes |
|-------|------|-------|
| Package manager | Bun | `bun.lock`; CI installs with `bun install --frozen-lockfile` |
| App runtime | Expo SDK 58 (beta), React 19.3, React Native 0.88 (RC) | Expo Router entry, native and web targets |
| Router | Expo Router 58 | Typed routes, API routes, server output, server rendering, middleware (stable) and data loaders |
| Language | TypeScript 6 strict | Path alias `@/*` points at repo root |
| UI | `@mrmeg/expo-ui` workspace package | RN primitives, design tokens, theme state, reusable components; default Refined look (Allo, neutral greys), `applyLook(classicLook)` for the old one; motion runs on Reanimated 4 in `.native` files only and plain CSS on web (no animation library in the web bundle) |
| Media | `@mrmeg/expo-media` workspace package | Client hooks, processing helpers, S3/R2 server handlers |
| Purchases | `@mrmeg/expo-purchases` workspace package | RevenueCat client, entitlement store, paywall gating, pure webhook/ledger helpers; optional peers `react-native-purchases` / `react-native-purchases-ui`, not used by the template app |
| Analytics | `@mrmeg/expo-analytics` workspace package | Self-hosted first-party analytics: web/native trackers, ingest and reports on the host's own Postgres (`fromPostgresJs` / `fromPg`, no bundled driver), admin-only dashboard; optional peer `react-native`; database suites run when `ANALYTICS_TEST_DATABASE_URL` is set (CI sets it); not used by the template app; on npm |
| Operations | `@mrmeg/ops` workspace package | Each server function declared once (zod input and output, access, surfaces) with one handler, reached by the app, web loaders, widgets, Siri and assistants; runs on the host's Postgres through `fromDrizzle` / `fromBunSql` (no bundled driver); peer `zod`, optional peer `eslint` for `./eslint` only; feature flags, the built-in `app.config` read, a minimum-app-version gate and per-operation rate limits; `./eslint` layer rules (`opsLint()`) and the `ops-snapshot` check that released definitions change only by addition; database suites run when `OPS_TEST_DATABASE_URL` is set (CI sets it; `packages/ops/scripts/pg.sh up` locally); the template's own server functions run on it (`/api/ops`, the Tasks demo); not yet on npm |
| Lint | `@mrmeg/eslint-plugin-expo-ui` workspace package | Design-system ESLint rules; `bun lint:ui` for `app`, `client`, `shared`; publishable but not yet on npm (first release pending); reads `packages/ui/src` here and `dist/design-system.json` in consumers |
| Metro | `@mrmeg/expo-metro` workspace package | Plain CommonJS, no dependencies, Node only (loaded by `metro.config.js`, never bundled): `withBundleOptimizations` sets the tree-shaking env flags and stubs zod's locale barrel; publishable but not yet on npm (first release pending) |
| State/data | Zustand 5, TanStack React Query 5 | Persisted client stores; query defaults in app providers |
| Auth | Clerk or AWS Amplify/Cognito | Optional; env-selected (Clerk publishable key, or both Cognito vars; Cognito wins if both) behind a shared `AuthClient`/`TokenVerifier`; `bun run init --auth` removes the unused provider's SDKs and stubs its modules (`--keep-auth-sdks` opts out) |
| Billing | Stripe hosted-external baseline | Optional; disabled unless Stripe/server env is configured |
| Database | Postgres through Drizzle (`drizzle-orm`, `postgres`), migrations by `drizzle-kit` | Optional; off without `DATABASE_URL` (`server/db/client.ts`); one schema and one login role per app; `bun run db:local` (scratch `pg_ctl` cluster), `db:migrate`, `db:install`; the app's database suites need `TEMPLATE_TEST_DATABASE_URL` |
| Server | Bun server (`server.bun.ts`) | Expo Server adapter, compression, CORS, rate limits, security headers |
| Observability | `@sentry/react-native` (native), `@sentry/react` (web, lazy) | Runtime DSN and native upload config are separately env-gated |
| Testing | Jest 29, jest-expo, RNTL 14 | `bun run verify` is the gate list CI's `validate` job runs; the gates are in [`CONTRIBUTING.md#verify-gates`](CONTRIBUTING.md#verify-gates) (`bun run verify --list` prints them) |

### Project Notes

- Use the exact package scripts in `package.json`; do not substitute generic Expo or npm commands when a local Bun script exists. Workspace package tasks run as `bun run pkg <ui|media|purchases|lint|metro|analytics|ops> <typecheck|test|build|pack|consumer-smoke|release>`; releases and CI publishing are in [`README.md#publishing-packages`](README.md#publishing-packages).
- Bun is pinned in `.bun-version`, the one place every CI job reads it from.
- Quote route paths with parentheses or brackets in shell commands, for example `'app/(main)/(tabs)/index.tsx'`.
- Design-system rules — raw colors, off-scale spacing, appearance overrides on `@mrmeg/expo-ui` components, raw primitives the design system already wraps, icon-library imports (Lucide, vector icons) — are enforced by `@mrmeg/eslint-plugin-expo-ui` ([`packages/lint/README.md`](packages/lint/README.md)) through `bun run lint`, which covers `app/`, `core/`, `client/logic/` and `server/`. `bun lint:ui` lints `app`, `client`, and `shared` for design-system violations alone, `--changed` narrows it to the files you touched, and `--doctor [file]` checks the plugin, the config, and the design system are wired. Read the message and use the token, variant, or component it names; never disable one of these rules without a `-- reason` on the disable comment.
- Screens are flat: one 16pt horizontal inset (`spacing.screenPadding`), lists and settings as `ItemGroup` + `Item` rows, no bordered, shadowed, or tinted panels as layout, and `Card` only for one item in a collection or one tappable object. Rules: [`packages/ui/LLM_USAGE.md`](packages/ui/LLM_USAGE.md#screen-layout); a full screen: [`packages/ui/docs/components/Item.md`](packages/ui/docs/components/Item.md#minimal-examples).
- Auth, billing, media, Sentry, and the database must fail closed when env is missing; a blank `.env` keeps the template explorable (no `DATABASE_URL`: `/api/ops/*` answers 503 `not_configured` and the Tasks demo shows its not-configured state).
- Where logic goes, four layers, held by `opsLint()` (`bun run lint:layers`, a verify gate, over all of `app/`, `client/`, `core/` and `server/`; `bun run lint` runs the same rules over the folders it covers): `core/` holds operation definitions and pure rules and imports only zod, the `@mrmeg/ops` root and `core/` by relative path (`core/tasks/operations.ts`); `client/logic/` holds framework-free client code, no React, Expo, TanStack or `@mrmeg/expo-ui` (draft validation, optimistic patches, which state a screen shows); `server/` holds handlers (`server/<domain>/`), the runtime (`server/ops/`) and the database (`server/db/`), and never imports `client/` or a non-API `app/` file; `client/` and `app/` are views and bindings and import `server/` for types only. A web loader is the one designed exception: a module named `loader.ts` or `*.loader.ts` (`client/features/tasks/loader.ts`, `client/features/server-alpha/loader.ts`) runs only on the server and may load `server/` with a dynamic `import()` inside the loader body, which the layer rule allows by file name (`loaderFiles`) and Metro leaves out of client bundles (`server/ops/loader.ts` is a server-only module, `metro/resolverRules.js`). Put every in-process loader in such a file; never disable a layer rule.
- Route files hold no logic: a screen route re-exports its screen (or declares `loader` and `default`, as `app/(main)/(demos)/tasks.tsx` does), and an `app/api/**/+api.ts` file hands the request to a `server/` function (`app/api/ops/[...op]+api.ts` is `handleOpsRequest`).
- A new server function is an operation, not a new `+api.ts` route: `bun run generate operation <domain.verb>` writes its definition in `core/<domain>/operations.ts`, its handler in `server/<domain>/`, a database test, and its line in `server/ops/registry.ts`; the app calls it with `opsClient` (`client/lib/ops/client.ts`), a loader with `loadOperation`, an assistant through its `surfaces`. Released definitions change only by addition (`bun run ops:snapshot:check`, a verify gate; `bun run ops:snapshot` on release). The Tasks demo (`core/tasks/`, `server/tasks/`, `client/features/tasks/`) is the worked example; see [`docs/server-guide.md`](docs/server-guide.md#operations).
- Web is server-rendered per request: `web.output: "server"` plus `unstable_useServerRendering` runs routes, loaders, middleware, and API routes on the server, so the first response carries real route markup. The server has no DOM: anything the first render needs comes off the request (`shared/ssrViewport.ts`, `shared/ssrOnboarding.ts`), and styles must be registered at module scope for `client/features/app/SsrStyleFlush.tsx` to serialize them — see [`docs/server-guide.md`](docs/server-guide.md). Verify web changes in a browser against `bun run build && bun run start`, not only Jest or `tsc`.
- On web the browser scrolls the page (`<UIProvider webDocumentScroll>`), so mobile toolbars collapse: a screen root that scrolls is `Screen scroll`, not a raw `ScrollView`; chrome that must stay put is `position: sticky`; an overlay that covers the window uses `webFixedFill` and, if modal, `useWebDocumentScrollLock`. Virtualized-list screens keep their own scroller. See [`docs/server-guide.md`](docs/server-guide.md#web-document-scrolling).
- Eight gallery routes under `app/(main)/(demos)` — `media-lab.tsx`, `looks/index.tsx`, `looks/[id].tsx`, `looks/themed-showcase.tsx`, `looks/surface-lab.tsx`, `components/index.tsx`, `components/[id].tsx`, `blocks/index.tsx` — are one-line lazy shells; edit the bodies in `client/showcase/*Screen.tsx` (`looks/index.tsx` is `LooksScreen.tsx` and `looks/[id].tsx` is `LookDetailScreen.tsx`, the Looks library section next to Components, Blocks and Templates: style references for the base design system; reference values come from `client/showcase/lookReference.ts`, never typed by hand; `looks/themed-showcase.tsx` and `looks/surface-lab.tsx` are the two styling tools, linked from a Tools group on the Looks index and kept out of `looks/[id]` by Expo Router's static-segment precedence). Live previews stay out of the eager web bundle because they are reachable only through `client/showcase/gallery.tsx`, via the single `import()` in `client/showcase/lazyGallery.tsx`; `client/showcase/__tests__/gallerySplitPoint.test.ts` fails on a static import from outside `client/showcase/`.
- Generated artifacts, all gated by `bun run verify` and CI (`bun run gen --check`) — regenerate and commit, never hand-edit; `bun run gen` regenerates all of them: `packages/ui/src/components/iconBuiltins.generated.ts` and `packages/ui/src/icons/lucide.json` + `LICENSE.lucide` (`bun run ui:icons`, from the pinned `lucide-static` and `icon-names.json`); `client/icons.generated.ts` (`bun run icons`, from `client/icons.json`; add a name with `bun run icons add <name>`); `client/tabIcons.generated.ts`, `assets/icons/tabs/manifest.json`, and the tab PNGs (`bun run icons:tabs`; rasterizing needs `rsvg-convert`, the check does not); `client/templates/registry.generated.ts` and `client/blocks/registry.generated.ts` (`bun run gen:templates` / `gen:blocks`); the `@mrmeg/expo-ui` component docs (`bun run docs:ui`, built by `scripts/build-ui-docs.mjs` from the frontmatter of `packages/ui/docs/components/*.md`): the index table inside `packages/ui/LLM_USAGE.md`, `packages/ui/docs/components/index.md`, and `packages/ui/llms-full.md`; it also fails when a barrel export is in no doc's `components` list or a size limit is exceeded (`LLM_USAGE.md` 25 KB, each component doc 8 KB, `llms.txt` 3 KB), and it runs before `docs:llms` because the root bundle concatenates its output; `llms-full.txt` and `llms-examples.txt` (`bun run docs:llms`, built by `scripts/build-llms-full.mjs` from its source-doc list and directory walks — rerun after editing those docs or adding/removing demo routes, screens, components, or form wrappers). `bun run docs:versions:check` holds `README.md`'s version claims to `package.json`.
- Changing a package's `dependencies`, `peerDependencies`, `peerDependenciesMeta`, `exports`, or `files` needs a version bump: `packages:drift-check` fails once npm has that version.

## Agent Workflow

<!-- agent-framework:v11 -->

Use this workflow only for planned work; normal coding requests proceed directly. `grill` or `wayfinder` → `write-spec` → `shift` → `review-shift`, with `review-spec` optional; the skills carry the spec and PR lifecycle.

- Specs and decision maps live in the Obsidian vault (`mrmeg/obsidian-vault`), in `Notes/Specs/<Project>/`, and change only by `vault commit`; `~/Documents/obsidian_vault/vault specs` lists this repo's queue. Never add them to this repo.
- Specs, `agent/*` branches, and their worktrees hold only live work; nothing outlives its PR.
- Create no report, plan, summary, or handoff files; that content belongs in the reply or the PR description.
- Project memory is this repo's note in the vault (`Notes/Projects/`, matched by `repo`); follow its `Notes/System.md` → Agents rules.
- Local credentials and private test data live in the ignored `/.secrets/` folder, never in the vault.
- Keep target branches clean and synchronized. Verify with fresh command output.
