# Expo Server Guide

Reference for replicating this template's server stack — server-rendered web output, API routes, request middleware, data loaders — in another Expo Router project. Server rendering and data loaders are Expo Router alpha features behind `unstable_` flags; request middleware is stable as of SDK 58 and needs no flag (the demos still call this surface "Server Alpha"). The alpha APIs move between SDK versions, so check the pinned Expo version in `package.json` before copying.

## Source Map

| Concern | Source |
|---------|--------|
| Server output and router flags | `app.config.ts` |
| HTML document (server-rendered per request) | `app/+html.tsx` |
| SSR stylesheet flush | `client/features/app/SsrStyleFlush.tsx` |
| Not-found route (served at 404) | `app/+not-found.tsx` |
| SSR hydration guardrails | `__tests__/ssrHydration.guardrail.test.ts` |
| SSR request-derived state | `shared/ssrViewport.ts`, `shared/ssrColorScheme.ts`, `shared/ssrNavRail.ts`, `client/features/app/ssrViewportMetrics.ts` |
| Page titles and descriptions | `client/lib/pageSeo.ts`, `client/components/RouteSeo.tsx`, `client/features/app/documentHead.tsx`, `scripts/check-server-html.ts` |
| Buttons before the app's script has run | `client/lib/earlyTaps.ts` |
| Web document scrolling | `UIProvider webDocumentScroll` (`client/features/app/RootLayout.tsx`), `client/features/navigation/WebNavShell.tsx`, `webPageScroll.ts`, `client/logic/navigation/` |
| Production server (Bun) | `server.bun.ts` (entry), `server/http/createHandler.ts` (request handling) |
| Static files, compression | `server/http/staticFiles.ts`, `server/http/compression.ts`, `scripts/precompress.mjs` |
| Rate limits | `server/rateLimits.js` (buckets), `server/http/rateLimit.ts` (limiter, client address) |
| CORS policy | `server/api/shared/cors.ts` |
| Server handler tests | `server/http/__tests__/`, `server/__tests__/middleware.test.ts` |
| Request middleware | `app/+middleware.ts` |
| Pages left open across a deploy | `client/logic/staleChunk.ts`, `client/features/app/RootErrorBoundary.tsx` ([Stale Chunks After a Deploy](error-tracking.md#stale-chunks-after-a-deploy)) |
| Data loaders, demo screens, pattern data | `client/features/server-alpha/loader.ts`, `ServerAlphaDemoScreen.tsx`, `ServerAlphaExampleScreen.tsx`, `server/api/template/examples.ts` |
| Loader export-shape guardrail | `server/__tests__/loaderExportShape.test.ts` |
| Loader-backed route / param'd route (API-fetched) | `app/(main)/(demos)/server-alpha/index.tsx`, `[example].tsx` |
| API routes | `app/api/**/+api.ts` |
| Shared API helpers (CORS, errors, auth) | `server/api/shared/` |
| Database (Postgres, off without `DATABASE_URL`) | `server/db/client.ts`, `server/db/schema.ts`, `server/db/migrate.ts`, `drizzle/`, `drizzle.config.ts`, `scripts/db.ts`, `scripts/db-local.sh` |
| Operations: definitions, handlers, runtime, route | `core/` (`core/tasks/operations.ts`), `server/tasks/`, `server/ops/` (`ops.ts`, `identity.ts`, `registry.ts`, `runtime.ts`, `http.ts`, `loader.ts`), `app/api/ops/[...op]+api.ts` |
| Operations on the client | `client/lib/ops/` (`client.ts`, `mutations.ts`, `updateRequired.ts`), `client/logic/tasks/`, `client/features/tasks/`, `client/features/app/UpdateRequiredGate.tsx` |
| Push | `core/notifications/`, `server/push/server.ts`, `client/lib/push/`, `client/features/notifications/` |
| App links | `server/links/wellKnown.ts`, `app/.well-known/[...wellKnown]+api.ts` |
| Analytics | `core/analytics/events.ts`, `server/analytics/` (`server.ts`, `track.ts`, `http.ts`), `app/api/analytics/[...path]+api.ts`, `client/lib/analytics/` |
| Database suites | `test/db.ts` (harness), `server/**/__tests__/*.db.test.ts` |

Route `/server-alpha` demos four patterns: `loader-overview` (a static route's loader supplies its page data), `dynamic-loader` (a param'd route fetches its API route instead of declaring a loader), `api-route` (parsing and mutations), `middleware` (request-scoped headers only).

## Enable Server Output

```ts
web: { bundler: "metro", output: "server" },
experiments: { typedRoutes: true },
plugins: [
  [
    "expo-router",
    {
      origin: "",
      unstable_useServerRendering: true,
      unstable_useServerDataLoaders: true,
      asyncRoutes: { web: "production" },
    },
  ],
],
```

- `output: "server"` makes `expo export -p web` emit `dist/client` (static assets) plus `dist/server` (request handler, route manifest, API routes, and — with server rendering on — the SSR render module).
- `unstable_useServerRendering` renders each web route on the server per request instead of writing an HTML shell at export time.
- `app/+middleware.ts` runs without a flag as of SDK 58; `unstable_useServerMiddleware` is deprecated, warns once, and has no effect.
- `unstable_useServerDataLoaders` enables route `loader` exports and `useLoaderData`.
- `asyncRoutes: { web: "production" }` emits per-route chunks on web production exports; omitting `ios`/`android`/`default` keeps dev servers and native builds synchronous.

### Server Rendering

Export skips HTML prerendering: it emits `dist/server/_expo/server/render.js` and marks `dist/server/_expo/routes.json` with `"rendering": { "mode": "ssr", "file": "_expo/server/render.js" }` (export log: "Server rendering is enabled"). `expo-server` streams that renderer per request, so every response carries the route's real markup, its own title and its description (see [Titles And First Visits](#titles-and-first-visits)).

Expo Router 58's renderer also injects the Metro bootstrap chunks itself — preload links in the head, in-order `<script>` tags in the body, built by `createInjectedScriptAsNodes` — instead of handing the chunk list to React as racing `<script async>` tags. Order matters because a route chunk that runs before the Metro prelude has no `__d` and is refetched on demand. SDK 57 needed a local `@expo/router-server` patch for this; SDK 58 ships it, and `__tests__/ssrHydration.guardrail.test.ts` fails if a `patchedDependencies` entry for `@expo/router-server` reappears or the installed renderer loses the ordered injection.

The first render runs in Node: no DOM, no browser storage. Five constraints follow.

- **Register styles at module scope.** The framework's head snapshot (`useServerDocumentContext()` → the `<style id="react-native-stylesheet">` node) is taken before route modules load, so later-registered rules are missing and the HTML references classes with no rules — unstyled paint until hydration. It misses whenever the module cache is cold: every dev request, and the first request after a production cold start. `createThemedStyles` hoists rules to module scope. `client/features/app/SsrStyleFlush.tsx` renders last in the root layout, after the whole subtree, so `StyleSheet.getSheet()` sees every rule the page uses; it emits them as a React 19 style resource (`href` + `precedence`) and renders nothing on the client (resources dedupe by `href` outside the reconciled tree, so hydration still matches). The sheet is server-wide and only grows, so the flush caches its serialized text and rebuilds it only after a `StyleSheet.create` call — the one path that adds rules, which the flush counts on the server — so a request that registers new rules still flushes them. Call `create` through `StyleSheet`; a reference captured before the flush module loads bypasses the counter.
- **The flush doubles atomic selectors** (`hardenFlushedSheet`: `.r-x` → `.r-x.r-x`). React hoists the flushed node into the head preamble, ahead of `app/+html.tsx`, so the client sheet wins ties — required, because the flush carries classic base resets that would zero out client-only atomics. react-native-web fills the client sheet with resets at bundle boot while a route's atomics arrive only with its async chunk; two-class specificity holds the flushed atomics across that gap. Classic `.css-*` resets, element rules, group markers, and keyframes stay single-class so client atomics beat them.
- **`app/+html.tsx` filters the snapshot.** It drops the framework's `<style id="react-native-stylesheet">` node from `headNodes` and renders exactly one empty element with that id for react-native-web to adopt as its client sheet. Head order: filtered nodes, anchor, scripts. Both sheets are single-class, so keeping the snapshot would let its resets win over later atomics.
- **Take first-render state off the request.** `shared/ssrViewport.ts` derives a viewport width from a `mrmeg-vw` cookie, then a User-Agent heuristic, then a desktop default (without it react-native-web lays out at width 0). `shared/ssrColorScheme.ts` reads a `color-scheme` cookie (`light` | `dark`, the *resolved* scheme — never `system`, which the server could not resolve) that the `+html.tsx` pre-boot script and `client/features/app/colorSchemeCookie.ts` write; the root layout hands it to the kit as `<InitialSchemeProvider scheme>` so `useTheme()` paints that scheme until the persisted preference loads, on the server and in the hydrating client alike. `shared/ssrNavRail.ts` reads a `nav-rail-collapsed` cookie (only `"1"` collapses) that `client/features/navigation/WebNavShell.tsx` writes from the desktop rail's sidebar toggle; it is the preference's only store, so there is nothing to reconcile after mount. All three live in `shared/` because the server render and the browser's first render both run them. The app uses each module's ambient form, which reads `expo-server`'s request scope (`detectSsrViewportFromRequestScope`): the values land in the root layout (`SafeAreaProvider`'s `initialMetrics`), and layouts cannot export loaders. The viewport and scheme modules also have a request form for loaders (`detectSsrViewportWidth`, `detectColorScheme`). `requestHeaders()` throws with no active scope, so every module try/catches to its default (desktop, light, expanded). Never cache the viewport in module scope — concurrent requests at different widths would overwrite it. The viewport and scheme cookies mirror client state, not sources of truth: `client/features/app/ssrViewportMetrics.ts` re-derives the same values from the same bytes so hydration matches.
- **Dev SSR shares one React copy.** Expo externalizes `react` and `react-dom` in `node`/`react-server` dev bundles, so `metro.config.js` skips its dedupe rewrite for those packages there; rewriting them would bundle a second React and give externalized packages a null hooks dispatcher.

**`useId` diverges between server and client.** The server renders the app inside `app/+html.tsx` (`<html>` → `<head>` / `<body>` fork → `#root`), while the client hydrates `#root` alone. React derives `useId()` from the component tree's path, so every id differs between the two renders — both sides produce hydration-style `_R_…` ids, just different ones. Three rules follow. First, the kit emits no ids of its own on the server where the page can do without them: `Item`, `Checkbox` and `RadioGroup` add `id` / `aria-labelledby` pairs only after `useHydrated()` (`@mrmeg/expo-ui/hooks`) turns true; do the same for any id you write into the DOM. Second, third-party components that emit ids on both sides — the Radix engines behind `@rn-primitives` (`Select`, `DropdownMenu`, `Popover`, …) — cannot be deferred from outside. Rendered on a server route they log "A tree hydrated but some attributes of the server rendered HTML didn't match the client properties" in development (the `radix-_R_…-trigger` / `aria-controls` pair). React keeps the server attributes, so the initial trigger/panel pairing stays consistent, but a panel mounted later on the client gets a client id and the trigger's `aria-controls` goes stale. The template's mitigation is to render the showcase cluster client-only: `client/showcase/lazyGallery.tsx` shows each shell's fallback on the server and through the hydration pass and mounts the lazy chunk afterwards, so gallery HTML carries no Radix ids (`client/showcase/__tests__/lazyGallery.test.tsx`). Put a Radix-backed subtree on a server-rendered screen behind the kit's `<Hydrated fallback>` (`@mrmeg/expo-ui/components`, built on `useHydrated()`) with a fallback that holds its height. Third, a pair that has to be in the server HTML: `Tabs`, `Accordion` and `Collapsible` (expo-ui 0.48.0 and later) write the kit's own ids over Radix's on each trigger and panel, through `useLinkedId` (`packages/ui/src/hooks/useLinkedId.ts`): the id on the server, nothing through the hydration pass (with `suppressHydrationWarning`, so React keeps the server's attributes without a log), and the client's id from the first client render, which reaches the trigger and the panel in one commit. The ids match in the server HTML (where the panel's `aria-labelledby` names its trigger), after hydration and when a panel mounts later. `aria-controls` follows the panel element, not the open state: a panel tells its root it is in the document from a layout effect (`useLinkRegistry` in the same file), so the server HTML and a first client render carry no `aria-controls`, and a selected tab or open item whose content is not rendered yet never names a missing element. A caller's own `id`, `aria-controls` or `aria-labelledby` wins, and the other half's link names the id that is really on the element. `Tabs` and `Collapsible` log nothing. `Accordion` still logs the mismatch in development, for the hidden Radix button `@rn-primitives/accordion` renders beside each visible trigger: its `id` and `aria-controls` are Radix's and out of the kit's reach in the server HTML (it is `aria-hidden` and out of the tab order, and its id is no longer the visible trigger's), and the kit removes both once the trigger has mounted (`packages/ui/src/components/__tests__/linkedIds.web.test.tsx` renders all three below a fork and hydrates them without it, as Expo Router does). A separate, dev-only symptom is unrelated to ids and has been seen once, not on demand (09-28, Expo 58.0.0-preview.2, expo-router 58.0.3). The first server render of a route with a `has-seen-onboarding=1` cookie (the web build then showed onboarding to a request without it, and no longer does), after the same dev server had rendered `/` several times without cookies (the onboarding variant, which mounts no `TextInput`), hydrated `ExploreScreen`'s search field against markup that lacked the kit `TextInput`'s Input Container `<div>` (`packages/ui/src/components/TextInput.tsx`, `WebTextInput`, `styles.wrapper`): React found the `<input>` where the client renders that wrapper and logged "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client." Both sides rendered `ExploreScreen` for the URL (the web tabs layout shows the Explore tab while a `(demos)` route's lazy gallery chunk is pending, see `client/showcase/lazyGallery.tsx`), so the difference is inside `TextInput`'s first server render, and a warm render of the same URL a minute later carried the wrapper. The cold-transform-cache theory is ruled out: `expo start --clear` with and without cookies (light and dark), a fresh dev-server process on a warm cache, and the same routes warm all rendered byte-identical HTML on the first and second request with no hydration message. To probe it again: start a cold web-only Metro, load a cookie-less route first, then a cookied route that renders a kit `TextInput`, save the document response of the first and second request and diff them, and read the Metro log (its `Web ERROR` forwarding) for "Hydration failed": Playwright's browser `console` listener never saw the message. Production exports render from a warm module graph and were clean (#136).

The framework fix is Expo Router's: hydrate the same root the server rendered (React's recommendation for `<html>`-rooted streams is `hydrateRoot(document, <Html/>)`), or render the same wrapper tree above `#root` on both sides. Issue draft for `expo/expo`, ready to file:

```text
Title: [router] SSR (unstable_useServerRendering): useId() values differ between server HTML and client hydration

Environment: expo-router 58 (SDK 58 preview), web.output "server", unstable_useServerRendering true, React 19.2, react-native-web.

Repro: any route that renders a component using React.useId() on both sides
(e.g. @radix-ui/react-tabs via @rn-primitives/tabs). Load the route with the
DevTools console open.

Expected: the ids in the server HTML match the ids React computes while
hydrating, so no hydration warning.

Actual: every useId() differs, e.g. server id="radix-_R_b8qndedbm6mp_-trigger-day"
vs client "radix-_R_2q6lrbjathll_-trigger-day"; React logs "A tree hydrated but
some attributes of the server rendered HTML didn't match the client properties"
for each id/aria-controls attribute. Both ids are hydration-style (_R_), so
this is not a client-only render: the server component tree above #root
(app/+html.tsx: <html> → <head>/<body> → #root) is not the tree the client
hydrates (#root alone), and useId encodes the tree path.

Suggested fix: hydrate the same root the server streamed (hydrateRoot(document,
…) with +html.tsx as a React component on the client), or wrap the client root
in the same component structure the server uses above #root.

Probe: fetch the route's HTML and collect [id^="radix-"], then load the page
in a browser and compare document.querySelectorAll('[id^="radix-"]').
```

Two route-level rules follow. `expo-server` answers every unmatched `GET` with `+not-found` at status 404, so `app/+not-found.tsx` must render a real page — `ErrorScreen` from `client/templates/error/Screen.tsx`, `variant="not-found"`, "Go home" action — not a redirect; a 404 body that bounces to `/` reads as a soft redirect to crawlers. And each web path must map to exactly one route file: the server-side matcher keeps "previous segments" in a process-wide store, so two files matching one path flip between requests. Platform variants like `_layout.web.tsx` are fine.

### Titles And First Visits

A crawler or a link preview sends no cookies and may never run JavaScript, so what it learns about a page is what the first response says. Four rules keep that right.

