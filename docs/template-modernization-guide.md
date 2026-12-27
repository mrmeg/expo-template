# Template Modernization Guide

The LLM-facing map for using this repo as a reference template: adapting another
Expo app to this stack, selecting reusable components, choosing a screen template,
or checking modernization work against the repo's current patterns.

## Start Here

Source of truth before editing another project:

| Need | Source |
|------|--------|
| App overview, scripts, architecture, setup | `README.md` |
| Contribution workflow and project structure | `CONTRIBUTING.md` |
| Repo guidance and docs index | `AGENTS.md` |
| UI package setup, components, theming | `packages/ui/README.md` |
| Media package setup, processing, server handlers | `packages/media/README.md` |
| Purchases package: RevenueCat client, entitlement store, gating, webhook helpers | `packages/purchases/README.md` |
| Analytics package: trackers, ingest server, Postgres tables, metrics, dashboard | `packages/analytics/README.md` |
| Email package: brand, blocks, default templates, Cognito templates, SES input | `packages/email/README.md` |
| Server output, API routes, data loaders, middleware | `docs/server-guide.md` |
| Bundle budget and analysis workflow | `docs/bundle-analysis.md` |
| Sentry runtime and native upload setup | `docs/error-tracking.md` |
| UI component exports | `packages/ui/src/components/index.ts` |
| Component, block, screen-template, and demo registry | `client/showcase/registry.ts` |
| Demo routes | `app/(main)/(demos)/` |
| Reusable screen implementations | `client/templates/<id>/` |
| Reusable composed sections | `client/blocks/<id>/` |

When code and docs disagree, inspect the source files and update the docs in the
same change.

## Stack Baseline

A Bun-managed Expo app: Expo Router, server-rendered web output, TypeScript strict
mode, React Query, Zustand, optional Clerk or Cognito auth
(`EXPO_PUBLIC_AUTH_PROVIDER` picks when both are configured), optional Stripe
billing, optional S3/R2 media, optional Sentry, and these workspace packages:

- `@mrmeg/expo-ui` from `packages/ui`: design tokens, theme state, reusable
  components, animation/haptic helpers, global UI state.
- `@mrmeg/expo-media` from `packages/media`: media contracts, processing helpers,
  React Query factories, S3/R2 server handler factories.
- `@mrmeg/expo-purchases` from `packages/purchases`: RevenueCat client,
  entitlement store, paywall gating, pure webhook and ledger helpers. Not used
  by the template app itself.
- `@mrmeg/expo-analytics` from `packages/analytics`: self-hosted first-party
  analytics (web and native trackers, ingest server, installable Postgres
  tables, product/retention/acquisition/web/revenue reports, admin dashboard).
  Not used by the template app itself.
- `@mrmeg/ops` from `packages/ops`: operation definitions (each server function
  declared once with zod input and output and who may call it), one handler
  each, and the transactional runtime that serves them to every caller (app,
  web loaders, widgets, Siri, assistants) with a journal, undo, confirmation and
  an outbox. The template's own server functions run on it (`/api/ops`, the
  Tasks demo).
- `@mrmeg/email` from `packages/email`: branded HTML and plain-text email from
  one brand object (blocks, thirteen default templates, Cognito templates, SES
  v2 input); sends nothing. The template uses it for its Cognito emails
  (`bun run auth:emails`), with the brand in `server/email/brand.ts`.
- `@mrmeg/expo-metro` from `packages/metro`: `withBundleOptimizations` for
  `metro.config.js` (tree-shaking flags on every build, the zod locale stub),
  and `expo-export-check`, which fails CI when an export lost code the app needs.
  Node only, never bundled.
- `@mrmeg/eslint-plugin-expo-ui` from `packages/lint`: the design-system rules
  as ESLint diagnostics (`bun lint:ui`).

`@mrmeg/expo-ui`, `@mrmeg/expo-media`, `@mrmeg/expo-analytics` and
`@mrmeg/expo-metro` are on npm; the other four are not yet, so another project
cannot install them until their first release.

App-specific integration belongs in `app/`, `client/`, `server/`, or `shared/`.
Reusable UI belongs in `packages/ui`; reusable media contracts and processing in
`packages/media`; reusable purchases and entitlement code in `packages/purchases`;
reusable analytics tracking, tables and metrics in `packages/analytics`;
reusable operation definitions and their runtime in `packages/ops`; reusable
email rendering in `packages/email`.

## LLM Use Rules

- Prefer repo components over new primitives. Import from
  `@mrmeg/expo-ui/components`, `@mrmeg/expo-ui/hooks`, and
  `@mrmeg/expo-ui/constants`.
