# Contributing

## Getting Started

```bash
bun install
npx expo start        # press i / a / w for iOS / Android / Web
```

Package manager is **bun** (`bun install`, `bun add <package>`) — never npm or
yarn. Lockfile: `bun.lock`.

## Code Style

Double quotes, always semicolons (ESLint-enforced), 2-space indentation.

## Git Workflow

- Branch from `dev`; open PRs against `dev`, not `main`.
- Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `test:`.
- Keep commits small and focused.

## PR Checklist

- [ ] `bun run verify` passes — the [verify gates](#verify-gates) below, which are exactly what CI's `validate` job runs
- [ ] Web tested (`bun run web`)
- [ ] iOS/Android tested if touching native code
- [ ] New components include showcase demos
- [ ] No secrets or credentials committed
- [ ] CI green — `.github/workflows/ci.yml` runs `bun run verify` plus the web build + bundle-size delta

## Verify gates

`bun run verify` runs these in order and prints a PASS/FAIL summary; CI's
`validate` job runs `bun run verify` and nothing else. This table is the one
list the other docs link to, and `scripts/__tests__/verify.test.ts` fails when it
stops matching `bun run verify --list`. Rerun any gate on its own as
`bun run <gate>`.

<!-- verify-gates:start -->
| # | Gate | Checks |
|---|------|--------|
| 1 | `packages:peer-check` | Every package import is a declared dependency or peer, and the peer ranges accept each compatibility profile's versions |
| 2 | `packages:drift-check` | A package version already on npm still has the dependencies, peers, peer meta, exports, and files npm shipped — contents never change without a bump. Also fails when npm has a package whose README `**Status:**` line, or row in `README.md`'s package table, still says it is not on npm. Warns instead of failing when the registry is unreachable, except in CI |
| 3 | `typecheck` | `tsc --noEmit` over the app |
| 4 | `pkg ui typecheck` | `@mrmeg/expo-ui` against its own tsconfig |
| 5 | `pkg media typecheck` | `@mrmeg/expo-media` against its own tsconfig |
| 6 | `pkg purchases typecheck` | `@mrmeg/expo-purchases` against its own tsconfig |
| 7 | `pkg lint typecheck` | `@mrmeg/eslint-plugin-expo-ui` against its own tsconfig |
| 8 | `pkg metro typecheck` | `@mrmeg/expo-metro` against its own tsconfig |
| 9 | `pkg analytics typecheck` | `@mrmeg/expo-analytics` against its own tsconfig |
| 10 | `pkg ops typecheck` | `@mrmeg/ops` against its own tsconfig, and its Hermes and browser entries again with no Node or Bun types |
| 11 | `pkg email typecheck` | `@mrmeg/email` against its own tsconfig, and its main entry again with no Node, Bun or DOM types |
| 12 | `pkg platform typecheck` | `@mrmeg/expo-platform` against its own tsconfig |
| 13 | `lint` | `expo lint` over `app/`, `core/`, `client/logic/` and `server/`, with the operations layer rules (`opsLint()`) on top of the app config (run `bun lint:ui` for the design-system rules in `client/` and `shared/`) |
| 14 | `lint:layers` | The operations layer rules alone (`eslint.layers.config.mjs`, `opsLint()`) over all of `app/`, `client/`, `core/` and `server/`, inline disables ignored: `core/` takes only zod and the `@mrmeg/ops` root, `client/logic/` no framework, `server/` nothing from `client/` or a non-API `app/` file, and `client/` and non-API `app/` files no value import from `server/` except a web loader module (`loader.ts`, `*.loader.ts`) |
| 15 | `check:features` | Feature-folder isolation |
| 16 | `gen --check` | Every generated artifact is fresh: icon builtins and Lucide snapshot, app and tab icon modules, template and block registries, `@mrmeg/expo-ui` component docs (`LLM_USAGE.md` index, `docs/components/index.md`, `llms-full.md`), `llms-full.txt` / `llms-examples.txt`. Fix with `bun run gen` |
| 17 | `ops:snapshot:check` | Released operation definitions (`core/index.ts`) changed only by addition against `core/operations.snapshot.json`; rewrite it with `bun run ops:snapshot` on release |
| 18 | `docs:versions:check` | In `README.md`, `AGENTS.md` and `llms.txt`: version claims match `package.json`, the counts of component families, screen templates and blocks match their folders, `README.md` and `llms.txt` name every workspace package, and `README.md` and `AGENTS.md` link every `docs/*.md` |
| 19 | `test:ci` | `jest --ci --forceExit`, no coverage (`bun run test:coverage` when you want the report). `--forceExit` because some suites leave timers that hold a single-worker run open for minutes. The app, analytics, ops and platform database suites (`*.db.test.ts`) skip unless `TEMPLATE_TEST_DATABASE_URL`, `ANALYTICS_TEST_DATABASE_URL`, `OPS_TEST_DATABASE_URL` and `PLATFORM_TEST_DATABASE_URL` are set; CI sets all four with `REQUIRE_TEST_DB=1`, so there they fail instead of skipping (`bun run db:local` starts a local scratch Postgres for the app's, `packages/ops/scripts/pg.sh up` one for the packages') |
<!-- verify-gates:end -->

`bun run verify --bail` stops at the first failure; `--max-workers <n>` caps
jest's workers on a shared machine.

## Packages

Package tasks run through one runner, for every package in
`scripts/lib/workspacePackages.mjs` (`ui`, `media`, `purchases`, `lint`, `metro`, `analytics`, `ops`, `email`, `platform`):

```bash
bun run pkg <package> typecheck|test|build|pack|consumer-smoke|release
bun run pkg ui release -- --patch            # bump + every gate, no publish
```

The older `<package>:<task>` root scripts remain as shims over the same runner
for automation outside this repo (packages added since, `metro`,
`analytics`, `ops`, `email` and `platform` have none); docs and scripts in the repo use `pkg`.

`release` bumps the version, runs the package's gates, packs one tarball, and
runs the consumer smoke against it; `--publish` then publishes that tarball.
CI does the same from `.github/workflows/publish-packages.yml` — see
[README.md#publishing-packages](README.md#publishing-packages). Changing a
package's dependencies, peers, exports, or files means bumping its version:
`packages:drift-check` fails otherwise once that version is on npm.

A change to a package's code or shipped docs runs that package's gates
(`bun run pkg <package> typecheck|test|build|pack|consumer-smoke`). A docs-only
change needs at least `pack`, which shows the new docs land in the npm tarball.

## Testing

```bash
bun jest --watchAll                      # interactive
bun jest --testPathPatterns=path/to/test # single file
bun run test:ci                          # the CI gate: jest --ci --forceExit
bun run test:coverage                    # the same run with a coverage report
```

- Tests live in `__tests__/` directories next to source, or as `*.test.ts(x)` siblings.
- `bun run verify` runs the suite as its last gate.
- Coverage (`bun run test:coverage`) spans `client/**`, `app/api/**`, `server/**`, `shared/**`, `packages/ui/src/**`, `packages/media/src/**`, `packages/purchases/src/**`, `packages/analytics/src/**`, `packages/ops/src/**`, `packages/email/src/**` and `packages/platform/src/**`, so route-level seams (CORS, rate limiting, auth bootstrap, media storage, billing) stay observable — not just UI code.
- Need a stable theme without mounting providers? `import "@/test/mockTheme";` at the top of the file mocks `useTheme` with a fixed light-scheme palette.
- Keep coverage on reusable surfaces: design-system primitives (Card, Badge, EmptyState, Skeleton, RadioGroup, …), the form primitive trio (`FormProvider` + `FormTextInput` + `FormCheckbox`), and screen templates (Welcome, Error, List, …). Avoid snapshot-only tests — assert visible behaviour or interaction outcomes.

## Project Structure

Docs index: `AGENTS.md`. Modernization reference:
`docs/template-modernization-guide.md`.

- `app/` — Expo Router file-based routing (UI routes + `app/api/*` server routes); route files hold no logic
- `core/` — Operation definitions and pure rules (`core/tasks/operations.ts`); imports only zod and the `@mrmeg/ops` root
- `client/logic/` — Framework-free client logic (draft validation, optimistic patches, view-state decisions)
- `client/features/` — Feature modules: auth, billing, media, i18n, keyboard, navigation, onboarding, server-alpha, tasks, app
- `client/templates/` — Screen templates, one folder each (`Screen.tsx` + `demo.tsx` + `meta.ts`)
- `client/blocks/` — Composed screen sections; see `client/blocks/README.md`
- `client/showcase/` — Gallery registry, filters, previews, details, gallery screen bodies
- `packages/ui/src/components/` — Design system primitives for `@mrmeg/expo-ui`
- `client/lib/api/` — `authenticatedFetch` (fetch helper; auth registers its token getter at startup, native requests resolve against `EXPO_PUBLIC_API_URL`)
- `client/lib/form/` — `FormProvider`, `FormTextInput`, `FormCheckbox`, … on react-hook-form + Zod
- `client/lib/storage/` — Cross-platform AsyncStorage wrapper
- `server.bun.ts` — Bun production server (static compression, CORS, rate limiting, security headers)
- `server/` — Server code: operation handlers (`server/<domain>/`), the operations runtime and its `/api/ops` handler (`server/ops/`), the database (`server/db/`), the email brand (`server/email/brand.ts`), rate limits, API helpers, media handlers
- `drizzle/` — SQL migrations written by `drizzle-kit generate` from `server/db/schema.ts`
- `shared/` — Code shared between client and server (e.g. `shared/media.ts` path constants)

## Design System

- Shadcn-inspired, Refined look by default: Allo, neutral greys + teal accent (`classicLook` is the old Inter/zinc look).
- Tokens (colors, fonts, spacing) in `packages/ui/src/constants/`; reference in `packages/ui/README.md`.
- Control heights: `TextInput` / `Select` sm=32, md=36, lg=40; `Button` sm=28, md=32, lg=40.
- Use `StyleSheet.flatten([...])` (not raw arrays) for `@rn-primitives` style props — nested style arrays crash React Native Web.

## Adding a New Component

1. Scaffold: `bun run generate component <Name>`.
2. Implement in `packages/ui/src/components/<Name>.tsx`.
3. Add a card preview to `client/showcase/previews.tsx` (the components gallery renders it).
4. Export from `packages/ui/src/components/index.ts` and add an entry to `COMPONENTS` in `client/showcase/registry.ts`; the Explore tab's count and filtering read from there. `client/showcase/__tests__/registry.test.ts` verifies the import path resolves on disk.
5. Write its doc in `packages/ui/docs/components/<Name>.md`. The `use-for` and `instead-of` lines in its frontmatter are the words on the gallery card and at the top of the component's page: `bun run gen:showcase` copies them into `client/showcase/docs.generated.ts` (`bun run gen` runs it with the rest), and the registry test fails for a component with no `use-for`.
6. Give its page a playground in `client/showcase/playgrounds/` (`actions.tsx` is the reference): the props worth changing as `controls`, the real component in `render`, and `code` printing what the stage shows through `jsx()`. `playgrounds.test.tsx` renders every value of every control. Optionally add fixed examples and a usage snippet in `client/showcase/details.tsx`. A component with neither shows its card preview and its import line.

## Adding a New Block

`client/blocks/README.md` has the steps. A block's page in the gallery (`/blocks/<id>`) takes its summary from the first paragraph of the block's `README.md` and its code from the `tsx` fence under "## Use it", both copied by `bun run gen:showcase`.

## Adding a New Screen Template Or Demo

1. Scaffold: `bun run generate screen <Name>` — writes `client/templates/<kebab>/Screen.tsx` (reusable, props-driven `<Name>Screen`), `demo.tsx` (what the route renders), `meta.ts` (registry metadata), and the route `app/(main)/(demos)/screen-<kebab>.tsx`. Standalone demos can be hand-written directly under `app/(main)/(demos)/`.
2. Fill in `meta.ts` (description, icon, order), then `bun run gen:templates` to regenerate `client/templates/registry.generated.ts` (codegen; `bun run gen` regenerates every artifact, and its `--check` gates CI and `bun run verify`). The template's page in the gallery (`/templates/<id>`) shows its folder and the `tsx` fence under "## Use it" in its `README.md`, copied by `bun run gen:showcase`.
3. Add a Stack entry in `app/(main)/_layout.tsx` if you need a deep link beyond the demo route.
4. A hand-written demo instead needs an entry in `DEMOS` in `client/showcase/registry.ts` to reach the Explore tab. The registry test enforces unique ids/routes and that every documented route maps to a real `.tsx` file.

## Scaffolding

```bash
bun run generate component <Name>   # packages/ui/src/components/<Name>.tsx
bun run generate screen <Name>      # client/templates/<kebab>/ + app/(main)/(demos)/screen-<kebab>.tsx
bun run generate hook <Name>        # client/hooks/use<Name>.ts (working scaffold, no TODO bodies)
bun run generate form <Name>        # client/components/forms/<Name>Form.tsx, on @/client/lib/form primitives
bun run generate operation <domain.verb> [--kind read|create|update|delete]
                                    # core/<domain>/operations.ts, server/<domain>/<verb>.ts, its .db.test.ts, the registry line
bun run generate screen <Name> --read <domain.verb>
                                    # client/features/<kebab>/<Name>Screen.tsx over that read + its route
```

The generator never overwrites existing files (`operation` appends to an
existing domain's definitions file and inserts lines at the markers in
`server/ops/registry.ts`); delete the stale file to
regenerate. PascalCase, kebab-case, and snake_case names are accepted and
normalized to PascalCase exports.