- **A page's title and description are in the server's HTML.** They live in one table, `client/lib/pageSeo.ts`. Every page file in `app/` declares `export const generateMetadata = routeMetadata;`, which Expo Router runs per request, and `app/+html.tsx` renders its own default title only for a page without one. Declare it, do not re-export it: Expo's Babel plugin strips only a declaration from the browser bundle. Gallery pages take their entries from the registries; any other new page needs one, and `client/lib/__tests__/pageSeo.test.ts` fails until it has it. An app's own tabs and pages start with a plain description made from its name ("Orders in Acme."); write better ones in `OWN_DESCRIPTIONS` there.
- **`<Head>` works in the browser only.** Nothing inside it reaches the server's HTML. `RouteSeo` in the root layout uses it to keep the tab's title on the current page from the same table, and a screen renders `<Seo>` (`client/components/Seo.tsx`) only for what is known after the page loads: a translated title, a fetched name. `prepareHeadNodes` (`client/features/app/documentHead.tsx`) marks the server's tags `data-rh`, so `<Head>` replaces them instead of adding a second set.
- **A page has one `<h1>`, its title.** The stack header renders it. Where the web shell hides that header (the tabs, and the gallery indexes beside the sidebar), the screen puts a `PageHeading` (`client/features/navigation/PageHeading.tsx`) at the top of its column. Headings below it take `headingProps(2)` (`client/lib/headingProps.ts`): react-native-web renders `accessibilityRole="header"` with no level as another `<h1>`. A screen or block meant to be copied sets `aria-level` itself on web, so it needs no import from the app.
- **Nothing covers a page on a first visit.** Onboarding shows in the iOS and Android apps only. A web screen that depends on "has this visitor been here" (onboarding, a consent wall, a splash) renders in place of every page for a crawler, because each of its requests is a first visit. If the web app needs one, give it its own route or lay it over the page's content.