- Use `useTheme()` and token exports for color, spacing, radius, shadow,
  typography, and contrast. No new hard-coded palettes.
- Use the semantic density tokens for layout: `spacing.screenPadding` for the one
  horizontal inset of a screen or block, `spacing.sectionSpacing` between
  sections and `ItemGroup`s, and `Item` (or `spacing.rowPaddingY` /
  `rowPaddingX`) for list rows. Not raw `spacing.lg` / `spacing.xl` for those
  roles. `spacing.cardPadding` is the inside of a `Card` tile, not a layout inset.
- Build screens flat (`packages/ui/LLM_USAGE.md`, Screen Layout): one 16 pt
  inset, owned by the container or by its children, never both; no bordered,
  shadowed, or tinted panels as layout, so sections break on a header, spacing,
  or a hairline; lists and settings as `ItemGroup` + `Item` rows; form fields
  spanning the column; photos, media, and charts sized to the column; a capped,
  centred column on wide screens. `Card` is for one item in a collection or one
  tappable object, never nested. The settings template and the seeded settings
  and profile tabs are the reference screens.
- Keep package code app-agnostic: `packages/ui` must not import from
  `@/client/*`; `packages/media` must not depend on app route files or app env
  names.
- Keep optional systems fail-closed. A blank `.env` must leave the template
  explorable with auth, billing, media, and Sentry disabled.
- Web routes are server-rendered per request, so persisted browser state
  (localStorage, `matchMedia`, dimensions) is unavailable in that first render. It
  must be derived from the request — the way `shared/ssrViewport.ts` and
  `shared/ssrColorScheme.ts` read cookies — or read after mount. Changes to
  `app/+html.tsx`, root/theme/i18n startup, onboarding, viewport logic, or font
  loading must be verified in a browser against `bun run build && bun run start`.
- Add showcase coverage for any new reusable component, block, or screen template.
  Components are listed by hand in `client/showcase/registry.ts`; blocks and screen
  templates are generated from their `meta.ts` by `bun run gen:blocks` /
  `bun run gen:templates`. Explore and the three galleries derive every count and
  card from those registries, so a new asset shows up without touching a screen.
- Use exact local scripts from `package.json`; never substitute generic Expo or npm
  commands.

## Three Scales

Pick the largest scale that fits before dropping to the one below.

| Scale | Lives in | Browse at | Use for |
|-------|----------|-----------|---------|
| 01 Components | `packages/ui/src/components/` | `app/(main)/(demos)/components/` (card grid + per-component detail) | A single primitive: a button, an input, a sheet |
| 02 Blocks | `client/blocks/<id>/` | `app/(main)/(demos)/blocks/` (live stage + component recipe) | A composed section of a screen: hero, feature grid, stat row |
| 03 Screen templates | `client/templates/<id>/` | `app/(main)/(demos)/templates/` (rows → a page per template with its folder, usage and commands, and the live screen) | A complete screen you adapt rather than compose |

The Explore tab (`client/showcase/ExploreScreen.tsx`) is the entry point: a search field
filtering all three registries at once, then one section per scale.
The gallery route files under
`app/(main)/(demos)` are one-line lazy shells; their bodies live in
`client/showcase/*Screen.tsx` behind a single split point
(`client/showcase/gallery.tsx`), keeping previews out of every other route's
first-render download — see `docs/bundle-analysis.md`.

### Media Lab and fixtures

`/media-lab` (`client/showcase/MediaLabScreen.tsx`, listed in Explore under
Demos & tools) checks `Image`, `Video`, `AudioPlayer` and `MediaViewer` against
every case a real app meets. It lists every fixture in
`client/showcase/mediaFixtures.ts` with its availability and what each surface
was observed to do (a chip per tested surface; untested ones collapse into one
"unverified" line), and holds one set of playground controls (image fit,
position, sizing, max height, radius; video controls, fit, autoplay, loop,
poster; audio variant; container width 375 / 768 / 1280; theme) that every
section receives. Each component spec fills its own `renderers` slot
(`image`, `video`, `audio`, `viewer`) in `MediaLabScreen.tsx`; until then the
section shows its metadata list and a "Component arrives with spec …" line.
The Video renderer (`MediaLabVideo.tsx`) mounts one player at a time: a tile is
a frame with a play glyph until it is tapped, so the corpus never creates thirty
players, and tiles draw at `aspectRatio="auto"` and print the frame they ended
up with, which is how the rotation-flagged clip is checked.
The Audio section renders every audio fixture through `AudioPlayer` in the
playground's variant, tags each expected-error fixture with the error it
reached, and holds a remote stream behind a "Load stream" button so a live
stream is not opened on every visit; each tile otherwise owns a player, and on
web an idle `<audio>` element.
The Viewer renderer (`MediaLabViewer.tsx`) is three buttons and two filter
buttons, each opening `MediaViewer` on a set: every available image and video
that is not a list-scale thumbnail (extreme aspects, the 48 MP picture,
EXIF orientation 6, alpha PNG, animated GIF, the rotation-flagged clip, HLS
with captions, broken files), the 60-thumbnail scale set, one item, and the
Images or Video section's current chip filter. Go through each set on every
surface: zoom clamps at the panorama's and the strip's edges, double-tap at the
48 MP picture's corners, a broken file shows its error state inside its page and
paging carries on, and a video page stops when you page away. The renderer is
rows of buttons, never a list: the lab is a vertical `ScrollView`, and a
vertical `FlatList` inside it logs a nested-VirtualizedList error on native.
The viewer itself, like `Video`, is loaded through `client/components/LazyMediaViewer`
and the shared `mediaChunk` (see `docs/bundle-analysis.md`).

