# Expo Template

A starting point for an app that ships to iOS, Android and the web from one
Expo codebase. It is for a developer, or a coding agent working for one, who
wants the design system, the server and the release checks in place before the
first product screen. The design system is a quiet, high-contrast default that
looks finished on day one and takes an app's own palette, type and radii on day
two. Auth, billing, media uploads, error tracking and the database are in the
tree and stay off until their env is set, so a fresh clone runs with no `.env`.

## What you get

- **Design system.** `@mrmeg/expo-ui` has 53 component families, each with its
  own doc ([index](packages/ui/docs/components/index.md)), drawn from semantic
  color tokens: light and dark, a more-contrast level, and contrast floors a
  test holds. A look bundles colors, type, shape and control styling into one
  value, and `applyLook` switches between them. The kit ships three: Refined
  (the package default), Lumen (Refined with glass chrome, this app's default
  style) and Classic. [`docs/brand.md`](docs/brand.md) has the palette, the
  type roles and what a fork replaces.
- **A gallery in the app.** Components with live previews and a detail page
  each, 1 block (a composed section of a screen), 15 screen templates to copy,
  and five reference looks (Refined, Classic, Meridian, Glass, Editorial) that
  restyle the whole app while their page is open.
- **Server-rendered web.** Every web route renders per request on a Bun
  production server that also serves the API routes, with compression, CORS,
  rate limits and security headers. Server rendering and data loaders are Expo
  Router alpha features behind `unstable_` flags
  ([`docs/server-guide.md`](docs/server-guide.md)).
- **Server functions declared once.** An operation (`@mrmeg/ops`) is one
  definition (name, zod input and output, who may call it) and one handler.
  The app's screens reach it through a typed client, a web loader runs it
  in-process, and a definition that opts in becomes an assistant tool, all
  through the same checks. Writes are journaled, with idempotency keys and
  undo. The Tasks demo is the worked example.
- **Optional features that fail closed.** Auth (Cognito or Clerk), Stripe
  billing, R2/S3 media, Sentry and Postgres each turn on from env. Without it
  the feature is off: the billing, media and operations routes answer a typed
  503, and the screens that need them show a setup state or hide their
  controls.
- **Checks that match CI.** `bun run verify` runs exactly what CI's `validate`
  job runs. A second job fails a pull request that grows the client bundle by
  more than 10%, or what `/` downloads by more than 5%, against committed
  baselines ([`docs/bundle-analysis.md`](docs/bundle-analysis.md)).
- **Docs written for coding agents.** [`llms.txt`](llms.txt) indexes them,
  [`llms-full.txt`](llms-full.txt) is one fetch, and the design-system lint
  rules name the token, variant or component to use instead.

The reusable parts are eight workspace packages under `packages/`:

| Package | What it is for | On npm | Used by this app |
|---|---|---|---|
| [`@mrmeg/expo-ui`](packages/ui/README.md) | Components, tokens, theme state, looks | Yes | Yes |
| [`@mrmeg/expo-media`](packages/media/README.md) | Uploads to S3 or R2: contracts, client hooks, image and video processing, server handlers | Yes | Yes |
| [`@mrmeg/expo-metro`](packages/metro/README.md) | `withBundleOptimizations` for `metro.config.js`: tree shaking on every build, a zod locale stub; `expo-export-check` fails CI when an export lost code the app needs | Yes | Yes |
| [`@mrmeg/expo-analytics`](packages/analytics/README.md) | First-party analytics on your own Postgres: trackers, ingest, reports, a dashboard | Yes | Yes |
| [`@mrmeg/ops`](packages/ops/README.md) | Operation definitions and their transactional runtime | Not yet | Yes |
| [`@mrmeg/email`](packages/email/README.md) | Branded HTML and plain-text email as pure functions; it sends nothing | Yes | Yes |
| [`@mrmeg/expo-purchases`](packages/purchases/README.md) | RevenueCat client, entitlement state, paywall gating, webhook helpers | Not yet | No |
| [`@mrmeg/eslint-plugin-expo-ui`](packages/lint/README.md) | The design-system rules as ESLint diagnostics | Not yet | Yes |