`bun run build && bun run server-html` checks the result: it reads every route from `dist/server` as a crawler, with no cookies, and fails for a page with no title or description, two of either, a title another page has, or onboarding in its place. It also fails when a route declares a `loader` the build left out, and when `/` or a tab sends a phone none of its own words ([below](#first-words-and-early-taps)). CI's bundle-size job runs it. The template sets no canonical link, because it does not know its own address; add `alternates: { canonical }` in `routeMetadata` once your site has one.

## First Words and Early Taps

On an old phone with a slow connection (1.6 Mbps, processor slowed 4x) the server's HTML is on screen after about 0.4 s, and its buttons work after about 3 s. Both halves are handled for every screen:

- **Words come from the server.** Render a page's heading and first sentence in the first pass. A `Hydrated` or `Suspense` around the whole page, a spinner while data loads, or text set in `useEffect` leaves the page blank for those 3 s. Data the first sentence needs belongs in a [loader](#data-loaders). `bun run server-html` fails for `/` or a tab that sends only its title.
- **A link works at once**, because the browser follows an `<a href>` itself. So navigate with `<Link>`, not with `router.push` in an `onPress`.
- **A button looks switched off until it works.** `client/lib/earlyTaps.ts` fades it after 0.4 s, or at the first tap that comes too early. That tap is not carried out later: in HTML "Pay", "Delete" and "Open menu" are the same `<button>`, so no general rule could tell which ones are safe to press seconds later.
- **A control that only opens something or navigates** can keep its early tap: `<Button {...keepsEarlyTap} onPress={openFilters} />`. It is carried out once, when the button works, unless the person did anything else in between or the button moved, changed or was switched off. The menu button and the web back button do this. Never put it on a control that pays, deletes, sends or saves.
- **A field takes no tap until it works.** React may draw it again as the page starts, and text typed before that would vanish.
- **A page behind sign-in sends the form's words too.** `AuthGate` reads the `signed-in` cookie (`shared/ssrSession.ts`), which holds one bit about the last visit. Without it the server draws the sign-in screen; with it, a spinner until the session is read. `entry.web.js` loads the form's chunk before the app starts on such a page, or the form would flash to a spinner and lose a typed email. The cookie is a hint for drawing only: never use it to allow a request or to send private data.

## Web Document Scrolling

On web the browser scrolls the page itself, not a `ScrollView` inside a viewport-high box. Mobile browsers collapse their toolbars only when the document's own scroller moves, so with a `ScrollView` per screen the Safari and Chrome bars never get out of the way. Native is unchanged: the same screens render a `ScrollView` there.

| Part | Source | What it does |
|---|---|---|
| Opt-in | `<UIProvider webDocumentScroll>` in `client/features/app/RootLayout.tsx` | Off by default in `@mrmeg/expo-ui`. Adds one stylesheet to the head (a React 19 style resource, so it is in the server HTML and hydration has nothing to compare) and tells the kit through `useWebDocumentScroll()`. |
| Pages | `Screen scroll` (`@mrmeg/expo-ui/components/Screen`) | Under the opt-in renders two Views (frame and content, the boxes a `ScrollView` has) marked `data-document-scroll-page`, with no scroll view. Every template screen whose root scrolled is a `Screen scroll` now. |
| Overlays | kit `Dialog`, `AlertDialog`, `Drawer`, `MediaViewer`, notifications; `UpdateRequiredGate` | Cover the viewport with `position: fixed` wherever the page is scrolled; the overlay `Drawer`, `MediaViewer` and the update gate lock the page while open (the Radix dialogs, menus and the web `BottomSheet` lock it themselves). The lock writes only to `<html>` (`overflow: hidden`, a right padding as wide as the scrollbar it hides, so nothing shifts sideways on desktop, and `data-document-scroll-locked`, under which the kit's stylesheet keeps `<body>` `overflow: visible`: a Radix lock on top would otherwise make body a scroll container and every sticky bar would stick to the document's top); the other lockers write to `<body>`, so any of them can open and close in any order without restoring each other's styles (see Limits for the scrollbar width). The kit's overlays and the docked rail wrap their content in `WebDocumentScrollOff`: a `Screen scroll` inside keeps its own `ScrollView`. |
| Chrome | `client/features/navigation/WebNavShell.tsx` | The top bar and each stack header are `position: sticky`; the desktop rail is sticky at `100dvh`. A header is found from a hidden marker the web stack's `screenLayout` (`webStackScreenLayout`) puts at the top of each screen whose header shows and is not `headerTransparent`; `webNavShell.structure.test.ts` fails if an expo-router upgrade changes the stack structure that relies on. At phone width the top bar and the header under it slide away while the page scrolls down and return on any scroll up, always shown near the top, while the drawer is open, and while keyboard focus is inside them (CSS `:has(:focus-visible)` on the top bar and on each header, with no slide, because Chromium scrolls a focused control into view before any script hears of it; never a `:has()` on the shell, which holds the whole app and would restyle all of it on every DOM change), with no animation under `prefers-reduced-motion`. |
| Offsets | `client/features/navigation/webPageScroll.ts`, `client/logic/navigation/pageScroll.ts` (with `scrollMemory.ts`, `topBarAutoHide.ts`) | Every screen shares the one document offset, so each focused route's offset is remembered as the page scrolls. A pushed screen starts at the top, and so does a new path under the same route key (two params of one dynamic route); back (and forward after back) puts the page where that screen was left, before it paints. A `popstate` counts as a history traversal only when it names a path other than the one shown: the app's own `router.back()` changes the screen first and its `popstate` arrives after. While a restore follows a screen that is still growing, and while an overlay locks or pins the page, scroll events are neither recorded nor allowed to move the top bar. The browser's own restoration is off. The top bar's state is an attribute on `<html>` (`data-web-top-bar="hidden"`) set from a passive scroll listener, never React state. The decisions are pure functions and a controller in `client/logic/navigation/pageScroll.ts`, tested against a fake page. |

**How the focused screen joins the page.** React Navigation's web stack gives every screen an absolutely positioned full-size box and hides the unfocused ones with `display: none` + `inert`; an absolute box adds nothing to the page's height. The kit stylesheet undoes the `html`, `body`, `#root` `height: 100%` and `body { overflow: hidden }` that `ScrollViewStyleReset` (`app/+html.tsx`) sets, keeps `#root` at least `100dvh` tall so a short page still fills the window, and puts every element that contains a page back in normal flow: `#root div:has([data-document-scroll-page]) { position: relative }`. Hidden screens stay `display: none`, so they add no height and keep their scroll state in memory; a screen with no page marker keeps its viewport box. No navigator is forked or patched, and every rule keys on an attribute or `testID` the app sets, never on react-native-web's generated class names. Rejected: patching the stack view (a patch per Expo upgrade, and `patch-package` is not used here); a scroll proxy that keeps the inner `ScrollView` and fakes the toolbar (the browser decides from its root scroller); one model for phones only (the sticky rail makes the same model work at every width, so there is one to test).

**Screens that keep scrolling inside.** A screen whose main scroller is a virtualized list keeps it: the Media tab (`MediaGrid`) and the list, search, card-grid, notifications and chat templates (`FlatList` / `SectionList`). So do the auth form screens (`AuthFormCard`), the form template's wizard (its step buttons are pinned under the scroller), and the onboarding pager. On those screens the browser toolbar stays out, as before. The detail-hero template is a page on web without its native parallax, which needs a scroll view of its own; its title bar is `position: sticky`.

**Adopt it in another app.**

1. Pass `webDocumentScroll` to `UIProvider` at the root, the same value on server and client. Keep `ScrollViewStyleReset` in `+html.tsx`; the stylesheet overrides it.
2. Make each screen root that scrolls a `<Screen edges={…} scroll>`; `scrollComponent` keeps a custom scroller (`KeyboardAwareScrollView`) on native and `scrollProps` its props. On web `onScroll`, `refreshControl` and scroll refs do not apply to a page: listen on `window`.
3. Make persistent chrome sticky with a style resource keyed on `testID`s: a top bar `position: sticky; top: 0`, a side rail `position: sticky; top: 0; align-self: flex-start; height: 100dvh`, stack headers sticky (`getWebNavShellCss()` is the template's set).
4. Copy `webPageScroll.ts` and `client/logic/navigation/` and call `useWebPageScroll()` from a component inside the navigator (the template's nav shell), with `autoHideTopBar: false` when there is no top bar to hide.
5. Give your own overlays `webFixedFill` (`@mrmeg/expo-ui/lib`) instead of `StyleSheet.absoluteFill` when they portal to the body, `useWebDocumentScrollLock(open)` when they are modal, and wrap their content in `WebDocumentScrollOff` (`@mrmeg/expo-ui/state`) when it can hold a `Screen scroll`. A fixed or absolute layer that contains a page is otherwise pulled back into normal flow by the page rule.
6. Check it in a browser against the production build: `window.scrollY` moves, no element inside `#root` has a `scrollTop`, back restores the offset, and on a phone the toolbar collapses.

**Limits.**

- The floor is Safari and iOS 16 (Chrome 105, Firefox 121): `overflow-x: clip` on the page needs Safari 16, and before iOS 16 `overflow: hidden` on the root does not stop touch scrolling, so the page lock would not hold. `:has()` needs Safari 15.4. Older browsers were not tested.
- A reload opens at the top: `history.scrollRestoration` is `"manual"`, and only in-app navigation and history traversal restore an offset.
- Transparent modal routes (`presentation: "transparentModal"` or `"containedTransparentModal"`) are not supported as pages: the web stack keeps the screen underneath displayed, so the two pages would stack vertically, and a modal's `absoluteFill` would span the whole document. The template has none. For one, keep its screen out of the page (a plain `Screen` or a `WebDocumentScrollOff` around its content) and give its layer `webFixedFill`.
- A `headerTransparent` header is left as the stack draws it (floating over the content), so it does not stick; neither does a header in a stack without `webStackScreenLayout`.
- Safari on iPhone (seen on iOS 27.2) tints the status-bar and toolbar areas from the outermost fixed element at the window's edge, reading its background colour when that element appears. The kit's `Dialog`, `AlertDialog` and overlay `Drawer` carry their dim on that element, so the bars dim with them. `MediaViewer` does not: its outermost fixed element is react-native-web's `Modal` container, which is transparent and takes no style, so on iPhone the bars around the black viewer showed grey, not black. The update-required cover is the same, but its bars match it anyway, since both are the page's background colour. Under the shell's sticky top bar the status-bar strip does not dim under the `Dialog` or the `Drawer` (seen on iOS 27.2); the toolbar area does.
- With classic scrollbars, when a Radix dialog and a kit overlay (Drawer, MediaViewer) are open together and whichever opened first closes first, the page widens by the scrollbar's width until the other closes: the lock that opened second measured no scrollbar to make up for. Closing the top one first (the usual order) shifts nothing.
- Screens that keep an inner scroller keep the toolbar out. A page's `ScrollView`-only props (`onScroll`, `refreshControl`, `stickyHeaderIndices`, `scrollTo` refs) do nothing on web; nested horizontal scrollers inside a page still scroll on their own. Anything that must cover the window from inside the page needs `position: fixed`, not `absolute`. While the web `BottomSheet` is open, `@expo/ui` pins the body, so `window.scrollY` reads 0 until it closes and then returns to the offset; nothing is recorded meanwhile.

## Serve The Build

| Command | Runs |
|---------|------|
| `bun run web` | `expo start --web` — dev server renders routes and runs loaders, middleware, and API routes in place |
| `bun run build` | `expo export -p web --output-dir dist` with an 8 GB Node heap and tree shaking, then `scripts/precompress.mjs dist/client` |
| `bun run build-web` | The same with `--dump-sourcemap` (what `bun run analyze` uses) |
| `bun run start` | `bun ./server.bun.ts`, the production entry; Bun loads `.env` itself |
| `bun run serve:ssr` | `expo serve` — local preview of `dist/` without the Bun entry's layers |

`server.bun.ts` is a thin entry: it builds `createHandler` (`server/http/createHandler.ts`) around `createRequestHandler({ build: "dist/server" })` from `expo-server/adapter/bun` and `dist/client`, and hands it to `Bun.serve`. `createHandler(options)` returns a plain `fetch` handler with no side effects at import, so `server/http/__tests__/` drives it against a fixture export and a fake Expo handler. Per request it:

1. Answers `OPTIONS` itself — a CORS preflight for `/api` paths, a bare 204 elsewhere.
2. Runs `/api` requests through the rate limiters.
3. Serves `GET`/`HEAD` for files in `dist/client`, then the FFmpeg worker (`server/ffmpegWorker.js`, one-hour cache: its URL carries no hash). Any other `GET`/`HEAD` miss under `/_expo/static/` or `/assets/` — a stale chunk URL after a deploy — gets a bare, uncompressed `404 Not Found` with `Cache-Control: no-store` (so a CDN cannot cache a miss during a rollover), not the app's 404 page.
4. Hands everything else to Expo Server — SSR HTML, loaders, API routes, the 404 page — and stream-compresses the response when worthwhile. Loader requests lose a `.web`/`.native` suffix first so platform-specific loader files resolve. Every request it hands over carries the client address it resolved (the one the rate limiters key on) in `X-Template-Client-Address`, after it deletes any copy the client sent (`server/http/clientAddress.ts`).
5. Adds security headers to every response (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Request-ID`, and HSTS when `NODE_ENV=production`), the CORS policy to `/api` responses, and writes one access-log line.

| Env | Default | Effect |
|-----|---------|--------|
| `PORT` | `3000` | Listen port |
| `ALLOWED_ORIGINS` | `http://localhost:8081,http://localhost:3000` | CORS allowlist, comma-separated |
| `TRUST_PROXY` | unset (trust none) | Reverse-proxy hops whose `X-Forwarded-For` entries are trusted |
| `NODE_ENV` | — | `production` adds HSTS |

### CORS

One policy, in `server/api/shared/cors.ts`, behind every CORS header the app sends: API routes spread `getCorsHeaders` / `getPreflightHeaders` into their responses, `app/+middleware.ts` applies `applyCorsHeaders` to every `/api` response in every runtime (the dev server, `expo serve`, this server), and `createHandler` answers preflights with `preflightResponse` and applies the policy to the `/api` responses it writes itself — a 429 or 500 without it would read as a CORS failure in the browser.

| Rule | Policy |
|------|--------|
| Scope | `/api` and below. Pages, loaders, and static files are fetched from the page's own origin and get no CORS headers |
| Origins | Exact match against `ALLOWED_ORIGINS` (entries normalized to `scheme://host[:port]`); unset or blank falls back to the local dev origins. No wildcard |
| Credentials | Never — routes authenticate with `Authorization: Bearer`, not cookies, so `Access-Control-Allow-Credentials` is not sent |
| Methods | `GET, POST, DELETE, OPTIONS`, the methods `app/api` routes export. `server/api/shared/__tests__/cors.test.ts` fails when a route exports one the list lacks |
| Request headers | `Content-Type, Authorization` (what `client/lib/api/authenticatedFetch.ts` sends), plus `sentry-trace, baggage` (Sentry browser tracing) and `Idempotency-Key, X-App-Version, X-App-Platform` (the operations client, `client/lib/ops/client.ts`) |
| Exposed headers | `Access-Control-Expose-Headers: Idempotent-Replayed, Retry-After` on every API response to an allowed origin, so a cross-origin web client can read a replayed write (`/api/ops`) and a rate limit's wait |
| Preflight | 204 with `Access-Control-Max-Age: 86400`; methods and headers are advertised to allowed origins only |
| `Vary` | `Origin` on every API response, with or without an `Origin` header; merged with a route's own entries |
| Cross-origin writes | Expo Server (58.1+, `checkOrigin`, on by default) answers 403 before the middleware, with no CORS headers, to a `POST`/`PUT`/`DELETE` from another origin that has no `Content-Type` or a form one (`multipart/form-data`, `application/x-www-form-urlencoded`, `text/plain`), allowlisted or not. Send `Content-Type: application/json` from an allowlisted web origin, even with no body. Same-origin pages, native apps, and webhooks (no `Origin`) are unaffected |

### Rate Limits

- Buckets come from `server/rateLimits.js`: general 500/15 min (all `/api` but analytics), analytics 1000/15 min (`/api/analytics`, instead of the general one, so trackers and the app's own requests cannot use up each other's), media signer 60/min (`/api/media/getUploadUrl`), strict 10/min (both billing session routes; the Stripe webhook is excluded, since it bursts retries faster and its signature check gates abuse). The other limiters stack with the general one. `/api/ops/*` is in the general bucket only: one route serves every operation, so a path cannot tell them apart, and a per-operation limit is the definition's `rateLimit` (see [Operations](#operations)), counted per user or per client address; `server/__tests__/rateLimits.test.js` fails when a scoped path names `/api/ops`. The address for `per: "ip"` is the one this server resolved and set in `X-Template-Client-Address`; the `/api/ops` route trusts that header only in a process `createHandler` built (it marks the process), so under `expo start` or `expo serve`, where nothing strips a client's copy, there is no address and `per: "ip"` counts nothing. `server/__tests__/rateLimits.test.js` fails when a listed path names no route under `app/api`, since dead entries read like protection.
- Buckets are keyed by client address: the direct peer by default, because any client can send `X-Forwarded-For`. Behind a reverse proxy, set `TRUST_PROXY` to the number of proxies in front that append to `X-Forwarded-For` — `1` for a single load balancer (`true` means 1); the client is the entry that many places from the right, and entries further left are ignored. Leave it unset without a proxy, or every client could pick its own bucket; set it behind one, or every user shares the proxy's bucket. An invalid value logs a warning at startup and trusts none.
- Memory is bounded: each limiter keeps at most `MAX_BUCKETS_PER_LIMITER` buckets (50,000, about 150 bytes each), sweeps expired ones as new ones are created, and evicts the oldest at the cap, restarting that client's count.
- A limited request gets 429 `{ "error": … }` with `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` (seconds until the window resets), and `Retry-After`.
- Counts live in this process. Several instances each count on their own; put a shared limiter in front when that matters.

### Compression

Nothing compresses on the event loop.

- **Build time.** `scripts/precompress.mjs` writes a brotli (`.br`, quality 11) and a gzip (`.gz`, level 9) sibling next to each compressible file of 1 KB or more under `dist/client/_expo/static` and `dist/client/assets` — the content-hashed directories, where a sibling can never go stale. Source maps and already-compressed formats are skipped; a sibling that would not be smaller is not written.
- **Hashed static files** are answered from the sibling `Accept-Encoding` picks (q-values honored, brotli preferred on a tie), with `Content-Encoding`, the sibling's `Content-Length`, and `Vary: Accept-Encoding`; a client that accepts neither gets the file as is.
- **Runtime fallback** for compressible files without a sibling (unhashed files, an export that skipped the script): async brotli quality 5 or gzip level 6 on the thread pool, once per file, kept in a 32 MiB LRU. A file over 8 MiB, or a request arriving while two compressions are already running, is served uncompressed rather than queued.
- **Dynamic responses** — SSR HTML, loader and API JSON, the 404 page — are compressed as a stream when the client accepts it, the type is compressible, and the body is at least 1 KB. A body of unknown length is read ahead only until 1 KB has arrived, it ends, or the upstream pauses, so a small JSON answer goes out as is with an exact `Content-Length`. The compressor flushes whenever the upstream pauses, so a streamed render still reaches the browser progressively. Responses that already carry `Content-Encoding`, or `Cache-Control: no-transform`, pass through untouched. A response the client abandons, or whose upstream fails mid-stream, destroys its compressor (Bun does not cancel a `TransformStream`'s transformer, so `zlibWebStream` in `server/http/compression.ts` tears it down itself).

## API Routes

Route files live at `app/api/**/<name>+api.ts` and export HTTP-method handlers. Keep them thin — parsing, validation, and domain logic live in `server/` modules. Canonical shape (`app/api/template/status+api.ts`):

```ts
import { getCorsHeaders, getPreflightHeaders } from "@/server/api/shared/cors";
import { getTemplateServerStatus } from "@/server/api/template/status";

export function OPTIONS(request: Request) {
  return new Response(null, { status: 200, headers: getPreflightHeaders(request) });
}

export function GET(request: Request) {
  return Response.json(getTemplateServerStatus(request), {
    headers: { "Cache-Control": "no-store", ...getCorsHeaders(request) },
  });
}
```

Shared helpers under `server/api/shared/`:

| Helper | Purpose |
|--------|---------|
| `cors.ts` | The CORS policy (see [CORS](#cors)): `getCorsHeaders(request)`, `getPreflightHeaders(request)`, `applyCorsHeaders(request, headers)`, `preflightResponse(request)`, `isCorsPath(pathname)`; plus `sanitizeErrorDetails` (production error redaction) |
| `errors.ts` | `jsonErrorResponse`, `unauthorizedResponse`, `forbiddenResponse`, `badRequestResponse` — typed `{ code, message }` bodies with CORS applied |
| `auth.ts` | `requireAuthenticatedUser(request)` returns `{ ok: true, user } \| { ok: false, response }`; fails closed with 401 when no verifier is bootstrapped |
| `authBootstrap.ts`, `cognitoTokenVerifier.ts`, `clerkTokenVerifier.ts` | `ensureAuthBootstrapped` registers a process-wide token verifier at startup; tests reset with `setTokenVerifier(null)` / `resetAuthBootstrap()` |

Optional features must fail closed: missing env returns a typed disabled response (the media routes' `503 media-disabled`), never a crash.

### Route Consolidation (Bundle Size)

`expo export` emits every `+api.ts` file as its own **self-contained server bundle**, so sibling routes duplicate every shared dependency. Group siblings sharing heavy dependencies behind one dynamic-segment route file; the public URLs do not change. In `dist/server/_expo/functions/`, `api/media/[action]+api.js` is one 260 KB bundle for four actions, `api/billing/[action]+api.js` one 512 KB bundle for three.

```
app/api/media/[action]+api.ts      → /api/media/list, /api/media/getUploadUrl,
                                      /api/media/getSignedUrls, /api/media/delete
app/api/billing/[action]+api.ts    → /api/billing/summary, /api/billing/checkout-session,
                                      /api/billing/portal-session
app/api/billing/webhook+api.ts     → /api/billing/webhook (static — see below)
```

Dispatcher shape (`app/api/media/[action]+api.ts`): map each action to its per-method handlers, return a typed `404 not-found` for unknown actions and `405 method-not-allowed` for a known action with the wrong method — what the router would have returned for separate files.

```ts
const routes: Record<string, Partial<Record<Method, RouteHandler>>> = {
  list: { GET: mediaHandlers.list },
  getUploadUrl: { POST: mediaHandlers.getUploadUrl },
  getSignedUrls: { POST: mediaHandlers.getSignedUrls },
  delete: { DELETE: mediaHandlers.deleteOne, POST: mediaHandlers.deleteMany },
};

export function GET(request: Request, params: { action: string }) {
  return dispatch("GET", request, params);
}
```

- Consolidate routes sharing a feature prefix, auth model, and heavy dependencies. Keep handler bodies in `server/` modules (`server/media/handlers.ts`, `server/api/billing/handlers.ts`) so the route file stays a thin dispatcher.
- Keep a route **separate** when its auth model differs. The Stripe webhook stays in static `webhook+api.ts` (signature over the raw body, no user token); Expo Router matches static routes before dynamic siblings, so it wins over `[action]+api.ts`.
- Tiny routes with no shared heavy deps (the `app/api/template/*` demos) aren't worth consolidating.
- Don't fake sub-routes by dispatching on request body or query params — you lose per-endpoint status semantics and rate-limit/path alignment for no size win over a dynamic segment.

File-name → URL mapping:

| File | Matches |
|------|---------|
| `api/<feature>/index+api.ts` | `/api/<feature>` only — the folder URL itself, never sub-paths |
| `api/<feature>/[action]+api.ts` | `/api/<feature>/<one-segment>`; param arrives as `params.action` |
| `api/<feature>/<name>+api.ts` | `/api/<feature>/<name>` — static, wins over a dynamic sibling |

All three can coexist in one folder (`index` for the collection, `[id]`/`[action]` for items, static files for exceptions). Each file is still its own bundle — an `index+api.ts` beside action files adds one rather than consolidating, so the size win comes only from routes sharing a file.

## Database

Postgres, off without env like auth, billing and media. `server/db/client.ts` builds the postgres.js pool and the Drizzle instance from `DATABASE_URL` on first use and keeps them on `globalThis` (each route and loader is its own bundle, and one process should hold one pool); with the variable unset or blank `getDatabase()` returns null and nothing connects, so importing it never throws. `DATABASE_POOL_MAX` caps the pool (default 10).

**One schema, one login role.** On a shared Postgres (the apps-db) each app gets one schema and one login role whose `search_path` is that schema, and nothing else. Everything here follows the connection's `search_path`: the tables in `server/db/schema.ts` are unqualified, `bun run db:migrate` keeps its journal (`__drizzle_migrations`, drizzle-kit's format) in `current_schema()` instead of drizzle-kit's separate `drizzle` schema, which would need CREATE on the whole database, and `bun run db:install` creates the `ops_*` and `analytics_*` tables there too. Give the role CREATE and USAGE on its schema, and no more.

| Command | Does |
|---|---|
| `bun run db:local` | A scratch cluster (`initdb` + `pg_ctl` from Homebrew, no Docker) in the ignored `.pg/`, on `127.0.0.1:54481` with no Unix socket; prints `DATABASE_URL` (database `template`) and `TEMPLATE_TEST_DATABASE_URL` (`template_test`). `down`, `status`, `destroy`, `url`, `test-url` |
| `bunx drizzle-kit generate --name <change>` | A migration under `drizzle/` from `server/db/schema.ts` (`drizzle.config.ts`); needs no database |
| `bun run db:migrate` | Apply pending migrations in one transaction under an advisory lock (`server/db/migrate.ts`) |
| `bun run db:install` | Create or upgrade the tables of `@mrmeg/ops`, `@mrmeg/expo-platform` and `@mrmeg/expo-analytics` (each package's `install()`); idempotent, safe on every deploy |

Nothing migrates or installs on boot: run both on deploy, before the new server takes traffic. The database suites (`*.db.test.ts`, harness `test/db.ts`) run against `TEMPLATE_TEST_DATABASE_URL`, each in a throwaway schema it migrates and installs; they skip without it, fail without it under `REQUIRE_TEST_DB=1` (CI), and refuse a non-loopback host or a database name without `test`.

## Operations

Every server function the app adds is an operation (`@mrmeg/ops`, [`packages/ops/README.md`](../packages/ops/README.md)): declared once as an operation definition in `core/`, implemented once in `server/`, and reached by every caller through the same checks — the app through `/api/ops`, a web loader in-process, an assistant through the tool list. The Tasks demo (`/tasks`) is the worked example.

| Layer | Holds | Here |
|---|---|---|
| `core/` | Definitions and pure rules; imports only zod, the `@mrmeg/ops` root, `@mrmeg/expo-platform/push` (`corePackages`) and `core/` by relative path, so an Exact app can depend on it by path (`@template/core`) | `core/tasks/operations.ts`, `core/index.ts` (the registry the snapshot reads) |
| `server/` | Handlers (`implement`), the runtime, the database | `server/tasks/`, `server/ops/`, `server/db/` |
| `client/logic/` | Framework-free client code | `client/logic/tasks/board.ts`: draft validation from `tasks.create`'s input schema, the optimistic patch for complete and reopen, which state the screen shows |
| `client/`, `app/` | Views and bindings; `server/` for types only | `client/features/tasks/`, `client/lib/ops/`, `app/(main)/(demos)/tasks.tsx` |

`opsLint()` holds the layers: `bun run lint:layers` (a verify gate) runs them alone over all of `app/`, `client/`, `core/` and `server/` (`eslint.layers.config.mjs`, inline disables ignored), and `bun run lint` runs them with the app's other rules over `app/`, `core/`, `client/logic/` and `server/` (`eslint.config.mjs`). A web loader module (`loader.ts`, `*.loader.ts`) is the one `client/` or `app/` file that may import `server/`. In this monorepo `@mrmeg/ops` has no `dist`, so both configs load `packages/ops/src/eslint` as TypeScript when `@mrmeg/ops/eslint` does not resolve (`scripts/lib/loadOpsLint.mjs`).

**The server.** `server/ops/ops.ts` binds the package once (`opsFor<Tx, AppIdentity>()`: Drizzle's transaction as `ctx.db`, the verified caller as `ctx.identity`). `identity.ts` resolves the caller from the `Authorization: Bearer` token through the verifier `authBootstrap.ts` registers (Cognito or Clerk), before any transaction; no provider or no valid token is an anonymous caller, refused `unauthenticated` by any signed-in operation. Never a cookie: a cookie-authenticated write would be forgeable cross-site. `registry.ts` lists every implementation, effect and undo guard. `runtime.ts` keeps one runtime per process on `globalThis` (`fromDrizzle`; `authorize` checks a definition's role against the token's groups and refuses tenants until the app has them; `instrument` opens a Sentry span when a Sentry client runs in the process, which the template's server does not start; `start()` runs the outbox sweep and pruning on unref'd timers) and is null without a database.

**The route.** `app/api/ops/[...op]+api.ts` exports `GET`, `POST` and `OPTIONS` and hands each request to `server/ops/http.ts`: `createHttpHandler` over the runtime, with `clientIp` reading the address the production server set (`clientAddressOf`, none under Expo's dev server; see [Rate Limits](#rate-limits)), the CORS policy applied, and 503 `{ error: { code: "not_configured", message } }` before identity when there is no database. Reads are `GET /api/ops/<name>?input=<json>`, writes `POST` with an `Idempotency-Key` (a repeat answers the stored result with `Idempotent-Replayed: true`), and `_undo`, `_approve`, `_decline`, `_pending` reach the journal.

**Web loaders.** `app/(main)/(demos)/tasks.tsx` declares `loader = tasksLoader` (`client/features/tasks/loader.ts`), which loads `server/ops/loader.ts` inside its body and runs `tasks.board` in-process for each page request (`loadOperation`), so the first HTML carries the board when the request identifies a signed-in user. The screen seeds the query key `["tasks.board", {}]` with the answer (`initialData`), so hydration needs no request. A browser's page request carries no bearer token, so with the template's bearer-only identity the loader answers `unauthenticated` for a browser, the server HTML shows a loading state when sign-in is configured (or "sign-in is not configured" when it is not), and the client reads the board with its token after hydration. The loader module is named `loader.ts`: `ops/no-server-in-client` lets a `loader.ts` or `*.loader.ts` file (`loaderFiles`) import `server/`, and no other `client/` or `app/` file, which `bun run lint:layers` checks over all of `client/`.

**The client.** `client/lib/ops/client.ts` is the one `createOpsClient`: request URLs resolve like every `/api/*` request (`client/lib/api/apiOrigin.ts`), the token comes from `client/lib/api/authToken.ts`, `X-App-Version` and `X-App-Platform` drive the minimum-version gate, and answers are checked against their definition in development. `createQueryClient` (`client/lib/queryClient.ts`) has a `MutationCache` that invalidates each successful mutation's `meta.invalidates`, which `opMutation` fills from the write's `invalidates`. `opJournaledMutation` (`client/lib/ops/mutations.ts`) keeps the journal id for `opsClient.undo(journalId)`. The first `update_required` refusal sets `client/lib/ops/updateRequired.ts`, and `UpdateRequiredGate` covers the app with an update screen linking to `updateUrl` from `app.config`; the gate imports the client only then, so the eager bundle stays free of it.

**The demo domain, tasks.** `tasks.board` (read): the open and done sections with counts, each row with `id`, `title`, `doneAt`, `canEdit`. `tasks.create`; `tasks.complete` and `tasks.reopen` (undoable, each the other's inverse, guarded by the task's `version`; complete queues the `tasks.completed` effect, which logs, and [a notification](#push-notifications); every write that changes something also [counts an event](#analytics)); `tasks.remove` (a delete; from outside the app it waits for approval); `tasks.addSamples` (an action running `tasks.create` three times with `ctx.run`). The writes list `invalidates: [tasksBoard]`, and a write on a task that is missing, or someone else's, refuses `task_not_found`. Complete, reopen and remove list the `assistant` surface, so they are the assistant's tools. `server/tasks/__tests__/*.db.test.ts` and `server/ops/__tests__/http.db.test.ts` cover every handler, cross-user access, the tool list, the route and the loader against Postgres.

**Adding one.** `bun run generate operation <domain.verb> [--kind read|create|update|delete]` writes the definition (`core/<domain>/operations.ts`, appended for an existing domain), a handler (`server/<domain>/<verb>.ts`), a database test, and its registry line; `bun run generate screen <Name> --read <domain.verb>` scaffolds a screen over a read. A released definition only changes by addition: `bun run ops:snapshot:check` (a verify gate) compares `core/index.ts` against `core/operations.snapshot.json`; run `bun run ops:snapshot` on release and commit it.

## Push Notifications

`@mrmeg/expo-platform` over the operations runtime: a handler queues `push.notify`, so a notification goes out only if its write commits. `tasks.complete` is the worked example: it tells the owner's other devices.

**Adding a kind.** Declare it in `core/notifications/kinds.ts` with its words per language, the path a tap opens and its Android channel, and add it to `notificationKinds`. Queue it from a handler with `ctx.effects.enqueue(push.notify, { kind, to, data })` (`push` from `server/push/server.ts`), and give it a label in `KIND_LABELS` (`client/features/notifications/NotificationForm.tsx`), or Settings leaves it out. `data` passes through Expo, Apple and Google and can arrive after the phone has changed accounts: ids only, no words a person wrote. A kind whose words quote `data` must say in `push` what the lock screen may show. `exceptDeviceId` leaves out the phone that made the change, which a screen names with `pushDeviceId()` from `client/lib/push`.

**What it takes.** Sign-in, a database with `bun run db:install` run (the `platform_*` tables), and an EAS project (`EAS_PROJECT_ID`) that holds the Apple key and the Google service account (`eas credentials`; without them Expo declines each message and the server logs `InvalidCredentials`), for Android also Firebase's `google-services.json` (`GOOGLE_SERVICES_JSON` holds its path, a file variable on EAS; without it an Android phone gets no token and Settings keeps saying it could not be registered), then a new native build: the project id also adds the `expo-notifications` plugin and with it the iOS push entitlement. Without the id nothing loads and nothing asks. Without sign-in or a database the Settings group says it is not set up. Before the tables exist a notification fails, is tried for about two minutes and is dropped; the write that queued it stands.

**On the phone.** Only the button in Settings shows the system's question. `PushHost` (in the root layout) registers a phone that already said yes whenever its person is known, and follows taps once the session has been read. Opened offline, when the session cannot be read, it waits: nobody is signed out, and the tap is followed once the person is known. Signing out releases the phone first, for at most three seconds. A release that failed (offline, or a session that ended by itself) is tried again signed out: after 5 seconds and then less often while the app is open, at the next launch and at each return to the app. Until one succeeds the server goes on sending that person's notifications; with the app open they are not shown, and in the background they say only what `push` allows. Registrations and releases are numbered, so one that arrives late changes nothing, and a phone that has not registered for 90 days is sent nothing. Settings says so when a phone is allowed but could not be registered, and offers to try again. Returning to the app also registers a phone that was allowed in the system's settings, and choosing another language registers it again. The server checks who owns a token just before sending, and a tap or an action for someone else is dropped. On web `client/lib/push/index.ts` is empty, so no push code is in the bundle; Settings there still holds the person's choices, in a form that downloads only for someone signed in.

**App links.** `APPLE_TEAM_ID` and `ANDROID_CERT_SHA256` turn on `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` for the ids in `app.identity.js`; blank, both answer 404. The app side (`ios.associatedDomains`, an Android `intentFilters` entry with `autoVerify`) is the app's own.

## Analytics

`@mrmeg/expo-analytics` on the app's own database, so an action is counted once whichever surface made it. `core/analytics/events.ts` holds both maps, and which one a name is in says who sends it:

| Map | Sent by | How |
|---|---|---|
| `ServerEvents`: what happened to the data (`task_completed`) | The operation's handler | `track(ctx, name, properties)` from `server/analytics/track.ts` |
| `ClientEvents`: what only the screen knows (`screen_viewed`, `undo_pressed`) | The screen | `useScreenViewed(screen)` and `track(name, properties)` from `client/lib/analytics` |

**On the server.** `track` queues the `analytics.track` effect with the caller's user id, their `surface` (added to the properties) and the time of the call. The effect is delivered only if the handler's transaction commits, and again if a delivery fails; the outbox row's id is the event's id, so a second delivery is dropped. Call it where something changed, not in a branch that changed nothing. `server/analytics/server.ts` builds the analytics server on the database's own pool, null without `DATABASE_URL`. A deployment runs `bun run db:install` before the new server takes traffic: without the `analytics_*` tables the writes still succeed, but their events wait in the outbox. Each is tried 36 times over about a day (`TRACK_MAX_ATTEMPTS`) and is lost after that. Events and sessions older than 400 days are deleted every hour, beside the operations' own pruning (`server/analytics/prune.ts`).

**In the client.** `EXPO_PUBLIC_ANALYTICS_ENABLED=true`, read at build time, turns the trackers on; blank, they never load and send nothing. The client cannot see whether the server has a database, which is why it is a flag of its own. With the flag on and no database, `/api/analytics/e` answers 404 `{ "error": "analytics_not_configured" }` to the first batch and the tracker turns itself off; any other 404 is tried again. The root layout starts it after mounting, once the browser is idle, and it loads as its own chunk; what screens reported before that is kept and sent. The web tracker is cookieless. Each route is a `$pageview` on web and a `$screen` on native, reported by `RouteIdentityObserver.tsx` as its pattern (`/looks/[id]`), because an address can carry a token; requests from native go to `EXPO_PUBLIC_API_URL` like every other. Signing out sends what is queued while the token still works, for at most 1.5 seconds, and drops the rest. Unsent events are also dropped when the session expires or the signed-in person changes, so nobody's go out with the next person's token. On native, where the queue outlives the app, the owner's user id is stored in the same value as the events (`client/lib/analytics/queueOwner.ts`; it never leaves the device): a different person signing in later drops the queue, and the events wait, instead of going out anonymously, while there is no token whose subject is the owner, offline for example. A token the server does not accept is a 401 that stores nothing, and the events go again with the next one. On web, anonymous page views within 30 minutes of a sign-out still extend the session of the person who left.

**Who it was.** No user id leaves the client. The ingest route reads it from the bearer token with the operations' `resolveIdentity`, so both sides store the same id. The route is public, so it takes only the names in `ClientEvents` (`CLIENT_EVENT_NAMES`) and the package's `$` events, and refuses a batch that calls itself the server: a `ServerEvents` name comes from its handler or not at all. A web client on another origin must be in `ALLOWED_ORIGINS`. The dashboard and the reports answer 404 until `createAppAnalytics` is given an `isAdmin`.

## Data Loaders

A loader declares a web route's initial data as server code instead of a client `useEffect`.

**When loaders run.** There is no build-time snapshot. For an HTML request, `expo-server` runs the matched route's loader **per request** — with the real request and parsed params — before rendering, passes the result through Expo Router's server loader context so `useLoaderData()` returns it during the server render, and injects the same payload into the bootstrap script so hydration reuses it without a fetch. Client-side navigations and loader invalidation fetch `/_expo/loaders/<route>`, answered by running the loader again. Loader output is as fresh as the request, and `request` is present inside the loader.

**Declare the loader in the route file.** `expo export` decides which routes have loaders from a Babel pass over `app/` (`babel-preset-expo`'s `server-data-loaders-plugin`) recognizing only a `loader` **declaration** in the route file: `export const loader = …` or `export function loader…`. Export specifiers are skipped, so `export { serverAlphaLoader as loader } from "…"` silently ships no loader — no loader bundle, no `loader` entry in `dist/server/_expo/routes.json`, `/_expo/loaders/<route>` 404s, and the server render falls through to `useLoaderData`'s client fetch, which throws `TypeError: fetch() URL is invalid` inside the route's Suspense boundary. Development hides it: the dev server marks every HTML route as having a loader. `server/__tests__/loaderExportShape.test.ts` guards the shape.

**Keep the Metro cache per checkout.** Expo stores a loader route's absolute path in Metro's transform cache, and Metro keys that cache by relative path in a temp directory all checkouts share. A second worktree or clone can then export a site with no loaders and no error: its pages answer 200 and their data never loads. `metro.config.js` adds `__dirname` to `cacheVersion` to prevent it; copy that line with the loaders.

Declare the screen's default export on a loader route too. The plugin drops a declared `export default` from the loader bundle, but an `export { default } from "…"` specifier line survives and drags the whole screen graph in — roughly 1.2 MB against the 15 KB this demo's loader bundle ships. Loader-less routes keep the one-line `export { default } from "…"` convention.

**Param'd routes.** Loader requests are matched against the route manifest by the route's regex with params parsed out, so a param'd loader is addressable under server rendering. The demo still keeps the API-route split, the one data path working on every rendering mode including native and a static web export: `[example].tsx` exports no `loader`, and `client/features/server-alpha/ServerAlphaExampleScreen.tsx` reads `useLocalSearchParams()` and fetches `/api/template/examples`.

Define loaders in a feature folder, typed with `LoaderFunction<T>`. Dynamically import server modules inside the loader body so server-only code stays out of the client bundle (`client/features/server-alpha/loader.ts`). Name the file `loader.ts` (or `*.loader.ts`): it is the one `client/` file the layer lint lets import `server/` (see [Operations](#operations)):

```ts
import { setResponseHeaders } from "expo-server";
import type { LoaderFunction } from "expo-router/server";

export const serverAlphaLoader: LoaderFunction<TemplateServerCatalog> = async (request) => {
  try {
    setResponseHeaders({ "Cache-Control": "no-store" });
  } catch {
    // No active Expo Server request scope in unit tests or direct calls.
  }
  const { getTemplateServerCatalog } = await import("@/server/api/template/examples");
  return getTemplateServerCatalog(request);
};
```

With both exports declared, the export strips `loader` and its module graph from the client bundle and strips the screen from the loader bundle (`app/(main)/(demos)/server-alpha/index.tsx` in full):

```ts
import { serverAlphaLoader } from "@/client/features/server-alpha/loader";
import ServerAlphaDemoScreen from "@/client/features/server-alpha/ServerAlphaDemoScreen";

export const loader = serverAlphaLoader;
export default ServerAlphaDemoScreen;
```

Consume in the screen, typed by the loader itself:

```ts
import { useLoaderData } from "expo-router";

const catalog = useLoaderData<typeof serverAlphaLoader>();
```

Loader rules:

- Declare `loader` and the screen's `default` in the route file. Specifier re-exports are invisible to loader detection.
- Loaders are read-only. Mutations belong in API route handlers.
- Wrap `setResponseHeaders` in try/catch; unit tests and direct calls run loaders without an active request scope.
- Keep authorization in API routes. A loader does see the request, but its data must stay fetchable from the client too, so the API route is the single place owning the check for both paths.
- Pair each loader with an API route exposing the same data so the client can refetch live values (`serverAlphaLoader` pairs with `app/api/template/examples+api.ts`).
- Return only JSON-serializable values — loader output crosses the server/client boundary.

## Request Middleware

`app/+middleware.ts` runs on matched server requests. Declare an explicit matcher and keep middleware to request-scoped headers and observability — auth decisions and mutations belong in route handlers:

```ts
import { setResponseHeaders } from "expo-server";
import type { MiddlewareSettings } from "expo-server";
import type { MiddlewareFunction } from "expo-router/server";

import { applyCorsHeaders, isCorsPath } from "@/server/api/shared/cors";

export const unstable_settings: MiddlewareSettings = {
  matcher: {
    patterns: ["/api", "/api/[...path]", "/server-alpha", "/server-alpha/[example]"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  },
};

const middleware: MiddlewareFunction = (request) => {
  setResponseHeaders((headers) => {
    headers.set("X-Expo-Router-Middleware", "1");
    if (isCorsPath(new URL(request.url).pathname)) {
      applyCorsHeaders(request, headers);
    }
  });
};

export default middleware;
```

`setResponseHeaders` callbacks run after the route has answered, so the CORS policy reaches every matched `/api` response — including the 405 Expo Server writes for an unexported method — and merges with the `Vary` a route set. Match the route shapes your app serves: the repo file lists the grouped paths (`/(main)/(demos)/server-alpha`, `/(main)/(demos)/server-alpha/[example]`) alongside the public ones. `server/__tests__/middleware.test.ts` runs the file through Expo Server's real pipeline.

## Memory soak check

A server-rendering leak is invisible to a single request and to peak memory: a render that keeps about 0.1 MB alive adds nothing you can see until sustained traffic pushes the process out of memory. `scripts/soak-check.mjs` catches it by measuring the trend.

```bash
bun run build
bun run soak                                  # 500 warm-up + 3,000 measured requests
bun run soak -- --routes=/,/settings --max-slope=10
```

It needs an existing `dist/` and does not build. It starts `bun --no-env-file ./server.bun.ts` (what `bun run start` runs) on a free port as a child process whose environment is only `PATH`, `HOME`, `NODE_ENV=production`, and `PORT`, so it never reads `.env` and no secret can reach the server; a blank env is a supported state of this template. It sends sequential `GET`s with `accept: text/html` to a list of routes (default `/`, `/settings`, `/screen-pricing`, `/profile`; the last two use React Query), fails if any route does not answer 200, discards the warm-up, and samples the child's RSS with `ps` every `--sample-every=100` requests. It prints request count, start/end/peak RSS, the least-squares slope in MB per 1,000 requests, and p50/p95 latency, and exits 1 when the slope is over `--max-slope=20` (exit 2 for setup or request failures). The child is killed on every exit path, including Ctrl-C.

Reference numbers on the template at this commit: a clean export measures about 7.7 MB per 1,000 requests (two runs: 8.37 and 6.95; some climb after warm-up is normal), and the same build without the server `gcTime` override below measures about 42 (43.91 and 39.99). `--max-slope=20` sits between the two with room on both sides. Judge the slope, not the absolute RSS: it can vary widely between runs of the same build, and slopes flatten over longer runs (4.37 and 4.76 over 12,000 requests to `/screen-pricing`). The check is not part of `bun run verify` because it needs a build; run it after a build when you touch the root layout, providers, SSR style flush, or anything else that runs on every render, and in CI if you deploy this server to production.

**Query clients on the server.** `client/lib/queryClient.ts` gets two things right, and both matter:

1. **One client per root mount, never at module scope.** `RootLayout` calls `useState(createQueryClient)`. The server renders every request with the same module instance, so a module-level client would keep one request's cache for the next: stale server HTML, and potentially another visitor's data.
2. **`gcTime: Infinity` on the server.** Every query schedules a garbage-collection timer, and the timer's closure keeps that request's entire cache alive until it fires, so each render pins its data for the full `gcTime` (10 minutes here). The client overrides `defaultQueryOptions` rather than only setting `defaultOptions`, because a query's own options replace those. `Infinity` schedules no timer, and the client is collected with the request.

Don't apply the second without the first: on a shared client those timers are the only thing evicting entries, so the cache would grow without limit.

`client/lib/__tests__/queryClient.test.ts` guards both rules, and the soak check catches the second: without the override, `/screen-pricing` alone grew about 80 MB per 1,000 requests. An app with more server data retains more per render (about 0.1 MB on one production app), so pass the routes that use your queries with `--routes`.

## Replication Checklist

1. Set `web.output: "server"` and the two `unstable_` router flags (server rendering, data loaders); confirm the SDK supports them. Budget for the Server Rendering constraints first — stylesheet flush, `+html.tsx` snapshot filter, request-derived viewport/persisted state.
2. Add a server entry (`server.bun.ts` mounting `server/http/createHandler.ts`, or the `expo-server` adapter for your runtime) owning CORS preflights, rate limits, security headers, static caching, and compression around the request handler. Keep the handler a side-effect-free factory so it can be tested without binding a port, and run `scripts/precompress.mjs` after the export.
3. Create `server/api/shared/` with the CORS, error, and auth helpers; keep route files thin handler exports. Keep the CORS policy in that one module and have the server entry and middleware call it.
4. Add API routes under `app/api/**/+api.ts` with `OPTIONS` preflight and CORS headers on every response. Consolidate sibling actions sharing heavy dependencies behind a `[action]+api.ts` dispatcher — each `+api.ts` exports as its own bundle.
5. Add `app/+middleware.ts` with an explicit matcher, limited to headers and observability.
6. Add loaders per feature folder, consume with `useLoaderData<typeof loaderFn>()`, and pair each with an API route for client refetch. Declare the `loader` and `default` exports in the route file, never as specifier re-exports.
7. Create the React Query client per root mount with the server `gcTime` override; copy `client/lib/queryClient.ts` (see [Memory soak check](#memory-soak-check)).
8. For a database: `server/db/client.ts` off without `DATABASE_URL`, one schema and one login role, migrations applied in that schema (see [Database](#database)). For server functions: operations, one `/api/ops` route, the four layers under lint (see [Operations](#operations)).
9. For a page the browser scrolls (mobile toolbars collapse): `UIProvider webDocumentScroll`, `Screen scroll` roots, sticky chrome, per-route offsets (see [Web Document Scrolling](#web-document-scrolling)).

## Validation

```bash
bun run verify   # every CI gate: CONTRIBUTING.md#verify-gates
bun run build    # export + precompress
bun run start    # then load a loader-backed route and curl an API route
curl -sI -H 'Accept-Encoding: br' "http://localhost:3000/_expo/static/js/web/$(ls dist/client/_expo/static/js/web | grep -m1 '^entry-.*\.js$')"   # Content-Encoding: br
```

`bun run verify` skips the web build; individual gates are `bun run typecheck`, `lint`, `test:ci`, `check:features`. Test loader and API behavior through the server modules (`app/api/template/__tests__/`, `server/api/shared/__tests__/`), the request handler through `server/http/__tests__/`, and confirm loader-backed pages render expected data in the running app. If an export's `dist/server/_expo/routes.json` has no `loader` entries, a stale Metro cache dropped them; re-export with `--clear`.