The corpus has three tiers:

| Tier | Where | Notes |
|------|-------|-------|
| `core` | `assets/media/`, committed, 2.5 MB at most | `landscape.jpg`, `portrait.jpg`, `square.jpg`, `alpha.png`, `landscape.mp4`, `portrait.mp4`, `tone.m4a`, bundled with `require()`; they are always available, and the gallery's video and audio samples use the clips and the tone |
| `generated` | `public/media-fixtures/`, gitignored | Aspect ratios, formats, codecs, EXIF orientation, color profiles, rotation metadata, durations past 1 h, list-scale sets and broken files; served from the app's own origin |
| `remote` | a public URL | Verified HLS, DASH, live, captions and alternate-audio streams |

The gallery's sample pictures are not fixtures: they are six drawn scenes in
`assets/showcase/`, listed with their alt texts in `client/showcase/pictures.ts`
and drawn by `scripts/build-showcase-pictures.mjs`. After editing a scene, run
`bun run showcase:pictures` (it needs `rsvg-convert` and `ffmpeg`) and commit the
JPEGs with the script.

Build the generated tier with `bun run media:fixtures`. `--core` rebuilds only
the committed core, `--only <id,…>` builds a subset (a trailing `*` matches a
prefix), and `--list [--json]` prints every fixture with its tools and status.
Every fixture is synthetic (lavfi `testsrc2`, `smptehdbars`, `mandelbrot`,
`sine`, geq and hue filters, hand-written bytes), so the repo carries no
third-party media. **ffmpeg and ffprobe are required**; `avifenc`, `cwebp`,
`img2webp`, `cjpeg` and macOS `sips` each cover a few fixtures, and a fixture
whose tool is missing is skipped with a warning while the run continues. The
script ends with a table of what was built, what was skipped and why, and the
total size. Output is not byte-stable across encoder versions and `sips` is
macOS-only, so the generator is not part of `bun run gen` or `bun run verify`.
CI and Railway have none of these tools; the lab shows a missing fixture as
`not generated` (never an error tile) and the manifest tests read the generator
through `--list --json`, which needs no tools.