A package that is not on npm yet is used here through the workspace; its first
release goes through the same workflow as the others
([Publishing packages](#publishing-packages)). `bun run packages:drift-check`
prints which versions npm has.

### Taking the packages from npm

A copy of the template edits the packages in `packages/`. To install some from npm instead:

1. Delete their folders in `packages/`, give each its npm range in `package.json`, and run
   `bun install`. One that npm does not have yet stays.
2. Turn off the `@mrmeg/source` condition, which points at a `src` that npm does not have:
   delete the block in `metro.config.js`, the entry under `customConditions` in
   `tsconfig.json`, and `SOURCE_CONDITION` in the list in `test/resolver.js`.
3. Build each package that stays, such as `bun run pkg ops build`: after a change to it,
   and after every fresh install, in CI and on the host too, since `dist` is not in git.
4. Point what names a deleted folder at `node_modules/@mrmeg/`: the `icons`, `export-check`
   and `lint:ui` scripts in `package.json`, and for `media` `FFMPEG_WORKER_RELATIVE_PATH`
   in `server/ffmpegWorker.js` (`dist` in place of `src`), or web video conversion stops
   without an error.

Checks and generators of the packages themselves (`scripts/`, `bun run gen`, parts of
`bun run verify`) expect the folders, so drop the ones of a package you deleted.

## Try it

Package manager: **bun** (lockfile `bun.lock`, version pinned in `.bun-version`).

```bash
git clone https://github.com/mrmeg/expo-template.git my-app
cd my-app
bun install
bun run init    # Optional: the app's name, tabs, main color and auth provider
bun run web     # Expo dev server for web, on http://localhost:8081
```

The app opens on Explore, the home screen that links every gallery. There is no
first run until you add pages that show your product
(`client/features/app/firstRun.tsx`). No `.env` is needed:
auth, billing, media, Sentry and the database are off until configured.

- **iOS and Android:** `bun run ios` or `bun run android` compiles a
  development build and runs it on a simulator or emulator (Xcode or Android
  Studio required).
- **The production server:** `bun run build`, then `bun run start`, serves the
  server-rendered web build and the API routes on port 3000 (`PORT`).

## Where to go next

| To | Go to |
|---|---|
| Browse the components, blocks, screen templates and looks | The running app: `/components`, `/blocks`, `/templates`, `/looks` |
| See a domain built on operations | `/tasks` in the app, then [`docs/server-guide.md`](docs/server-guide.md#operations) |
| See server rendering, loaders, API routes and middleware | `/server-alpha` in the app, then [`docs/server-guide.md`](docs/server-guide.md) |
| Use the design system in another app | [`packages/ui/README.md`](packages/ui/README.md) |
| Use another package | Its README, linked in the table above |
| Rebrand a fork | [`docs/brand.md`](docs/brand.md#what-a-fork-replaces) |
| Move an existing Expo app onto this baseline | [`docs/migration-guide.md`](docs/migration-guide.md) |
| Upgrade the packages in an app that has them | [`docs/upgrading.md`](docs/upgrading.md) |
| Point a coding agent at the template | [`llms.txt`](llms.txt), or [Template docs](#template-docs) for the prompt |
| Contribute, or read what each check does | [`CONTRIBUTING.md`](CONTRIBUTING.md) |

The other demos are `/media-lab`, `/form-demo`, `/auth-demo`, `/developer` and
`/onboarding`, and `/templates` links each screen template's live route, such
as `/screen-pricing`. Every doc is listed under [Template docs](#template-docs).

## Set up a project

`bun run init` writes `.env` from `.env.example` with the five
`EXPO_PUBLIC_APP_*` identity vars filled in (validated before it writes), sets
`EXPO_PUBLIC_AUTH_PROVIDER` for the provider you pick, gives the app its own tabs
and main color, optionally deletes the screen templates you don't want, and offers
to re-run `bunx expo prebuild --clean`. Non-interactive form:

```bash
bun run init --name "Acme" --tabs "Orders,Stock:package" --primary "#8A3B12" \
  --auth clerk --templates list,pricing --yes
```

- **`--tabs`** takes two to four labels, each with a [Lucide](https://lucide.dev/icons)
  icon after a colon if one fits. It writes a bare screen and a route per tab
  (`client/features/<tab>/`), makes the first one `/`, and moves the template's
  Profile, Settings and Media out of the tab bar, at the same addresses. The
  component gallery moves to `/library`, linked in development only. Name a tab
  Settings, Profile or Media to keep that screen as one. How to choose them:
  [`docs/brand.md`](docs/brand.md#tabs).
- **`--primary`** is the main button's color. The dark theme's, the button's label
  and the link color are worked out from it so text stays readable, and written to
  `shared/config/brandTheme.ts`.

Without `--tabs` the app stays the component gallery, and `init` says so.

It refuses to overwrite an existing `.env` without `--force`, and keeps (with a
warning) any template that app code still imports, so pruning can't leave the
project failing `tsc`. Init is optional: a fresh clone with no `.env` boots with
auth, billing, and media disabled. `.env.example` enumerates every optional
feature flag.

The template ships both auth SDK clusters (Clerk and Amplify/Cognito), which is
most of a fresh install. `init` removes the one you did not pick: `--auth
cognito` drops Clerk, `--auth clerk` drops Cognito, and `--auth none` (the
default) drops both. For each removed provider it deletes its packages from
`package.json` (the client SDK, the server token-verifier library, and their
native peers), replaces its implementation modules (`clerkClient.ts`,
`ClerkProviderBoundary.tsx`, `clerkLoadSignal.ts`, `cognitoClient.ts`,
`cognitoSdk.ts`, and the server `clerkTokenVerifier.ts` / `cognitoTokenVerifier.ts`)
with typed stubs that throw a "not installed" error if env ever selects the
provider, and deletes that provider's tests. Run `bun install` afterwards to
update `node_modules` and `bun.lock`. Pass `--keep-auth-sdks` to keep both
clusters. Pruning is idempotent, and the stubs are not a way back: to switch
providers later, restore the modules from the template (or start from a fresh
clone) and add the packages again.

### App identity

App identity (name, slug, native scheme, iOS bundle id, Android package) lives
in `app.identity.js` (typed by `app.identity.d.ts`), read by `app.config.ts`
(native build config) and `client/lib/identity.ts` (the runtime accessor the
billing return URL uses).

Override any subset in `.env`; the rest fall back to template defaults:

```bash
EXPO_PUBLIC_APP_NAME="Acme"
EXPO_PUBLIC_APP_SLUG="acme-app"
EXPO_PUBLIC_APP_SCHEME="acme"
EXPO_PUBLIC_APP_IOS_BUNDLE_ID="com.acme.app"
EXPO_PUBLIC_APP_ANDROID_PACKAGE="com.acme.app"
```

`getAppIdentity()` validates each override at config-load time: a malformed
scheme or non-reverse-DNS package throws before native build runs. Re-run
`expo prebuild` after changing native identity.

## Optional features

All off by default and turned on by env. `.env.example` documents each feature's
variables.

### Auth

AWS Amplify / Cognito or Clerk behind one shared `AuthClient`, selected by env:

| Env | Provider |
|-----|----------|
| `EXPO_PUBLIC_USER_POOL_ID` + `EXPO_PUBLIC_USER_POOL_CLIENT_ID` | Cognito |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk |
| both of the above | Cognito |
| `EXPO_PUBLIC_AUTH_PROVIDER` = `"cognito"` \| `"clerk"` | forces that one |
| neither | auth shell disabled; template stays explorable |

- **Sign-in (Cognito)** — email one-time code (default; `USER_AUTH` + `EMAIL_OTP`, no Lambdas). "Email me a code" is one step: it tries a passwordless sign-up first and requests a sign-in code on `userExists`, because the pool's user-existence hiding stays on and fakes a code challenge for unknown addresses. Password sits behind a toggle; Google/Apple go through Managed Login. Email codes require `EMAIL_OTP` as a pool first auth factor and `ALLOW_USER_AUTH` on the client. Social also requires `EXPO_PUBLIC_COGNITO_DOMAIN`, `EXPO_PUBLIC_AUTH_SOCIAL_PROVIDERS="google,apple"`, registered identity providers, and a dev build on native (Expo Go can't autolink `@aws-amplify/rtn-web-browser`). `bash scripts/create-cognito-pool.sh` provisions all of it; without it the extra buttons stay hidden and password sign-in still works. Clerk: the forms ask for a password only (its client reports `unsupported` for codes).
- **Sign-up (Cognito)** — email-first and password-optional: the default action creates the account with no password (confirmed by the emailed code, then signed in with email codes); "Add a password" reveals the password + confirm fields. Needs the same `EMAIL_OTP`-as-first-factor pool setting; a pool without it rejects the request with a surfaced error naming the requirement, leaving the password path usable. Clerk: `unsupported`.
- **API tokens (Clerk)** — the server accepts session tokens only (`getToken()`), not tokens from a named JWT template, which any signed-in user can mint. Put extra claims (`email`, `email_verified`, `roles`) on the customized session token in the Clerk dashboard, and never map `roles` from `user.unsafe_metadata`, which users edit. `CLERK_AUTHORIZED_PARTIES` (optional, comma-separated) limits the web origins.
- **Startup** — the provider's context mounts under the native splash (`client/features/app/StartupGate.tsx`); the splash hides once the provider has loaded and the session has been read, so a signed-in user never sees the signed-out shell. Clerk reports its load to the auth client instead of being polled; a load that fails or never finishes continues signed out after 10 s, and a session restored later still signs the user in.
- **Auth emails (Cognito)** — sign-up confirmation, sign-in code, password reset, and admin invite are `@mrmeg/email`'s Cognito templates, rendered with the starter's email brand (`server/email/brand.ts`: the app's name, `EXPO_PUBLIC_APP_URL` and its logo, the footer from `.env`). `bun run auth:emails` (`--dry-run` renders and checks without touching AWS; `--app-name` overrides the name in the emails, not the sender's name, which is the pool's `EmailConfiguration.From`; `--app-url` the public origin, over `EXPO_PUBLIC_APP_URL`; `--templates-dir` stores hand-written files instead; it refuses an AWS CLI too old to see every pool setting, which would reset the ones it cannot see, unless given `--allow-old-cli`) stores them on the pool, and refuses without a public origin (unset, `https://example.com` or localhost); `scripts/create-cognito-pool.sh` applies them at pool creation, or leaves Cognito's default emails and prints the command to run later. The sign-in code email needs the Essentials or Plus tier and the pool's own SES sender, and turns MFA from off to optional with a second recovery route; without them it is skipped with a note. If a step fails, the command says what the pool holds now, how to finish, and the `aws` commands that put it back. [`packages/email/README.md#cognito`](packages/email/README.md#cognito) lists the placeholders, Cognito's limits and the code-detection rules, enforced by `scripts/__tests__/cognitoEmailTemplates.test.ts`.

### Billing

Stripe Checkout + Billing Portal (`hosted-external`). Without `STRIPE_*` env vars every `/api/billing/*` route returns a typed `503 billing-disabled` and the UI hides purchase CTAs.

To turn it on:

```bash
# .env
EXPO_PUBLIC_BILLING_ENABLED=true
EXPO_PUBLIC_APP_URL=http://localhost:8081
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...             # from `stripe listen`
STRIPE_PRICE_ID_PRO_MONTH=price_...
STRIPE_PRICE_ID_PRO_YEAR=price_...
```

```bash
stripe listen --forward-to localhost:3000/api/billing/webhook
```

Billing contracts and disabling behavior: `docs/template-modernization-guide.md`.

### Media

R2/S3 uploads, signed URLs, browse, delete, client-side compression, video thumbnails. Without the four `R2_*` env vars every `/api/media/*` route returns a typed `503 media-disabled` and the Media tab renders a setup state. With storage configured, media routes require auth; `EXPO_TEMPLATE_ALLOW_PUBLIC_MEDIA=true` is a local/demo-only bypass ignored in production.

### Sentry

`@sentry/react-native` on native, `@sentry/react` on web; no-op without `EXPO_PUBLIC_SENTRY_DSN`. See `docs/error-tracking.md`.

### Database

Postgres through Drizzle. Without `DATABASE_URL` nothing connects, `/api/ops/*`
answers 503 `not_configured`, and the Tasks demo shows its not-configured
state.

```bash
bun run db:local      # A scratch Postgres (pg_ctl, no Docker); prints DATABASE_URL
bun run db:migrate    # Apply the migrations under drizzle/
bun run db:install    # Create or upgrade the operations and analytics tables
```

One schema and one login role per app, and nothing migrates on boot:
[`docs/server-guide.md`](docs/server-guide.md#database).

### Analytics

`EXPO_PUBLIC_ANALYTICS_ENABLED=true` starts the web and native trackers, which
send screen views and interactions to `/api/analytics/e`, stored in the app's
own database. With a database, operations count domain events (`task_completed`)
on the server whether or not the flag is set:
[`docs/server-guide.md`](docs/server-guide.md#analytics).

### Dictation

The Tasks demo's title field has a microphone (`TextInput`'s `dictation`).
What leaves the device depends on where it runs:

| Where | Who hears it |
|---|---|
| A phone or browser that recognises the language itself | Nobody: it stays on the device |
| iOS, for a language the phone cannot do | Apple, after iOS asks |
| Android and web without on-device recognition | The system's or browser's service, such as Google, after the app asks |
| No recogniser at all | No microphone button, unless `OPENAI_API_KEY` is set: then OpenAI, through this app's server, after the app asks |

No recording is kept. The text OpenAI returns stays in the operations journal for
30 days. An app that wants none of this removes the `expo-speech-recognition`
plugin and package and the two props. Details:
[`TextInput`](packages/ui/docs/components/TextInput.md#dictation) and
[the server side](docs/server-guide.md#speech-to-text).

### Email

`@mrmeg/email` renders branded HTML and plain-text email from one brand object
(`server/email/brand.ts`): blocks, thirteen default templates (codes, links,
invites, receipts, subscription and deletion notices, contact forms, alerts,
letters), the Cognito templates, and SES v2 input. It sends nothing;
`bun run email:preview` writes every template to `.email-preview/`.

`EXPO_PUBLIC_APP_URL`, the origin Stripe returns to, is also the origin of every
email link and the email logo, and no reader can open localhost. While `.env`
holds `http://localhost:8081`, `bun run email:preview` links to
`https://example.com` instead, rendering an email in the app throws, and
`bun run auth:emails` (dry run included) refuses to store the Cognito emails.
Give it the public origin instead, leaving `.env` as it is:

```bash
bun run auth:emails --app-url https://app.example.com
```

## Production server

```bash
bun run build    # Web export to dist/: client bundle and server output, tree-shaken and precompressed
bun run start    # server.bun.ts on port 3000 (PORT); Bun loads .env itself
```

`server.bun.ts` serves Expo Router's server output through
`expo-server/adapter/bun`: server-rendered pages, API routes, middleware and
data loaders. `server/http/createHandler.ts` adds the rest: precompressed
Brotli and gzip static files, streamed compression of rendered responses, the
CORS policy on `/api`, security headers, a request id and one access-log line
per request, and rate limits by client address (500 requests per 15 minutes
across `/api`, 1000 on `/api/analytics`, which counts apart, 60 per minute on `/api/media/getUploadUrl`, 10 per minute on the
billing checkout and portal session routes).

Jest and `tsc` do not exercise the server render, so check a web change in a
browser against this build. [`docs/server-guide.md`](docs/server-guide.md)
covers each part.

## Operations

Every server function the app adds is an operation: a definition in `core/`
(name, kind, zod input and output, who may call it) and one handler in
`server/`. Each caller reaches it through the same checks:

- **The app** calls it with the typed client over `/api/ops` (`client/lib/ops/`).
- **A web loader** runs it in-process during the server render.
- **An assistant** gets every definition that lists the `assistant` surface as a
  tool (`@mrmeg/ops/mcp`). The template mounts no MCP server;
  `server/tasks/__tests__/assistant.db.test.ts` exercises the tool list.

The runtime opens one transaction per call, parses the input and the output,
refuses with codes a caller can branch on, journals every write (idempotency
keys, undo, confirmation outside the app) and delivers side effects through an
outbox after commit.

```bash
bun run generate operation notes.list              # Definition, handler, database test, registry line
bun run generate screen Notes --read notes.list    # A screen over that read, and its route
bun run ops:snapshot:check                         # Released definitions changed only by addition
```

The Tasks demo (`core/tasks/`, `server/tasks/`, `client/features/tasks/`,
`/tasks`) is the worked example. It needs the [database](#database) and a
signed-in user, so it shows a not-configured state on a blank `.env`. The layer
rules (`bun run lint:layers`) and the request path are in
[`docs/server-guide.md`](docs/server-guide.md#operations); the package is
[`packages/ops/README.md`](packages/ops/README.md).

## Scripts

| Script | Description |
|--------|-------------|
| `bun run init` | Name the project, set its tabs and main color, pick an auth provider (removes the other provider's SDKs), prune screen templates |
| `npx expo start` | Expo dev server (interactive) |
| `bun run web` | Expo web dev server |
| `bun run ios` / `bun run android` | Build + run on simulator / emulator |
| `bun run scan:showcase` | Open React Scan against the local components gallery on port 8081 |
| `bun run build` | Production web export → `dist/` (client bundle + server output), tree-shaken |
| `bun run start` | Run the Bun production server (`server.bun.ts`); Bun loads `.env` itself |
| `bun run db:local` | Start a scratch Postgres (`pg_ctl`, no Docker) under the ignored `.pg/` and print its `DATABASE_URL` and `TEMPLATE_TEST_DATABASE_URL`; `down`, `status`, `destroy` |
| `bun run db:migrate` / `bun run db:install` | Apply `drizzle/` migrations / create the `@mrmeg/ops` and `@mrmeg/expo-analytics` tables, against `DATABASE_URL` — see [`docs/server-guide.md`](docs/server-guide.md#database) |
| `bun run ops:snapshot` / `ops:snapshot:check` | Write / check `core/operations.snapshot.json`: released operation definitions change only by addition |
| `bun run email:preview` | Render every `@mrmeg/email` template with the starter's brand into `.email-preview/` (open `index.html`) |
| `bun run auth:emails` | Render the Cognito emails with the starter's brand and store them on the user pool; `--dry-run` makes no AWS call; `--app-url https://…` sets the public origin when `.env` holds localhost |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run lint` | `expo lint` over `app/`, `core/`, `client/logic/` and `server/` (ESLint flat config with the `@mrmeg/ops` layer rules; pass more paths to widen) |
| `bun run lint:layers` | The operations layer rules alone (`opsLint()`) over all of `app`, `client`, `core`, `server` — a verify gate |
| `bun lint:ui` | Design-system rules only, over `app`, `client`, `shared`; `--changed` for touched files, `--doctor` to check wiring — see [`packages/lint/README.md`](packages/lint/README.md) |
| `bun run verify` | Every quality gate, in order — exactly what CI's `validate` job runs; the list is in [`CONTRIBUTING.md#verify-gates`](CONTRIBUTING.md#verify-gates) |
| `bun run gen` | Regenerate every generated artifact (icon, template, and block registries, LLM docs); `--check` fails on a stale one |
| `bun run docs:versions:check` | Hold the versions, counts, package list and docs index in `README.md`, `AGENTS.md` and `llms.txt` to the code |
| `bun run pkg <package> <task>` | A workspace package task: `typecheck`, `test`, `build`, `pack`, `consumer-smoke`, `release` for `ui`, `media`, `purchases`, `lint`, `metro`, `analytics`, `ops`, `email` — see [Publishing packages](#publishing-packages) |
| `bun run test:ci` | `jest --ci --forceExit` (`bun run test:coverage` adds the coverage report) |
| `bun run e2e` | Maestro native smoke suite — see `docs/e2e.md` |
| `bun run export-check` | Fail when tree shaking dropped code named in `export-checks.json` from the web export |
| `bun run bundle-size` | Compare client JS against `scripts/bundle-baseline.json` |
| `bun run first-load` | Compare the JS `/` downloads against `scripts/first-load-baseline.json` |
| `bun run wire-budget` | Compare what a first visit to each route really transfers, measured in headless Chrome, against `scripts/wire-baseline.json` |
| `bun run fonts:web` | Pack your own typeface into small WOFF2 files for the web ([docs/brand.md](docs/brand.md#your-own-typeface)) |
| `bun run server-html` | Read every page of the web build as a crawler does; fail without its own title and description, or when a first page sends a phone no words |
| `bun run analyze` | `source-map-explorer` treemap of the client bundle |
| `bun run generate component\|screen\|hook\|form\|operation <name>` | Scaffold a module — see [Generator CLI](#generator-cli) |

## Architecture

```
/app                          # Expo Router routes (file-based)
  ├── _layout.tsx             # Root layout: providers, splash, error boundary
  ├── (main)/(tabs)/          # Tabs: Explore, Media, Profile, Settings until `init --tabs`
  ├── (main)/(demos)/         # Component / block / template galleries + demo routes
  └── api/                    # API routes: ops, media, billing, template demos

/client
  ├── blocks/                 # Scale 02: composed screen sections (generated registry)
  ├── components/             # App-local shared components
  ├── config/                 # Base / dev / prod app config (merged at runtime)
  ├── features/               # Self-contained feature folders
  │   ├── auth/               #   Cognito or Clerk, env-selected (optional)
  │   ├── billing/            #   Stripe hosted-external (optional)
  │   ├── media/              #   R2/S3 uploads (optional)
  │   ├── i18n/               #   i18next + translations
  │   ├── onboarding/         #   First-run flow
  │   ├── keyboard/           #   Cross-platform keyboard handling
  │   ├── navigation/         #   Web back-button + back behavior
  │   ├── server-alpha/       #   Server rendering / loader demos
  │   ├── tasks/              #   Tasks demo: a domain built on operations
  │   └── app/                #   Startup sequencing + auth gates
  ├── hooks/                  # App-local hooks
  ├── logic/                  # Framework-free client logic (draft validation, optimistic patches)
  ├── lib/                    # Shared utilities
  │   ├── api/                #   authenticatedFetch
  │   ├── ops/                #   The operations client (/api/ops), update-required notice
  │   ├── form/               #   FormProvider, FormTextInput, FormCheckbox, …
  │   ├── storage/            #   Cross-platform AsyncStorage wrapper
  │   └── devtools/           #   Reactotron config
  ├── showcase/               # Gallery registry, filters, previews, details, and screen bodies
  └── templates/              # Scale 03: pre-built screens (generated registry)

/packages/ui                  # @mrmeg/expo-ui: components, tokens, theme state, looks
/packages/media               # @mrmeg/expo-media: media contracts, processing, S3/R2 handlers
/packages/metro               # @mrmeg/expo-metro: Metro config wrapper, export check
/packages/analytics           # @mrmeg/expo-analytics: self-hosted analytics
/packages/ops                 # @mrmeg/ops: operation definitions and their runtime
/packages/email               # @mrmeg/email: branded email (blocks, templates, Cognito, SES input)
/packages/purchases           # @mrmeg/expo-purchases: RevenueCat purchases (not used by the app)
/packages/lint                # @mrmeg/eslint-plugin-expo-ui: design-system ESLint rules

/core                         # Operation definitions and pure rules (zod and @mrmeg/ops only)
/server.bun.ts                # Bun production server (compression, CORS, rate limits)
/server                       # Server code: handlers (server/<domain>/), the ops runtime (server/ops/),
                              #   the database (server/db/), the email brand (server/email/), rate limits,
                              #   API helpers, media handlers
/drizzle                      # SQL migrations from drizzle-kit (bun run db:migrate applies them)
/shared                       # Code shared between client & server (e.g. media path constants)
/scripts                      # Generator CLI, registry codegen, docs and bundle checks
/test                         # Jest setup
```

The gallery routes under `app/(main)/(demos)` (`components/`, `blocks/`,
`looks/` and `media-lab.tsx`) are one-line lazy shells. Their bodies live in
`client/showcase/*Screen.tsx` behind the single split point
`client/showcase/gallery.tsx` / `lazyGallery.tsx`, so only a visitor who opens
a preview downloads the showcase.

## API layer

`authenticatedFetch` (`client/lib/api/`) attaches the bearer token from a
getter the auth feature registers at startup — `registerApiTokenGetter()`,
called at module scope in the root layout, mirroring the server's
`setTokenVerifier()`. The API client imports no feature code; with auth
disabled no getter is registered and requests carry no token.

```tsx
import { api as authedApi } from "@/client/lib/api/authenticatedFetch";

await authedApi.post("/api/media/getUploadUrl", { extension: "jpg", mediaType: "uploads" });
```

Paths resolve per platform (`client/lib/api/apiOrigin.ts`). Web keeps
same-origin relative requests. Native has no page origin, so `/api/*` goes to
`EXPO_PUBLIC_API_URL` (the server hosting `app/api/*`; a trailing `/api` is
fine). A native development build without it uses the dev server; a native
release build without it rejects with `ApiOriginError` before any request.
expo-router's `origin` stays blank. Call the app's routes through `api.*` or
`authenticatedFetch`: a raw `fetch("/api/…")` has no origin in a native release
build.

## Configuration

```tsx
import Config from "@/client/config";

Config.apiUrl;          // Display form of the API base: "/api" on web, "<EXPO_PUBLIC_API_URL>/api" on native, "" when a native release build has none
Config.catchErrors;     // ErrorBoundary policy
Config.billingEnabled;  // Stripe billing UI flag (mirrors EXPO_PUBLIC_BILLING_ENABLED)
```

Runtime merges `client/config/config.base.ts` with `config.dev.ts` or
`config.prod.ts` based on `__DEV__`.

## Theming

```tsx
import { StyleSheet, View } from "react-native";
import { StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";

function SectionIntro({ title, children }) {
  // useTheme also returns getShadowStyle, withAlpha, and getContrastingColor(bg, a?, b?)
  const { theme } = useTheme();
  return (
    <View style={{ paddingHorizontal: spacing.screenPadding, gap: spacing.xs }}>
      <StyledText semantic="heading">{title}</StyledText>
      <StyledText style={{ color: theme.colors.mutedForeground }}>{children}</StyledText>
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border }} />
    </View>
  );
}
```

Screens are flat: one 16 pt horizontal inset, sections split by a header,
spacing, or a hairline rather than boxed in bordered or shadowed panels, and
lists and settings built from `ItemGroup` + `Item` rows. `Card` is for one item
in a collection or one tappable object. The rules are in
[`packages/ui/LLM_USAGE.md`](packages/ui/LLM_USAGE.md#screen-layout), and a full
screen is in [`packages/ui/docs/components/Item.md`](packages/ui/docs/components/Item.md#minimal-examples).

Color tokens live in `packages/ui/src/constants/colors.ts`, imported through
`@mrmeg/expo-ui/constants`. The primitives, theme hooks, resource-loading hook,
toast store, and UI helpers ship from the workspace package `@mrmeg/expo-ui`.

Looks: a `Look` bundles colors, fonts, shape and treatments, and
`applyLook(look)` applies one. `@mrmeg/expo-ui/state` exports `refinedLook` (the
package default), `lumenLook` (Refined with glass chrome) and `classicLook` (the
default before 0.35: Inter, zinc neutrals). This app's style is set under
Settings → Style and starts on Lumen (`client/features/app/appStyleStore.ts`);
`/looks` previews five reference looks. See [`docs/brand.md`](docs/brand.md#looks).

Fonts: the sans is Allo Sharp, the sharp cut of the Allo variable font that
`@mrmeg/expo-ui` bundles; native loads its four weights through
`useResources()`. Web self-hosts it: `app/+html.tsx` preloads
`public/fonts/allo/allo-sharp-latin.woff2` (the two files there are copied from
`packages/ui/src/fonts/allo/web/`; a guardrail test fails if they drift) and
inlines `getAlloFontFaceCss("allo")` in `<style id={sansStylesheetIds.allo}>`
(`mrmeg-expo-ui-allo`), the id that makes `useResources()` skip injecting the
package's CDN stylesheet.
Inter is the opt-in `classicLook` face; its rules sit inline under
`mrmeg-expo-ui-inter` without a preload.

Consumer Expo apps install `@mrmeg/expo-ui` plus the native and Expo peer
dependencies listed in `packages/ui/package.json` (including `react-native-svg`
for `Icon`, which draws the Lucide glyphs an app lists in `client/icons.json`);
implementation details such as
`@rn-primitives/*` are managed by the package. Full design system:
`packages/ui/README.md`.

## Internationalization

```tsx
import { useTranslation } from "react-i18next";

function Greeting() {
  const { t } = useTranslation();
  return <Text>{t("common.save")}</Text>;
}

// Or use the tx prop on the styled text components:
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
<SansSerifText tx="common.save" />;
```

`i18next` with `expo-localization`. Bundles live in
`client/features/i18n/translations/` (`en`, `es`). Add a language by dropping a
new bundle there and wiring it into `client/features/i18n/index.ts`; the layout
direction follows the matched locale, so a right-to-left language flips it
without more wiring. Keys are plain strings: nothing type-checks them.

## Generator CLI

```bash
bun run generate component MyButton    # packages/ui/src/components/MyButton.tsx
bun run generate screen Settings       # client/templates/settings/ (Screen.tsx + demo.tsx + meta.ts) + app/(main)/(demos)/screen-settings.tsx
bun run generate hook Debounce         # client/hooks/useDebounce.ts
bun run generate form ContactInfo      # client/components/forms/ContactInfoForm.tsx
bun run generate operation notes.list  # core/notes/operations.ts + server/notes/list.ts + its .db.test.ts + the registry line (--kind read|create|update|delete)
bun run generate screen Notes --read notes.list   # client/features/notes/NotesScreen.tsx over that read + app/(main)/(demos)/notes.tsx
```

The generator never overwrites existing files; `operation` appends to an
existing domain's `core/<domain>/operations.ts` and inserts its lines at the
markers in `server/ops/registry.ts` (and `core/index.ts` for a new domain). PascalCase, kebab-case, and
snake_case names are accepted and normalized to PascalCase exports.

## Testing

```bash
bun jest --watchAll                    # interactive
bun jest --testPathPatterns=<path>     # single suite
bun run test:ci                        # the CI gate: jest --ci --forceExit
bun run test:coverage                  # the same run with a coverage report
```

Coverage (`bun run test:coverage`) spans `client/**`, `app/api/**`,
`server/**`, `shared/**`, `packages/ui/src/**`, `packages/media/src/**`,
`packages/purchases/src/**`, `packages/analytics/src/**`, `packages/ops/src/**`, and `packages/email/src/**`, so a coverage run shows the route-level seams (CORS,
rate limiting, auth bootstrap, media storage, billing) and the packaged UI. CI
does not collect it. The lint plugin's own suites live in
`packages/lint/__tests__` and run with the rest of jest.

## Render performance checks

The dev server's web document injects React Scan only when a local URL includes `?scan`:

```bash
bun run web
# open http://localhost:8081/components?scan
bun run scan:showcase   # same, against an already-running dev server
```

If another Expo app holds `8081`, pass a port to both sides:

```bash
EXPO_DEV_SERVER_PORT=8087 bunx expo start --web --port 8087
EXPO_DEV_SERVER_PORT=8087 bun run scan:showcase
```

Use it when editing `client/showcase` or `packages/ui`. Keep frequently updated
demos in small local-state components so typing, sliders, OTP input, and
toggles do not re-render the entire showcase route.

On native, Reactotron connects automatically in development
(`client/lib/devtools/`).

## Design-system lint

`@mrmeg/eslint-plugin-expo-ui` (`packages/lint`) turns the design system's
theme and text rules into ESLint diagnostics over `app/`, `client/`, and
`shared/`: raw colors in style properties and color props, off-scale spacing
and radius literals, appearance overrides pushed through `style` onto
`@mrmeg/expo-ui` components, and raw primitives the design system already
wraps. Each message names the replacement — the token, the variant or preset
prop, or the component to import.

`bun run lint` is `expo lint` over `app/`, `core/`, `client/logic/` and
`server/`, so it does not see the rest of `client/` or `shared/`. Run
`bun lint:ui` for the design-system rules across `app`, `client` and `shared`: `--changed` lints touched files, `--doctor` checks the wiring, and
`--rules` lists what each rule catches.

Where a rule is genuinely wrong for one line, disable it with a reason —
`// eslint-disable-next-line expo-ui/no-restyle -- reason` — never bare.

Another project adopts the plugin with
`bun add -d @mrmeg/eslint-plugin-expo-ui` alongside `@mrmeg/expo-ui`: with no
design-system sources on disk, the rules read the `design-system.json` manifest
the UI package's build ships, so the messages quote the presets and tokens of the
installed release. Config block, settings, and the resolution order are in
[`packages/lint/README.md`](packages/lint/README.md). Here the rules read
`packages/ui/src` directly.

## Publishing packages

Every workspace package (`ui`, `media`, `purchases`, `lint`, `metro`, `analytics`, `ops`, `email`) has the same tasks:

```bash
bun run pkg ui typecheck
bun run pkg ui test
bun run pkg ui build
bun run pkg ui pack             # dry pack: the file list and size
bun run pkg ui consumer-smoke   # build, pack, install into clean fixtures, type-check, export
```

To release from your machine, authenticate through your developer npm config:

```sh
bun run pkg ui release -- --patch --publish
```

Use `--patch`, `--minor`, `--major`, or an exact version such as `0.28.0`; the
committed version itself releases without a bump. The command sets the version,
runs the peer check and the package's typecheck, test, and build, packs **one**
tarball, runs the consumer smoke against that tarball, and with `--publish`
publishes that same file. Without `--publish` it is a dry run. Do not commit
`.npmrc` tokens or registry secrets.

CI publishes through `.github/workflows/publish-packages.yml`, one workflow for
every package in `scripts/lib/workspacePackages.mjs` (adding a package there is
the only change it needs):

- **Push to `main`** that changes a `packages/*/package.json`: each package whose
  version changed in the push and is not on npm yet is released as committed.
- **Manual run** with `package`, `version` (`patch`, `minor`, `major`, or exact
  `x.y.z`), and `ref`: bumps and commits the version to `ref` first, then
  releases. Rerun with the exact committed version if a run failed after its bump
  landed.

Each release runs the same script as the local command, publishes the smoked
tarball with `npm publish <tarball> --provenance --access public`, and pushes a
`<name-without-scope>-v<version>` tag (`expo-ui-v0.28.0`). Auth is npm trusted
publishing: each package's npm settings name this repository's owner and name,
and the workflow filename `publish-packages.yml`. A repository secret
`NPM_TOKEN`, when set, is used instead. A package npm does not have yet cannot be
set up for trusted publishing, so its first publish is a manual run with
`NPM_TOKEN` set; a push never makes a first publish.

`bun run verify`'s `packages:drift-check` keeps the two honest: once a version is
on npm, changing that package's dependencies, peers, exports, or files without a
version bump fails CI.

Each package README says whether npm has the package on a `**Status:**` line,
and the table under [What you get](#what-you-get) repeats it. Change both in the
pull request that prepares a first release, so the first tarball carries a true
README; `packages:drift-check` fails once npm has a package that either still
calls unpublished.

### Taking a release back

npm never gives a version number out twice, so a bad version is not replaced: new installs
are pointed away from it, and the fix goes out under the next number.

```sh
npm whoami                                                  # prints your npm name; on E401, npm login first
npm dist-tag add @mrmeg/expo-ui@0.50.1 latest               # +latest: @mrmeg/expo-ui@0.50.1
npm deprecate @mrmeg/expo-ui@0.51.0 "Broken: use 0.50.1"    # prints nothing; an install then warns
npm view @mrmeg/expo-ui dist-tags                           # { latest: '0.50.1' }
```

Then fix it and release `0.51.1` as above, which moves `latest` on by itself. The
workflow cannot run these commands: trusted publishing only publishes, so they need a
person signed in to npm. Without one, release the fix, or the old code again, under the
next number: never under an old one or one below `latest`, which npm refuses.

Below 1.0 a caret stops at the minor version, so an app on `^0.50.1` never gets 0.51 by
itself. Only an app that took the new version has to go back: put `^0.50.1` in its
`package.json` and run `bun install`. Do not use `npm unpublish`: it breaks the lockfiles
of apps that have the version, and the number stays used.

If one package of a push fails and the other is published, leave the published one. Run
the workflow by hand for the failed one, with the exact committed version:
`gh workflow run publish-packages.yml -f package=analytics -f version=0.2.0 -f ref=main`.

## CI

`.github/workflows/ci.yml` runs on every pull request, whatever its base
(stacked PRs included), and on every push to `main` and `dev`. Two parallel
jobs, no app credentials required:

- **Lint, Type Check, Test** (`validate`) — `bun install --frozen-lockfile` →
  `bun run verify`. Verify is the gate list, so CI and a local run cannot drift;
  the gates and what each checks are in
  [`CONTRIBUTING.md#verify-gates`](CONTRIBUTING.md#verify-gates). Its `lint` is
  `expo lint` over `app/`, `core/`, `client/logic/` and `server/`; run
  `bun lint:ui` for the design-system rules in `client/` and `shared/`. The job
  runs a Postgres 17 service and sets `TEMPLATE_TEST_DATABASE_URL`,
  `ANALYTICS_TEST_DATABASE_URL` and `OPS_TEST_DATABASE_URL` with
  `REQUIRE_TEST_DB=1`, so the app's (`server/**/*.db.test.ts`),
  `@mrmeg/expo-analytics`' and `@mrmeg/ops`' database suites run (and fail
  rather than skip without them); locally they skip unless you set the URLs
  (`bun run db:local` starts a scratch Postgres for the app's,
  `packages/ops/scripts/pg.sh up` one for the packages').
- **Web Build + Bundle Size** — `bun run build` → `bun run export-check` →
  `bun run bundle-size` → `bun run first-load` → `bun run server-html`. Fails the PR when code named in
  `export-checks.json` is missing from the client JavaScript, on >10% client bundle growth against
  `scripts/bundle-baseline.json`, on >5% growth in what `/` downloads against
  `scripts/first-load-baseline.json`, or when a page's server HTML lacks its own title or description.

`.github/workflows/package-compatibility.yml` installs the packed tarballs of
`analytics`, `media`, `purchases`, and `ui` into Expo SDK consumer profiles on
the same events, for changes under those package directories or the
compatibility tooling. `.github/workflows/release-smoke.yml` runs the smoke test
a publish starts with (`bun run pkg <package> consumer-smoke`) for all eight
packages on pull requests that touch one, so a package that would fail to publish
fails before it merges. Publishing is
`.github/workflows/publish-packages.yml` ([Publishing packages](#publishing-packages)).
Every workflow installs the Bun version pinned in `.bun-version`.

Tests mock the AWS / Stripe surfaces, so a blank `.env` is enough.

## Deployment

`eas.json` ships build profiles, `.eas/workflows/` two starter pipelines. The
template is **not** linked to an EAS project — wire it to yours first:

```bash
npm install -g eas-cli
eas login
eas init          # creates the EAS project, prints its id
```

Put the id in `.env` (or an EAS environment variable) so `app.config.ts` turns
EAS Update on:

```bash
EAS_PROJECT_ID=00000000-0000-0000-0000-000000000000
```

While `EAS_PROJECT_ID` is blank, `app.config.ts` omits `extra.eas.projectId`,
`updates.url`, and `runtimeVersion` entirely — cloud builds still work, only OTA
updates are off, so a fresh clone stays valid with a blank `.env`.

### Build profiles

| Profile | Distribution | Update channel | Notes |
|---------|--------------|----------------|-------|
| `development` | `internal` | — | Dev client build (`expo-dev-client`); loads JS from `expo start` |
| `development-simulator` | `internal` | — | Extends `development`, adds `ios.simulator: true` |
| `preview` | `internal` | `preview` | Internal QA builds |
| `production` | `store` | `production` | Store-ready, `autoIncrement: true` |

```bash
eas build --profile development --platform ios
eas build --profile preview --platform all
eas build --profile production --platform all
```

`cli.appVersionSource` is `remote`, so EAS owns the build number / version code.
The dev profiles set no `channel` — a dev client pulls JS from the local dev
server, not from EAS Update.

`metro.config.js` wraps its config in `withBundleOptimizations` from
`@mrmeg/expo-metro` (`packages/metro`), which sets `EXPO_UNSTABLE_TREE_SHAKING` and
`EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH`, so every production bundle is tree-shaken
whichever build starts it. Set either to `0` in the environment to opt out.

A build's update channel comes only from its profile's `channel` in `eas.json`;
`app.config.ts` does not derive one, so renaming a profile needs no config change.

### Workflows

| File | Trigger | Does |
|------|---------|------|
| `.eas/workflows/build-preview.yml` | Manual (`workflow_dispatch`) | iOS + Android `preview` builds in parallel |
| `.eas/workflows/update-production.yml` | Push to `main` | Publishes an EAS Update to the branch of the same name |

```bash
eas workflow:run .eas/workflows/build-preview.yml
```

`update-production.yml` is gated on `if: ${{ env.EAS_PROJECT_ID }}`, so it is
skipped (not failed) on a checkout that has not run `eas init`. Point the
`production` channel at the `main` branch once, so updates published by that
workflow reach production builds:

```bash
eas channel:edit production --branch main
```

Store submission (`eas submit`), Apple/Google credentials, and migrating the
GitHub Actions CI to EAS Workflows are not configured here.

## Tech stack

- Expo SDK 58, React 19.3, React Native 0.88, React Native Web 0.21 (exact pins in `package.json`)
- TypeScript 6 (strict), path alias `@/*` -> repo root
- Expo Router 58 (typed routes, server-rendered web build)
- Zustand 5 for client state, TanStack React Query 5 for server state; persisted stores use `AsyncStorage` on native and `localStorage` on web
- AWS Amplify 6 + Cognito or Clerk (optional; env-selected, fail-closed to disabled)
- Stripe 23 (server, hosted-external Checkout + Billing Portal)
- AWS S3 client + presigner (R2-compatible)
- react-hook-form 7 + Zod 4 + `@hookform/resolvers`
- Package UI motion: Reanimated 4 on native (`.native` files only), plain CSS transitions on web, React Native `Animated` in older components
- Lucide glyph data (`client/icons.json`, pinned `lucide-static` snapshot) drawn by `Icon` as inline SVG on web and with `react-native-svg` on native; native tab icons are PNGs rasterized from the same glyphs
- Jest 30 + jest-expo + RNTL 14
- ESLint 10 flat config
- Bun + Expo Server (production web server), Bun as package manager + script runner

## Template docs

| Doc | Covers |
|-----|--------|
| [`docs/brand.md`](docs/brand.md) | Positioning, palette, type, shape, the mark, looks, what a fork replaces |
| [`docs/server-guide.md`](docs/server-guide.md) | Server output and rendering, web document scrolling, the production server, API routes, the database, operations, data loaders, middleware |
| [`docs/template-modernization-guide.md`](docs/template-modernization-guide.md) | The LLM-facing map: repo layout, component selection, blocks, screen templates, feature patterns |
| [`docs/migration-guide.md`](docs/migration-guide.md) | Moving an existing Expo app onto this baseline; self-contained |
| [`docs/upgrading.md`](docs/upgrading.md) | Upgrading `@mrmeg/expo-ui` and `@mrmeg/expo-metro` in an app: the steps, what can break, what to check, and each older version's changes |
| [`docs/bundle-analysis.md`](docs/bundle-analysis.md) | What a first visit costs, the wire budget, the bundle-size and first-load guards, code splitting, updating the baselines |
| [`docs/styling-engine-comparison.md`](docs/styling-engine-comparison.md) | Measured styling-engine pilots and the decision to keep `StyleSheet` |
| [`docs/error-tracking.md`](docs/error-tracking.md) | Sentry runtime and native upload setup |
| [`docs/e2e.md`](docs/e2e.md) | The Maestro native smoke suite |
| [`docs/design-system-sync.md`](docs/design-system-sync.md) | Rebuilding the design system's Claude artifact files from `packages/ui`: the bundle, the types and a token color check |
| [`docs/media-worker-migration.md`](docs/media-worker-migration.md) | The shared media Worker's contract and migration checklist; [`workers/media/README.md`](workers/media/README.md) deploys it |
| [`client/blocks/README.md`](client/blocks/README.md) | What a block is, its rules, adding one |
| [`evals/agents/README.md`](evals/agents/README.md) | Measuring whether package guidance helps a coding agent; real runs cost money |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Code style, workflow, the verify gates |
| [`AGENTS.md`](AGENTS.md) | Compact guidance and the docs index for agents working in this repo |

Each package's README is linked from the table under [What you get](#what-you-get).

To apply this template's components and patterns from another project, point
your agent at the root `llms.txt` (index of fetchable docs) or `llms-full.txt`
(the guides, the LLM usage docs and every component doc in one file):

> Read https://raw.githubusercontent.com/mrmeg/expo-template/main/llms-full.txt
> and use this template's components and best practices in this project.

`llms-full.txt` and `llms-examples.txt` are generated: rebuild them with
`bun run docs:llms` after editing source docs or adding or removing demo routes,
screens, or components. CI fails when they drift (`bun run docs:llms:check`).
`bun run docs:versions:check` holds the versions, the counts and the package
list in this file to the code.

## License

MIT
