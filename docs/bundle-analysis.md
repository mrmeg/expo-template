# Bundle Size Analysis

For measured styling-engine pilots and the decision to retain `StyleSheet`, see [Styling engine comparison](styling-engine-comparison.md).

## Commands

| Command | Does |
|---------|------|
| `bun run analyze` | `build-web` (export with sourcemaps), then `source-map-explorer` over `dist/client/_expo/static/js/web/*.js` — a treemap of every module the browser loads, ignoring `dist/server/` |
| `bun run analyze:gzip` | Same, sized gzipped |
| `bun run build && bun run export-check` | Fail when code named in `export-checks.json` is missing from the client JS |
| `bun run build && bun run bundle-size` | Compare `dist/client` JS against the baseline |
| `bun run build && bun run bundle-size --update` | Rewrite the baseline; commit the result |
| `bun run build && bun run first-load` | Compare the JS `/` makes every visitor download against its budget |
| `bun run build && bun run first-load --update` | Rewrite the first-load baseline; commit the result |
| `bun run build && bun run wire-budget` | Open each route in headless Chrome and compare what really crossed the wire against its budget |
| `bun run build && bun run wire-budget --update` | Rewrite the wire baseline; commit the result |
| `bun run build && bun run server-html` | Read every page as a crawler does: [Titles And First Visits](server-guide.md#titles-and-first-visits) |

`metro.config.js` turns on `EXPO_UNSTABLE_TREE_SHAKING` and
`EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH` through `withBundleOptimizations` from
[`@mrmeg/expo-metro`](../packages/metro/README.md) (`packages/metro`, which an app
installs instead of copying the flags), so `expo export`, `export:embed` (Xcode, Gradle,
EAS) and `eas update` all tree-shake without any env. Set either to `0` to opt out.
With both off, this template's web JS grows from 6.0 to 7.7 MB raw and the Sentry
chunk from 106 to 221 kB brotli.

## What A First Visit Costs

Measured with `bun run wire-budget` in headless Chrome on a cold cache with a phone
profile, over HTTP/1.1 to `bun run start`, blank env, headers included:

| Route | Start | Now | Requests |
|-------|-------|-----|----------|
| `/` | 733 kB | 395 kB | 109 to 31 |
| `/settings` | 558 kB | 375 kB | 83 to 21 |
| `/tasks` | 795 kB | 467 kB | 112 to 37 |
| `/screen-form` | 800 kB | 473 kB | 112 to 38 |

Both columns were measured on the same dependencies. What moved it, largest first:

| Change | Effect |
|--------|--------|
| [Overlays load on intent](#overlays-load-on-intent) | Routes that render a closed overlay: -50 kB (`/settings`) to -205 kB (`/tasks`, `/screen-form`) |
| [Explore's own chunk](#explores-own-chunk), with the overlays it no longer renders | `/` only: -207 kB (714 to 507) |
| [Layouts in the entry](#layouts-in-the-entry) | Every route: about -74 kB, 55 fewer requests |
| [Barrel imports](#barrel-imports), and the list split beside them | Every route: about -35 kB |
| [Web replacements](#web-replacements) for `Animated` and i18next | Every route: about -22 kB |

Numbers for a fork are lower still: the path table in the entry, the showcase
registry and the drawer's demo list all shrink with the route count.

## Wire Budget

`first-load` reads `<script src>` out of the server's HTML, so it cannot see what a
page fetches once it hydrates. `/` once transferred 733 kB while `first-load`
reported 388 kB. `scripts/check-wire.ts` starts the production server, opens each
route in `ROUTES` in headless Chrome with a cold cache, waits for the network to go
quiet, and sums what Chrome says came over the wire. Growth beyond 5% of
`scripts/wire-baseline.json` exits 1, and so does a route with no budget or a page
that throws while loading. Chrome is `$CHROME_PATH`, else the first of the usual
names on `PATH`.

When it fails, list what the page fetched in the browser's network panel, then find
why a module is there with `bun run analyze`. A chunk that is not in the HTML came
from an `import()` that ran on mount.

## Export Check

Both size guards read lost code as an improvement, so CI's `bundle-size` job first
runs `expo-export-check` over the same export. `export-checks.json` names what
this template would lose silently, with a string from the module that must ship.
When you add a module whose loss no test would show (a polyfill, a self-registering
module, one piece of a large barrel), add a check and see it fail once:
[choosing a marker](../packages/metro/README.md#choosing-a-marker).

## Baseline

`scripts/check-bundle-size.js` sums every `.js` file under `dist/client` except
the known optional lazy chunks (`heic2any-*`, `VideoThumbnails-*`) and compares
the total to `totalBytes` in `scripts/bundle-baseline.json`. Growth beyond
`THRESHOLD` (`0.10`, a constant at the top of the script) exits 1.

The metric sums *every* budgeted chunk, so it barely moves when code is split out
of the entry — it guards against new dependency weight, not against poor
splitting.

## First-Load Budget

`scripts/check-first-load.ts` renders `/` from `dist/server`, reads the `<script
src>` set out of the HTML, and sums the brotli siblings. Growth beyond 5% of
`scripts/first-load-baseline.json` exits 1, and CI's bundle-size job runs it. This
is the check that catches a lazy graph moving into a chunk `/` loads (a
`__shared-*` chunk `/` needs, or `entry`), which the total above cannot see. When
it fails, find what moved with `bun run analyze`. It stands at 292.3 kB brotli, 12
scripts. It counts only what the HTML names: [the wire budget](#wire-budget) counts
the rest.

Run the check before merging changes to dependencies, asset loading, routing, or
build output.

## Route Code Splitting (web)

`app.config.ts` passes `asyncRoutes: { web: "production" }` to the `expo-router`
plugin, so a production web export gives each route its own chunk instead of
inlining every route into the entry. A route's HTML eagerly loads the Metro
runtime, `entry-*`, its layout chunks, its own route chunk, and the
`__shared-*` chunks holding what it shares with other routes (see
[Granular chunking](#granular-chunking)); other routes and their route-only
dependencies (e.g. `zod`, `react-hook-form`) load on navigation.

Dev servers and native builds are unaffected: `"production"` is web-only and no
other platform is in the option object.

## Granular Chunking

`app.config.ts` sets `experiments.chunking.mode: "granular"`. It applies to web
production exports only (`expo export -p web`, `bun run build`); the dev server
and native bundles are unchanged. Expo's default, `legacy`, moves every module
that two lazy chunks share into one `__common` chunk that every route loads
eagerly. `granular` gives each module the set of entries that reach it and
groups modules with the same set into a `__shared-<set>-<hash>` chunk: a route
loads the chunks whose set includes it, and nothing else.

What it changed, measured on `bun run build` (blank env):

| | Legacy | Granular |
|---|---|---|
| First load of `/` | 431.9 kB brotli, 2,014 kB raw, 7 scripts (392.3 kB before the Tasks demo) | 357.2 kB brotli, 1,588 kB raw, 53 scripts |
| Why | `zod/v4/core` is shared by two lazy route chunks (`screen-form` on `zod/mini`, `tasks` on classic zod), so it joined `__common` (182.8 kB brotli; 143.8 before) | `zod` stays in the two routes' shared chunk, loaded by those routes only |
| `bun run bundle-size` (every budgeted chunk) | 4,620,876 bytes, +6.3% | 4,729,365 bytes, +8.8% of the 10% threshold: more chunks repeat each chunk's module wrappers and runtime glue |
| Chunks under `_expo/static/js/web` | 57 | 140 (precompression wrote `.br` and `.gz` siblings for all 117 compressible files ≥ 1 KB) |

- **The HTML.** Every script the route needs is a `<script src>` with a matching
  `<link rel="preload">` hint in the head. With [the layouts in the entry](#layouts-in-the-entry)
  that is 12 scripts for `/`.
- **First-load budget.** A shared graph that lands in a chunk `/` loads still
  shows up there.
- **The One-Split-Point rule below still holds.** A graph reachable from two
  lazy chunks no longer joins one eager `__common`, but it does land in a chunk
  each of those routes loads, and a graph reachable from the entry is still
  eager. Keep optional SDKs behind one `import()` specifier.
- **Stale chunks after a deploy.** More, smaller chunks means a page from the
  previous deploy requests more files the new one may not have; the server
  still answers a miss under `/_expo/static/` with a bare `no-store` 404
  (docs/server-guide.md). The template has no chunk-reload boundary.
- **The soak check** (`bun run soak`) passed at 11.47 MB per 1,000 requests
  (limit 20), p50 13.0 ms, p95 19.2 ms.
- **`legacy` again:** drop the `chunking` entry, rebuild, and run
  `bun run first-load --update` (its baseline is per mode).

## Layouts In The Entry

`package.json`'s `main` is `entry`, which Metro resolves to `entry.web.js` on web and
`entry.js` elsewhere. The web file loads `expo-router/entry` and also names, in a
function that never runs, the layouts every page renders.

With `asyncRoutes` each layout is an async entry, so what it imports counts as
shared between entries rather than as part of the first chunk. Granular chunking
then gave every slightly different group of owners its own file: 56 of the chunks
were loaded by every route, most under 2 kB. Each cost a request, its headers, and
a fresh compression dictionary (the same code compressed 13% smaller as one file).
Reached from the entry, those modules are simply in `entry`:

| | Before | After |
|---|---|---|
| First load of `/` in the HTML | 373 kB brotli, 67 scripts | 329 kB brotli, 12 scripts |
| `/` on the wire | 507 kB, 86 requests | 432 kB, 31 requests |
| Chunks in the export | 170 | 115 |
| The route table's chunk paths | 85 kB raw | 34 kB raw |

`require.context` gets the same modules, and `reachLayouts` is never called, so
layouts evaluate when the router loads them, in the same order. `entry` itself is
larger than it was before this work, 272 kB brotli against 228 kB, because it now holds
what the small files held, while the JS the HTML names fell from 388 kB to 292 kB. A
change to a layout or to what it imports now busts that one file for returning visitors,
where before it busted a few small ones.

List only layouts every page renders, since anything reached from here is in every
visitor's download. `metro/__tests__/resolverRules.test.js` pins the file's shape. A
fork with different route groups must update the list: a path that no longer exists
fails the export, and a layout left off costs only the split files again.

## Barrel Imports

`packages/metro/barrel-imports.js` (`@mrmeg/expo-metro/barrel-imports`, turned on in
`babel.config.js` for web production client bundles only) points imports of a barrel
at the module that defines each export. Tree shaking cannot do this itself: `require()`
can reach anything, and the shaker is global, so an export any route uses anywhere
stays alive in the barrel, and a barrel the entry imports brings all of it along.

| Barrel | Held, for an app that did not use it |
|--------|---------------------------------------|
| `react-native` from `expo-router`'s CommonJS (`_reactnative().View`) | react-native-web's whole index: `CheckBox`, `Modal`, `TouchableHighlight`... |
| `expo-router`'s `exports.js`, from `import { Stack } from "expo-router"` | `Tabs`, `Sitemap`, previews, toolbars |
| `expo-router`'s own `react-navigation/bottom-tabs` | Every tab view, for one context `views/Toast.js` reads |
| `react-native-screens`' index, for `featureFlags` | The screen components and their web stubs |

A relative barrel counts only if its top level does nothing but declare re-exports,
so no side effect is skipped, and any use that is not a plain named read leaves the
binding on the barrel: the failure mode is shipping too much, and `first-load` is
what notices. Metro's cache does not see the plugin: after changing it, delete Metro's
cache (`/tmp/metro-cache`), or rebuilt files keep the old transform.

`@tanstack/react-query` has the same shape (the root's `QueryClientProvider` holds
every observer any route uses, about 40 kB raw) but exports no deep path to point at.

## Web Replacements

Two libraries every page loads are replaced on web with small versions of the parts
this template uses. Call sites do not change: Metro swaps the module, in every web
bundle (dev and production, so they behave alike; server and client, so the HTML matches
hydration). iOS and Android keep the real ones, and so do Jest's other suites.

| Module | Real | Small | Replaced by | Rule |
|--------|------|-------|-------------|------|
| react-native-web's `Animated` | ~62 kB raw, and `VirtualizedList` (~42 kB) with it | ~11 kB | `@mrmeg/expo-ui/animated-lite` | `webAnimatedModule` in `metro.config.js` |
| `i18next`, `react-i18next` | ~61 kB raw | ~4 kB | `client/features/i18n/lite/` | `getWebI18nModule` in `metro/resolverRules.js` |

What keeps these honest is running the real library beside them:
`packages/ui/src/__tests__/animatedLite.test.tsx` plays each animation on both with
one clock and compares every frame and callback, and compares their HTML.
`client/features/i18n/__tests__/i18nLite.test.ts` puts every real message in every
language through both. When you upgrade `react-native-web` or `i18next`, those tests are
what tell you the real one moved.

**What is left out fails loudly, when it is used.** None of it fails at build time or
in `tsc`, since the types are still the real packages'.

| Used on web | What happens | Instead |
|-------------|--------------|---------|
| `Animated.FlatList`, `Animated.SectionList` | Throws, naming the fix | A plain `FlatList` or `SectionList` works as always. For an animated one, `Animated.createAnimatedComponent(FlatList)` |
| `Animated.Color` | Throws, naming the fix | `value.interpolate` to colors |
| `Animated.attachNativeEvent`, `forkEvent`, `unforkEvent` | Throws, naming the fix | `Animated.event` and its `listener` |
| `Trans`, `withTranslation` | Throws, naming the fix | `t()` |
| A `$t()` nested message or `{{x, format}}` | `i18nLite.test.ts` fails | Format the value before passing it |
| More than one i18next namespace | `t("other:key")` gives `key`, as a missing namespace does in the real one | One namespace, or the real package |

Two things the real `Animated` does that the small one does not, neither used here: a
running animation does not hold back `InteractionManager.runAfterInteractions`, and a
`toValue` that is itself an animated node is read once at the start rather than tracked.

To go back to a real one, which costs the sizes above on every page: delete
`webAnimatedModule` from `metro.config.js`, or make `getWebI18nModule` return null. A fork
that needs `Trans` or namespaces on web should do that rather than grow the small one.

`NativeHeaderFlatList` and `NativeHeaderSectionList` sit in
`client/lib/navigation/nativeHeaderLists.tsx`, apart from `nativeHeaderScroll.tsx`, which
most screens import, so `VirtualizedList` ships only with the screens that draw a list.

`animatedLite.tsx` has one rule of its own: see the React Compiler note in
[Overlays load on intent](#overlays-load-on-intent), which is why its component opts out
with `"use no memo"`.

## Explore's Own Chunk

Explore's component rail and block spotlight come from `client/showcase/explorePreviews.tsx`,
which `lazyGallery.tsx` loads through its own `import()`. Through `gallery.tsx` those
eight small previews cost `/` the whole showcase cluster right after hydration: 305 kB
on the wire that `first-load` could not see. `previews.tsx` spreads `EXPLORE_PREVIEWS`,
so each preview has one definition. `gallerySplitPoint.test.ts` holds the module out of
the cluster and every rail id in it.

## Overlays Load On Intent

Rendering a closed `Select`, `Dialog`, `DropdownMenu`, `Popover` or `Tooltip` no longer
fetches [the `engine` chunk](#the-one-split-point-rule): the closed overlay is its
fallback trigger. Hovering or focusing a trigger starts the download, so it usually
opens at once. A touch screen has no hover, so there the chunk loads once the page has
gone idle (`idlePreload.ts`), unless the visitor saves data: without that, the first tap
on a phone took about 260 ms instead of 45. `wire-budget` emulates a phone's size but
not its touch, so it does not count those ~37 kB. Pressing a trigger, or a controlled or default `open` of `true`, also opens the
overlay when the chunk arrives. `preloadOverlays()` still fetches it early, for a page
where an overlay is likely to be the first thing used.

Two things to remember in `lazyPart.tsx`. A closed overlay's trigger is the fallback, so
it must stay usable for as long as the page is open. And a callback inside `lazyRoot`
that captures nothing from the component is lifted to module scope by the React
Compiler, out of reach of `loader`: a `ReferenceError` in the browser, with Jest passing
because Jest does not run the compiler. Keep such functions at factory scope.

## The One-Split-Point Rule

**Under `legacy` chunking Metro hoists any module reachable from two or more
async chunks into `__common`, which every route loads eagerly; under
[`granular`](#granular-chunking) it lands in a shared chunk every one of those
routes loads. Either way, a shared-but-optional graph stays lazy only behind
exactly one `import()` specifier.** The measurements in this section were taken
under `legacy`. Several `import()` calls are
fine as long as they all resolve to the *same* module — that is one chunk.

Reaching for narrower entry points from separate `import()` calls is the trap:
three specifiers under `aws-amplify` shared one internal graph, so ~124 kB of
`@aws-amplify/core` + `@aws-amplify/auth` (~489 kB raw / ~103 kB gzip once
transitive deps are counted) was hoisted into `__common` and downloaded before
first render by every visitor, including Clerk-only and auth-disabled deploys.

The pattern: one barrel module that nothing in the eager graph imports, reached
through one `import()` specifier by every consumer.

| Barrel | Consumers | Weight kept out of `__common` |
|--------|-----------|-------------------------------|
| `client/features/auth/provider/clerkClient` (statically imports `@clerk/clerk-expo`, re-exports `ClerkProviderBoundary`) | `AuthProviderGate`, `getAuthClient()` | Clerk SDK + `swr` + `expo-auth-session` (~280 kB) |
| `client/features/auth/provider/cognitoSdk` (statically imports `aws-amplify`, `aws-amplify/utils`, `aws-amplify/auth`, re-exports `Amplify` / `Hub` / `amplifyAuth`) | `cognitoClient.ts`, via one `await import("./cognitoSdk")` | the `aws-amplify` cluster |
| `client/features/auth/components` | `AuthGate`, `(demos)/auth-demo` | auth screen + 5 forms (~47 kB raw, ~14 kB gzip) |
| `client/components/mediaChunk` (statically re-exports `@mrmeg/expo-ui/components/Video` and `.../MediaViewer`), via `LazyVideo` and `LazyMediaViewer` | `LazyVideo` (the `Video` preview and the Media Lab video section) and `LazyMediaViewer` (the media tab, the `MediaViewer` preview and the Media Lab viewer section) | `expo-video`, the custom controls, the scrubber and the viewer (zoom, paging, gestures): ~67 kB raw / ~21 kB gzip as the `mediaChunk-*` chunk, fetched when a player or a viewer is first rendered. It is one module for both wrappers on purpose: `MediaViewer` draws a `Video` per video page, so a separate `import()` of the viewer would leave `Video` reachable from two chunks and hoist it (+40 kB raw into `__common` on every route's first download, measured). Behind the shared module `__common` is 625 bytes smaller than before the viewer (the media tab's two modals left it), `entry` is byte-identical, and the `/` route's script set is 625 bytes smaller (1,883,817 to 1,883,192) |
| `@mrmeg/expo-ui`'s `components/overlayPrimitives/engine`, via `lazyPart` | `Select`, `Dialog`, `DropdownMenu`, `Popover`, `Tooltip` on web (native imports each primitive directly) | Radix select/menu/dialog/popover/tooltip, `@floating-ui`, `react-remove-scroll`: ~191 kB raw / ~36 kB brotli as the `engine-*` chunk, fetched when a visitor reaches for one of them ([Overlays load on intent](#overlays-load-on-intent)). One chunk on purpose: those primitives share their floating and focus layers, so a chunk each would hoist the shared code. First load of `/` went from 411 to 390 kB brotli |
| `client/showcase/gallery`, via `client/showcase/lazyGallery` | `looks/themed-showcase`, `looks/surface-lab`, `media-lab`, `components`, `components/[id]`, `blocks` | the showcase cluster: previews of every component, component details, block stages, plus the web engines only they reach (`vaul`, Radix select/menu/dialog/popover/tooltip, `@floating-ui`, `react-remove-scroll`) — ~575 kB raw / ~141 kB gzip as the `gallery-*` chunk; `__common` went from 906 kB to 504 kB raw |

Adding a *static* import of one of those barrels — or a second `import()` with a
different specifier for the same file — silently moves the whole graph back into
`__common`; nothing fails at runtime. Source-level guards, since only a full web
export can observe the regression directly:

- `client/features/auth/__tests__/cognitoSdk.guardrail.test.ts`
- `client/features/auth/components/__tests__/authComponentsSplitPoint.test.ts`
- `client/showcase/__tests__/gallerySplitPoint.test.ts`
- `client/components/__tests__/mediaChunkSplitPoint.test.ts`
- `packages/ui/src/components/__tests__/overlayPrimitives.guardrail.test.ts`

To check a boundary by hand, look for its sources in the sourcemaps of the
chunks `/` loads (`__shared-*.js.map`, `entry-*.js.map`) after `bun run build-web`.

The gallery adds one layer over the auth barrels: `lazyGallery.tsx` holds the ONE
`import()` of `gallery.tsx` and exposes `React.lazy` wrappers (`LazyPreview`,
`LazyBlockStage`, `GalleryRoute`). The ten gallery route files under
`app/(main)/(demos)` are one-line shells over `GalleryRoute`; their bodies live in
`client/showcase/*Screen.tsx` and are imported statically only from
`gallery.tsx`. Server rendering resolves the lazy boundary synchronously, so the
streamed HTML already carries the previews and the browser hydrates them when the
chunk lands.

## Platform Files Instead of `Platform.OS` Branches (web)

Metro registers every `import()` it can see as an async chunk, whichever branch
it sits in, so a static import in one route plus a dynamic import somewhere else
is two chunks reaching one module — which hoists it into `__common`. A
`.native.ts` sibling keeps the native path out of the web graph entirely:

- `packages/media/src/processing/videoThumbnailDeps.native.ts` holds the
  `import("expo-video")` / `import("expo-image-manipulator")` for native
  thumbnails; the web sibling has no imports. Without it `expo-video` sat in
  `__common` for every route even though only the media tab plays video.
- `client/features/billing/hooks/browserHandoff.native.ts` is billing's only
  importer of `expo-web-browser`; web navigates with `window.location`. The
  package now lives solely in the lazy Clerk chunk.
- `packages/ui/src/lib/loadNativeFonts.native.ts` is the kit's only importer of
  `expo-font`; web loads its faces from stylesheets, so the web sibling has no
  imports.

For built package output, the suffix must be listed in `platformSuffixes` in
`scripts/fix-package-esm.mjs` (`ui`: `native`, `web`, `ios`, `android`; `media`:
`native`) so the built specifier stays extension-less — Metro resolves an
explicit `./foo.js` to that exact file and never considers `foo.native.js`.

Route files under `app/` work differently: Expo Router lists every platform's
files, so a platform route only stays out of other bundles through the resolver
rule in [Route files for other platforms](#route-files-for-other-platforms).

## Sentry on Web

`client/lib/sentry.web.ts` replaces the RN SDK with `@sentry/react` (the same
version the RN SDK pins) and defers the chunk fetch to `requestIdleCallback`
(3 s cap) so it never competes with hydration; global errors thrown before the
SDK is up are kept and forwarded after `init`
([`client/logic/lazyReporter.ts`](error-tracking.md#the-lazy-load-on-web)). The lazy chunk is ~513 kB raw
(~106 kB brotli), with Session Replay and User Feedback stubbed out of it (see
below). See `docs/error-tracking.md`.

Keep the `import("@sentry/react")` namespace. Reaching the SDK through a barrel of
named re-exports makes the chunk about 130 kB smaller, but tree shaking has removed
code tracing depends on that way: errors still reached Sentry, while spans silently
stopped. With `@sentry/react` 10.78 on Expo SDK 58 that loss did not reproduce (both
forms sent page load and navigation transactions in jsdom), so test tracing in a
browser before switching. `bun run export-check` fails if the tracing integration
itself leaves the chunk; it cannot tell whether spans are sent.

## Bare Imports and Tree Shaking

Expo's tree shaker can remove `import "some-package"` from production bundles when
the package declares no `sideEffects`, while dev keeps it: `import
"intl-pluralrules"` disappeared from release builds this way. A polyfill must run
from a call, as `client/features/i18n/pluralRules.native.ts` does with a `require`
inside a function. After adding one, add a check for it
([Export Check](#export-check)).

Which side-effect imports survive is not predictable from the source
(`react-native-gesture-handler` does), so check instead of assuming.

## Resolver Stubs and Dedupes

`metro.config.js` resolves a few modules differently from Node. The selection
logic lives in `metro/resolverRules.js`, unit-tested in `metro/__tests__/`, except
the zod locale rule, which is generic and ships in `@mrmeg/expo-metro`
(`packages/metro`, tested in `packages/metro/__tests__/`). Every rule
errs toward shipping code: when a condition is not certain, the real
module resolves. Sizes below come from `expo export` with the tree-shaking
flags (`--no-bytecode` on iOS) and a blank env unless a column says otherwise,
attributed per package from the source maps.

### Optional SDKs in native bundles

Native bundles have no code splitting, so the one `import()` that keeps each
optional SDK lazy on web is inlined into the iOS/Android bundle: every native
build shipped Sentry, Amplify, and Clerk even when their env was blank and the
runtime gate could never load them. In production iOS/Android bundles, the SDK
imports inside the gated modules now resolve to an empty module while that
SDK's env is blank:

| SDK (and what only it pulls in) | Left out while blank | Stubbed importers | iOS JS when enabled |
|---------------------------------|----------------------|-------------------|---------------------|
| `@sentry/react-native` (`@sentry/core`, `@sentry/browser`, `expo-updates` JS) | `EXPO_PUBLIC_SENTRY_DSN` | `client/lib/sentry.ts` | ~740 kB raw / ~190 kB gzip |
| `aws-amplify` (`@aws-amplify/*`, `rxjs`, `buffer`, URL polyfill) | `EXPO_PUBLIC_USER_POOL_ID` or `EXPO_PUBLIC_USER_POOL_CLIENT_ID` | `client/features/auth/provider/cognitoSdk.ts` | ~615 kB / ~136 kB |
| `@clerk/clerk-expo` (`@clerk/clerk-js` headless, `swr`, `expo-auth-session`) | `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | `client/features/auth/provider/clerkClient.ts`, `ClerkProviderBoundary.tsx` | ~571 kB / ~149 kB |

A blank-env iOS bundle dropped from 6.38 MB to 4.48 MB raw (1.50 → 1.03 MB
gzip). The build log names each omission, e.g.
`› Sentry left out of the ios bundle: EXPO_PUBLIC_SENTRY_DSN is blank`.

- **Blank** means unset or empty in the environment Metro runs with — the same
  values Expo inlines into the bundle. Whitespace-only values keep the SDK.
- **Runtime behavior is unchanged**: with blank env the gates never evaluate the
  SDK, stubbed or not. With the env set the real SDK resolves as before.
- **Production only.** `expo export`, `expo export:embed` (Xcode/Gradle release
  builds), and `eas update` apply the stubs; dev bundles keep the SDKs so a
  `.env` edit still takes effect without restarting Metro. An update exported
  with the env set carries the SDK again — the native modules are autolinked
  into every binary either way.
- **Only the listed importers are stubbed.** An SDK imported anywhere else
  (`Sentry.wrap` in a layout, `Amplify.configure` at module scope) gets the real
  package, which also puts the whole SDK back into every native bundle.
  `resolverRules.test.js` fails when that happens, and when a listed importer
  moves or stops importing its SDK.
- **Web is untouched**: each SDK stays a lazy chunk behind its split point.

To gate another optional SDK the same way, add an entry to
`OPTIONAL_NATIVE_INTEGRATIONS` naming the env its runtime gate reads, the
package, and the gated modules that import it.

### Sentry Session Replay and User Feedback

`withSentryResolver(config, false)` and `withSentryFeedbackResolver(config,
false)` resolve `@sentry/replay*` and `@sentry/feedback` (plus
`@sentry/browser`'s `feedbackSync` / `feedbackAsync` wrappers, which build the
integration at module load) to an empty module on every platform; the Sentry
default strips them on native only. Neither Sentry wrapper enables them.
Feedback was ~51 kB of the lazy web Sentry chunk (598 → 547 kB raw, 146 →
128 kB gzip). `getFeedback` and `sendFeedback` are `undefined` as a result:
drop the feedback resolver before adding a feedback widget.

### Route files for other platforms

Expo Router's `require.context` filter matches every platform's route files and
Metro does not filter them by platform, so a `.native.tsx` route became a web
chunk referenced from the entry (never fetched — the router ignores it on web)
and every `.web.tsx` route was compiled into the native bundles.
`isUnusedRouteFile` resolves each route file the router ignores on the bundle's
platform — another platform's extension, or `.native` on web, mirroring
`getFileMeta` in `expo-router/build/getRoutesCore.js` — to an empty module.

The router still requires a non-platform sibling as the fallback, so the file
with the platform-only code must carry the extension:

- `app/(main)/(tabs)/_layout.native.tsx` holds `NativeTabs`; `_layout.tsx` is
  the web stack (and fallback). Web lost the ~55 kB raw / ~17 kB gzip NativeTabs
  chunk (its Radix Tabs web view and tab-icon code) and the render-blocking
  `native-tabs.module-*.css` stylesheet (2.5 kB) that every page linked.
- `app/(main)/_layout.web.tsx` (`WebMainLayout`, `WebNavShell`,
  `DrawerNavContent`) is out of the native bundles: ~15 kB raw on iOS.

A plain route shadowed by a `.web` sibling, like `app/(main)/_layout.tsx`, still
emits a web chunk that no page fetches; it is tiny today, and the same
inversion (move its code to `.native.tsx`) removes it.

### Zod locale barrel

`export * as locales` in zod's core, mini, and classic entries keeps every language
pack however the app imports zod: named imports from `zod/mini` measured the same
size as `import * as z`. `isZodLocaleBarrelImport` (`@mrmeg/expo-metro`, on by
default through `withBundleOptimizations`; `zodLocaleStub: false` turns it off)
resolves zod's own
`../locales/index` to an empty module in client bundles, taking the form route's
chunk from 652 to 329 kB raw (104 to 68 kB brotli), and 316 kB off the iOS bundle.

Default English messages still work, because classic zod imports `../locales/en`
directly. `z.locales.*` is empty as a result; import a language pack from
`zod/locales` to use one.

### Server-only modules

A web loader runs on the server, but the module that defines it stays in every
client graph: Expo's loader plugin removes the route's `loader` export from
client bundles, not the route's import of the loader's module, and Metro
resolves that module's `import()` targets before tree shaking. For the Tasks
loader (`client/features/tasks/loader.ts`) the target is `server/ops/loader.ts`,
which runs an operation in-process through the runtime, Drizzle, postgres.js and
the auth verifiers; on web, iOS and Android that graph does not even resolve
(`net`, `tls`, `@clerk/backend`). `isServerOnlyModule` resolves the files in
`SERVER_ONLY_MODULES` (`server/ops/loader.ts`) to an empty module in every
bundle whose environment is not `node` or `react-server`, development included;
the loader bundle (`node`) keeps it. This rule removes code from client bundles
by design: those bundles never call a loader. The server-alpha loader needs no
entry because its server import (`server/api/template/examples`) is small and
resolves on every platform.

### Scoped dedupes

`SCOPED_DEDUPES` collapses a nested copy onto the app-level install for the one
importer whose usage was checked against that version, so a future dependency
that pins another major keeps its own copy. An entry is skipped when the
app-level copy is not installed.

| Package | Importer (declared range) | Collapsed onto | Why it is compatible | Saved |
|---------|---------------------------|----------------|----------------------|-------|
| `buffer` 5.7.1 | `whatwg-url-without-unicode` (^5.4.3) | 6.0.3 (from `@aws-amplify/react-native`) | Calls only `Buffer.from` and `toString`, identical in 6.x. Client bundles only: server bundles resolve `buffer` to Node's built-in | ~21 kB raw on iOS with Cognito enabled |
| `react-native-url-polyfill` 2.0.0 | `@clerk/clerk-expo` (pinned) | 3.0.0 (from `@aws-amplify/react-native`) | Same `/auto` globals; 3.0.0 adds `URL.canParse` and reads BlobModule constants through `getConstants()`, as the New Architecture requires | ~3 kB raw on iOS with Clerk and Cognito both enabled |
| `@react-native/normalize-colors` 0.74.89 | `react-native-web` (^0.74.1) | 0.88 (react-native, expo-router) | Same `normalizeColor()` and packed integers, plus an LRU cache and CSS Color 4 alpha syntax. Server bundles too, so server-rendered styles match hydration | ~7.5 kB raw / ~2.7 kB gzip from the web entry (first load) |

The first two apply only while the bundle includes Amplify (`withIntegration`):
`@aws-amplify/react-native` is what brings the app-level copies, so in a bundle
that leaves Amplify out the nested copy is the only one, and collapsing it would
swap it for the larger newer release (+4 kB in a Clerk-only iOS bundle).

These are Metro rewrites, not `overrides`: the install tree (and Jest) keeps the
nested copies, and no version is pinned globally — an override of
`@react-native/normalize-colors` would also freeze react-native's own copy on
the next React Native upgrade.

## What Is Left

What the smallest page still loads, raw, by what it would take to remove:

| Code | Raw | Why it stays |
|------|-----|--------------|
| `react-dom` | 209 kB | The renderer |
| `expo-router` | ~375 kB | Mostly routing and navigation state. About 30 kB (`layouts/stack-utils`, `native-tabs`) is reached through hard internal edges and would need stubs that a router upgrade can break silently |
| `react-native-web` | ~120 kB | The primitives every screen draws with |
| `@tanstack/react-query` | ~75 kB | ~40 kB of it is [unreachable by a barrel rewrite](#barrel-imports) |

## Common Large Dependencies

Watch for these in `source-map-explorer`:

| Package | Typical size | Notes |
|---------|--------------|-------|
| `aws-amplify` | ~510 kB raw / ~105 kB gzip | Lazy in the `cognitoSdk-*` chunk; keep it to one split point. Left out of native bundles while the Cognito env is blank |
| `zod` | ~215 kB raw in the `screen-form-*` chunk | Lazy (form routes only). Most of what remains is `zod/v4/core`; see [Zod locale barrel](#zod-locale-barrel). Named imports make no difference |
| `react-hook-form` | ~43 kB | Form state |
| `@rn-primitives/*` | ~5–10 kB each | 18 packages, declared in `packages/ui/package.json` |
| `react-native-reanimated` | ~750 kB raw once anything imports it on web | Tree shaking cannot reduce it: its entry initializes the module at import time, and side effects propagate up through its internal imports. This template's web bundle has none, because `client/features/keyboard/platform` is a web no-op and the kit imports it only from `.native` files (`scripts/check-ui-forbidden-imports.mjs` fails on any other file in `packages/ui/src` or `dist`), whose web halves run on plain CSS. An app keeps it off web by putting importers in `.native` files, and gesture handler with them, because its `reanimatedWrapper` requires reanimated in a `try`. To keep motion on web, make the base file a CSS transition or the Web Animations API and `X.native.tsx` the Reanimated half. Render no start state, so server markup and hydration agree, and skip entrances on views that mount during hydration |