A generated path resolves against the app origin: relative on web, the API
origin (or the dev server's `hostUri` in development) on native, and `no
origin` on a native release build without one. The lab HEAD-checks every
generated and remote fixture after mount and shows one of four states:
`available`, `not generated`, `unreachable` (remote), `no origin`. A fixture
that is not available is never handed to a renderer; an intentionally broken one
is available and carries an `expects error` tag, so the two never look alike.

To record what a component does, edit `OBSERVED` in `mediaObserved.ts` for the
fixture and surface you actually ran (`ios`, `android`, `web-chrome`,
`web-safari`, `web-firefox`) with `works`, `fails` or `partial`, and leave
every surface you did not test unset (shown as `unverified`). Never fill support
from memory. Adding a generated fixture means one declaration in
`scripts/build-media-fixtures.mjs` and one entry in `mediaFixtures.ts` with the
same id and path; `client/showcase/__tests__/mediaFixtures.test.ts` fails when
the two disagree.

To see loading states, throttle the network rather than the fixture: Chrome
DevTools network throttling (Slow 4G) on web, and Network Link Conditioner on an
iOS simulator or device. The non-faststart MP4 (`vid-container-moov-end`, moov
atom at the end, about 5 MB) and the 48 MP JPEG make slow starts visible.

## Component Selection

Start with `packages/ui/src/components/index.ts` and
`client/showcase/ComponentsGalleryScreen.tsx`.

| Use case | Prefer |
|----------|--------|
| Page text, headings, localized labels | `StyledText` exports |
| Primary, secondary, outline, destructive actions | `Button` |
| Text entry | `TextInput`, app form wrappers under `client/lib/form/` |
| Boolean input | `Switch`, `Checkbox`, `Toggle` |
| One-of-many or few-of-many choice | `RadioGroup`, `SegmentedControl`, `Select`, `ToggleGroup` (theme preference: `ThemeSelector`) |
| Numeric selection | `Slider`, or an app-specific stepper built from package primitives |
| Navigation inside a surface | `Tabs`, `Accordion`, `Collapsible` |
| Menus and contextual commands | `DropdownMenu`, `Popover`, `Tooltip` |
| Modal or transient surfaces | `Dialog`, `BottomSheet`, `Drawer` |
| Status, progress, or async feedback | `Alert`, `Badge`, `Progress`, `Skeleton`, `EmptyState` |
| Lists, settings, grouped rows | `ItemGroup` + `Item` |
| Collection items (feed or grid tiles, carousel slides), a single tappable object | `Card` |
| Section breaks | `ItemGroup` titles, `SectionHeader`, `Separator`, `spacing.sectionSpacing` |
| One-off reveal of a whole view, not per row | `AnimatedView` |
| Icons | `Icon`, with names typed by `IconName` |
| App shell infrastructure | `UIProvider`, `ErrorBoundary`, `StatusBar`, `Notification` |

For forms, use `react-hook-form` through `client/lib/form/FormProvider.tsx` and the
field wrappers in `client/lib/form/`. Keep field state local to the smallest useful
component, especially inside showcase demos and high-churn forms.

## Blocks

Blocks live in `client/blocks/<id>/` as a `Block.tsx` plus a `meta.ts`, registered
by `bun run gen:blocks`. Each `meta.ts` carries a `recipe` — the component ids the
block composes — which the gallery renders as links into the component detail.

| Block | Category | Use for |
|-------|----------|---------|
| Hero | marketing | Landing headline, subcopy, primary/secondary actions |
| Feature grid | marketing | Three-up capability grid with icons |
| Stat row | data | A row of metrics with change indicators |
| CTA banner | marketing | A single mid-page conversion prompt |
| FAQ section | content | Accordion of common questions |
| Sign-in form | auth | Email/password entry with social options |

Reach for a block before hand-composing a section out of primitives, and before
copying a whole screen template you only need one band of.

## Screen Templates

Screen templates live in `client/templates/<id>/` as a `Screen.tsx` (the reusable
implementation), a `demo.tsx` (the route's sample data), and a `meta.ts` (id, label,
description, icon, `route`, `order`, `category`). `bun run gen:templates` turns
those metas into `client/templates/registry.generated.ts`; navigate by an entry's
`route`, never a path built from its id.

| Template | Category | Use for |
|----------|----------|---------|
| Welcome | marketing | First-run welcome and authentication entry |
| Hero | marketing | Landing page: centered and full-bleed variants |
| Pricing | marketing | Plans, billing intervals, comparison states |
| Testimonials | marketing | Snap-scrolling social proof |
| Dashboard | data | Metrics, charts, activity feeds |
| Stats | data | Metric grid with change indicators |
| List | content | Searchable lists, refresh, loading and empty states |
| Card Grid | content | Filterable card collections |
| Detail / Hero | content | Object detail pages with prominent media |
| Chat | content | Message timelines and composer layout |
| Notifications | content | Grouped notification feeds |
| FAQ | content | Accordion of questions and answers |
| Settings | forms-auth | Grouped settings, toggles, account actions |
| Profile | forms-auth | User profile, avatar, stats, sectioned details |
| Form | forms-auth | Multi-step forms with validation and review |
| Search | states | Query results, filters, empty states |
| Error | states | Setup, retry, auth, access, and fatal states |

Use these as starting points, not as containers for unrelated product logic. Domain
behavior sits in a feature folder and passes data and callbacks into the screen
template.

Every template renders on the kit's `Screen` and takes `edges` (default
`["bottom"]`, for a screen under a Stack header): the scrolling surface's content
clears the home indicator, nothing pads the top, and a headerless screen passes
`edges={["top", "bottom"]}`. Insets come from `Screen` / `useWindowInsets`, never
literal numbers, and each template keeps its own single 16 pt horizontal inset.

## App And Feature Patterns

| Pattern | Source | Notes |
|---------|--------|-------|
| Root providers and startup gate | `client/features/app/RootLayout.tsx`, `client/features/app/useAppStartup.ts`, `client/features/app/StartupGate.tsx` | Coordinates resources, i18n, onboarding, optional auth, splash hiding; the auth provider mounts under the native splash (startup waits on its load) and the app renders once `ready` latches |
| Navigation shell | `app/(main)/`, `app/(main)/(tabs)/` | Main Stack, tabs, demos, route grouping |
| Keyboard | `client/features/keyboard/platform`, `client/features/app/RootLayout.tsx` | The app root does not avoid the keyboard (`UIProvider keyboardAvoiding={false}`); each screen with text input owns it. Scrolling screens use `KeyboardAwareScrollView` from `client/features/keyboard/platform` (pads content by the keyboard; on iOS also scrolls the focused field into view); a form inside `DismissKeyboard` gets that component's own keyboard-avoiding view. Dialogs and bottom sheets handle their own keyboard |
| API routes | `app/api/**/+api.ts`, `server/api/shared/` | Route files stay thin; shared auth, CORS, and errors live under `server/api/shared` |
| API client | `client/lib/api/authenticatedFetch.ts` | Use the authenticated fetch helper; keep raw `Response` handling out of UI. It imports no auth code (auth registers its token getter at startup) and resolves native `/api/*` paths against `EXPO_PUBLIC_API_URL` (`client/lib/api/apiOrigin.ts`), failing closed in a release build without it; web stays same-origin |
| Feature folders | `client/features/<feature>/` | Keep features portable; obey feature isolation checks |
| Persisted client state | Zustand stores under `client/features/**` | Use cross-platform storage helpers where persistence is needed |
| Server state | TanStack React Query | Root defaults live in the provider stack |
| Media feature | `client/features/media/`, `app/api/media/`, `packages/media/` | App routes own auth/env; package owns reusable media contracts |
| Billing feature | `client/features/billing/`, `app/api/billing/`, `server/api/billing/` | Server owns plan catalog and Stripe mapping |

## Modernization Path

Order for moving an existing project onto this template:

1. Baseline the toolchain: Bun lockfile, Expo SDK, React, React Native, TypeScript
   strict, Expo Router, local package scripts.
2. Move app identity into the single identity surface used by `app.config.ts` and
   runtime deep-link helpers.
3. Establish the route shell: root providers, tabs, grouped demo routes, error
   boundary, safe area, keyboard provider, startup gate.
4. Replace one-off UI with `@mrmeg/expo-ui` components and tokens. Port screens from
   the largest matching scale down: a screen template in `client/templates/<id>/`,
   then a block in `client/blocks/<id>/`, then individual components.
5. Normalize forms through `react-hook-form`, `zod`, and `client/lib/form` wrappers.
6. Move server state to React Query and client state to small Zustand stores.
7. Convert API calls to typed route contracts and typed problem handling.
8. Add optional systems behind env gates. Missing auth, billing, media, or Sentry
   config must degrade to setup/disabled states, not runtime crashes.
9. Verify the web build in a browser before optimizing native-only behavior.
10. Add tests at the boundary touched: package component tests, screen tests, route
    tests, feature isolation, typecheck, lint, bundle-size.

## Modernization Checks

Before calling a migration complete:

```bash
bun run typecheck
bun run lint
bun run check:features
bun run test:ci
bun run pkg ui typecheck
bun run pkg ui test
bun run pkg media typecheck
bun run pkg media test
bun run build
bun run bundle-size
```

For UI package changes, also use the showcase and React Scan workflow
(`bun run scan:showcase`) from `README.md`. For web-startup work, verify in a
browser against `bun run build && bun run start` (see `docs/server-guide.md`).

## Anti-Patterns To Remove

- App screens defining new button, input, menu, modal, card, or typography
  primitives when package components already exist.
- Card soup: sections, forms, or row groups boxed in bordered, shadowed, or
  tinted rounded panels with their own padding inside a screen that already
  pads its edges, or a `Card` per list row. Use flat `ItemGroup` rows and
  section headers instead.
- Hard-coded colors, shadows, radius, and spacing in general-purpose UI.
- Feature folders importing sibling feature internals outside documented boundary
  exceptions.
- Client code reading raw bucket, Stripe, Cognito, or server secret env vars.
- UI code branching on raw HTTP `Response` objects instead of typed problem objects.
- Optional feature setup that crashes a blank `.env`.
- Web startup logic that blocks first paint on persisted browser state.
- Showcase demos with high-churn state at the full-route level.

## Keeping This Guide Current

Update this file when:

- A reusable component is added, removed, renamed, or moved.
- A screen template is added, removed, renamed, or gets a new intended use.
- The modernization order changes because of stack, routing, web output, or package
  boundary changes.
- Verification scripts or feature gates change.

Keep examples source-linked. Point to the canonical implementation rather than
copying code that will drift.
