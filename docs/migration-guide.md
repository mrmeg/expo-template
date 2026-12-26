# Migrating an Existing App to the expo-template Baseline

Self-contained: use this in any Expo app to reach the [mrmeg/expo-template](https://github.com/mrmeg/expo-template) baseline — server web output, typed data loaders, `@mrmeg/expo-ui` components, reusable screen templates, verification gates. Required config, API shapes, and patterns are inlined; anything else is fetchable from the template's GitHub.

## How to Use This Document

1. Self-assess to find your tier and starting phase.
2. Work the phases in order.
3. Pilot one screen/feature, confirm it builds and passes checks, then repeat the pattern.
4. Run the Phase 7 gates after each phase.

## Reference Materials (fetch as needed)

| Resource | URL |
|----------|-----|
| All template docs, concatenated | `https://raw.githubusercontent.com/mrmeg/expo-template/main/llms-full.txt` |
| Raw-URL index of demos, screen templates, component source | `https://raw.githubusercontent.com/mrmeg/expo-template/main/llms-examples.txt` |
| UI package usage rules | `https://raw.githubusercontent.com/mrmeg/expo-template/main/packages/ui/LLM_USAGE.md` |
| UI component docs (open only the ones you use) | `https://raw.githubusercontent.com/mrmeg/expo-template/main/packages/ui/docs/components/index.md` |
| Any individual file | `https://raw.githubusercontent.com/mrmeg/expo-template/main/<path>` |

`llms-full.txt` is generated from the repo; where it disagrees with this guide, trust it.

## Target Baseline (December 2026)

| Package | Version |
|---------|---------|
| expo | ~58.0.26 (SDK 58) |
| expo-router | ~58.0.32 |
| expo-server | ~58.1.0 |
| react / react-dom | 19.3.0 |
| react-native | 0.88.1 |
| react-native-web | ^0.21.4 |
| @mrmeg/expo-ui | ^0.49.0 |
| @mrmeg/expo-media (if using media) | ^0.7.0 |
| zustand | ^5.1.0 |
| @tanstack/react-query | ^5.108.2 |
| react-hook-form | ^7.92.0 |
| zod | ^4.6.7 |
| typescript | ~6.0.3 (strict) |
| jest-expo | ~58.0.15 |
| @testing-library/react-native | ^14.1.0 |
| eslint | ^10 (flat config) |

Package manager: **Bun** (`bun.lock`; scripts run as `bun run <script>`).

## Self-Assessment

Check `package.json` and the app config:

- **Tier 1** — Expo 56–57, `web.output: "server"`, `@mrmeg/expo-ui` ≥ 0.6. Start at Phase 3, then 4–7.
- **Tier 2** — Expo 55, `@mrmeg/expo-ui` 0.1–0.2. Start at Phase 1; budget real time for Phase 4, since the ui API moved substantially between 0.2 and 0.23.
- **Tier 3** — Expo ≤ 54, no `@mrmeg/expo-ui`, possibly `web.output: "single"` or `"static"`. Every phase, upgrading Expo one major at a time (52→53→54→55→56→57→58) and getting the app booting at each step.

## Phase 1 — Toolchain

1. Adopt Bun: delete other lockfiles, run `bun install`.
2. `bunx expo install expo@^58.0.0 --fix`, then `bunx expo-doctor`; resolve every finding. (Tier 3: one major at a time.)
3. TypeScript ~6.0, `"strict": true`, `"@/*"` path alias pointing at the repo root.
4. ESLint 10 flat config (`eslint.config.mjs`); lint via `bunx expo lint`.

## Phase 2 — Server Web Output

In `app.config.ts` (or `app.json`):

```ts
web: {
  bundler: "metro",
  output: "server",
  favicon: "./assets/images/favicon.png",
},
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
  // ...other plugins
],
```

`output: "server"` gives API routes, middleware, and data loaders on a Node/Bun server. `unstable_useServerRendering` also renders each route **per request**, so the response carries real markup instead of an export-time shell; leaving that one flag off is a valid smaller step. It is the flag with real migration cost, because the first render then runs in Node with no DOM:

- **Register react-native-web styles at module scope.** The framework's head snapshot is taken before route modules load, so rules registered later ship as classes with no CSS. Render a server-only component **last** in the root layout that emits `StyleSheet.getSheet()` as a React 19 style resource (`href` + `precedence`; template: `client/features/app/SsrStyleFlush.tsx`), with its atomic selectors doubled (`.r-x` → `.r-x.r-x`) so they outrank the client sheet's single-class resets until each route chunk lands.
- **Filter the snapshot in `app/+html.tsx`.** Drop the framework's `<style id="react-native-stylesheet">` node from `headNodes`, and render one empty element with that id for react-native-web to adopt as its client sheet.

Then:

1. Add `expo-server` (`~58.1.0`).
2. Add `app/+html.tsx` (fetch the template's). It wraps every route's HTML with the viewport meta, global CSS, a blocking script that stamps the color scheme and contrast level (`data-theme`, `data-contrast`) on `<html>` before first paint, and — under server rendering — the framework's SSR head/body resources. Adapt fonts and scripts. The template self-hosts Allo Sharp, the package's default sans, instead of loading the package's CDN stylesheet: copy `allo-sharp-latin.woff2` and `allo-sharp-ext.woff2` from `node_modules/@mrmeg/expo-ui/dist/fonts/allo/web/` into `public/fonts/allo/`, preload the Latin file, and render `<style id={sansStylesheetIds.allo}>{getAlloFontFaceCss("allo")}</style>` (both from `@mrmeg/expo-ui/constants`; `font-display: optional`). That id is what stops `useResources()` injecting a second copy. It also inlines Inter's rules under `mrmeg-expo-ui-inter` (no preload) for the opt-in `classicLook` preset; drop that block if the app never uses Inter.
3. Add a production server entry. Template: `server.bun.ts` (`Bun.serve`) serves `dist/client/` statics and mounts the `dist/server/` handler through `expo-server/adapter/bun`. On a non-Bun host, use the matching `expo-server` adapter and reimplement the same static/CORS/rate-limit/header layers.
4. **First-render rules.** Persisted browser state (localStorage, `matchMedia`, dimensions) exists only after mount, so a route's first render must not depend on it — read it in an effect or accept the pre-hydration default. Anything that must be correct before paint belongs in a `+html.tsx` blocking script (how the color scheme is stamped). Under server rendering, any value the markup depends on must come off the request: mirror it into a cookie and re-derive it from identical bytes on both sides so hydration matches (`shared/ssrViewport.ts`, `shared/ssrColorScheme.ts`, `client/features/app/ssrViewportMetrics.ts`). Without a viewport signal, react-native-web lays out the tree at width 0.
5. **Titles and first visits.** `<Head>` tags never reach the server's HTML, and a gate shown on a first visit covers every page for a crawler. Give each page file a declared `generateMetadata`, keep onboarding off the web's root layout, and copy the template's `scripts/check-server-html.ts` to hold both: [server guide](server-guide.md#titles-and-first-visits).

## Phase 3 — Data Loaders

If you work in more than one checkout of the repo, first add `config.cacheVersion = [config.cacheVersion, __dirname].filter(Boolean).join(":")` to `metro.config.js`. Without it, a build can reuse another checkout's Metro cache and leave every loader out without an error.

Routes that need server data export a typed `loader` beside the screen. Keep the route file thin, but make each export a **declaration** — a specifier re-export is invisible to `expo export`:

```ts
// app/(main)/things/[id].tsx — the entire route file:
import { thingLoader } from "@/client/features/things/loaders";
import ThingDetailScreen from "@/client/features/things/ThingDetailScreen";

export const loader = thingLoader;
export default ThingDetailScreen;
```

```ts
// client/features/things/loaders.ts
import { setResponseHeaders } from "expo-server";
import type { LoaderFunction } from "expo-router/server";

export type ThingLoaderData = {
  thing: Thing | null;
  requestedId: string | string[] | null;
};

export const thingLoader: LoaderFunction<ThingLoaderData> = async (
  request,
  params,
) => {
  try {
    setResponseHeaders({ "Cache-Control": "no-store" });
  } catch {
    // Unit tests and direct calls have no Expo Server request scope.
  }

  // Server-only modules are imported dynamically so they never enter the
  // client bundle.
  const { getThing } = await import("@/server/api/things");

  return { thing: getThing(params.id), requestedId: params.id ?? null };
};
```

```tsx
// client/features/things/ThingDetailScreen.tsx
import { useLoaderData } from "expo-router";
import type { thingLoader } from "./loaders";

export default function ThingDetailScreen() {
  const { thing, requestedId } = useLoaderData<typeof thingLoader>();
  // Available synchronously on first render — no spinner for loader data.
}
```

Conventions:

- `setResponseHeaders` throws outside a live request; wrap it in try/catch.
- **Declare route exports; never re-export by specifier.** `expo export` finds loaders with a Babel pass over `app/` that recognizes only a `loader` **declaration** (`export const loader = …`, `export function loader…`). `export { thingLoader as loader } from "…"` is skipped, so the route works in development and ships with no loader. The same pass strips a declared `export default` from the loader bundle but leaves an `export { default } from "…"` line, pulling the whole screen graph into that server bundle. (Symptoms and guardrails: the template's `docs/server-guide.md`.)
- Import `@/server/**` **dynamically inside the loader body**, never at module top level.
- Type loader data with `LoaderFunction<T>`; consume with `useLoaderData<typeof loader>()`.
- Loaders replace fetch-on-mount for initial page data. Keep React Query for refetching, mutations, and data that changes after load.

## Phase 4 — @mrmeg/expo-ui

Upgrade to `@mrmeg/expo-ui@^0.49.0`; 0.49.0 needs no code change: on web a disabled `TabsTrigger` can no longer be opened, so drop a check an app added for that in `onValueChange`, a `Select` opens on a tap and no longer when a finger lands on it to scroll, and `disabled` on `Select` itself now works, so look at the ones that set it, and on web `SelectValue` now applies its `size` and `style`, which Radix dropped, so look at the ones that pass either; name each `SelectTrigger` with an `accessibilityLabel` (it warns in development without one, and on web a named one is a `combobox`, so a test that finds it as a `button` changes); 0.48.0 needs no code change unless the app uses one of the 12 icon names Lucide 1.93 renamed (`link-2` is `link-horizontal`, `bike` is `person-cycling`; the 0.48.0 changelog lists them, and `expo-ui-icons` rejects an old name and gives the new one), so run `bunx expo-ui-icons` after upgrading: on a server-rendered web route `Tabs`, `Accordion` and `Collapsible` link each trigger to its panel and can come out of a `Hydrated` gate (a trigger's `aria-controls` is now written once the panel it names has mounted, so a test that read it in server-rendered HTML, on a closed trigger or on an unselected tab finds none; an `id`, `aria-controls` or `aria-labelledby` you pass is kept), an `Icon` straight inside `Glass` is painted over the tint on web, and the gap under a `CardHeader` no longer depends on what the server rendered first, so drop a `View` wrapper or a `paddingBottom` an app added for either, and unselected `Toggle` / `ToggleGroup` edges, a loading `Button`'s spinner, a `TextInput`'s focus ring corners, the soft focus halo and the toast's warning glyph now hold their contrast, so drop an edge color, spinner, ring, `focusRing: "offset"` or darker `warning` an app added only for that; 0.47.0 needs no code change: on web, menus, selects, popovers, dialogs and toasts opened from a `BottomSheet` now show on top of it and Escape closes a sheet before the `Drawer` under it (drop any workaround an app has for either), and a `Badge` or compact `ThemeSelector` under a centered parent is now centered, so look at the ones that were meant to sit at the start; 0.46.0 needs no code change, but on iOS the app's own Dark or Light choice now reaches the native tab bar, `Slider`, keyboard and alerts, so set `statusBarStyle` on the root `Stack` for the clock (the `StatusBar` doc has the lines), pass `"system"` rather than copying `useColorScheme()` into the theme store, and expect a `Button` under a centered parent to be centered; 0.45.0 removes `SectionHeader`'s `eyebrow` prop (move a label that carried information into `title` or `description`, or onto the data it names) and changes how screens look in the places its changelog entry lists: 48 dp touch targets on Android, a focus ring that is dark in light mode on web, no hairline border on light-mode overlays, headings that stop growing at 58 pt, and a default `ErrorBoundary` fallback; 0.44.0 was never published and ships inside 0.45.0: native `TextInput` now applies `style`, `focusedStyle`, `leftElement`, `rightElement`, `clearable` and the underlined and filled variants, which iOS and Android used to drop, so look at every native field that passes them (an app that draws its own leading icon and also passes `leftElement` shows two), and an iPhone field in a bundled Allo preset renders in Allo; 0.43.0 drops the muted tile behind `ItemMedia` and `EmptyState` icons (pass `tile` to keep it) and makes `useStaggeredEntrance` fade without sliding unless it gets `type: "fadeSlideUp"`; 0.42.0 needs no change; 0.41.0 makes `trash` a built-in icon and the default `deleteIcon` of `MediaTile` and `MediaSelectionBar` (was `x`; a `deleteIcon` the app passes is unchanged, an app's own registered `trash` still wins, and `deleteIcon="x"` keeps the old glyph); 0.40.0 makes `react-native-reanimated` a required peer (imported only from the package's `.native` files; install it with `npx expo install react-native-reanimated react-native-worklets` at your SDK's version), animates overlays out and `Accordion` / `Collapsible` height, and needs three things from the app: `setupFiles: ["@mrmeg/expo-ui/jest-setup"]` in the Jest config (from 0.42.0; replaces the manual `jest.mock("react-native-reanimated", …)` stub, because Reanimated 4.7 throws on import under Jest — see the package README's Motion section), the worklets Babel plugin kept if the app has its own Babel config, and, recommended, the three `reanimated.staticFeatureFlags` in the app's `package.json` followed by a native rebuild (the steps are in `packages/ui/CHANGELOG.md`, `[0.40.0]`, "Upgrading"); 0.39.0 makes Allo (its sharp cut, Allo Sharp) the default sans in place of Geist and drops the `@expo-google-fonts/geist` dependency: swap a self-hosted `mrmeg-expo-ui-geist` block in `+html.tsx` for the Allo one (Phase 2), replace any raw `"Geist_…"` font family with `StyledText` / `useFontStyle`, re-check tight single-line layouts, and to stay on Geist add `@expo-google-fonts/geist` and pass `useResources({ sans: "geist", sansFonts })` (the steps are in `packages/ui/CHANGELOG.md`, `[0.39.0]`, "Upgrading"); 0.38.0 redraws `Notification` as one compact row on the overlay surface (a notification with only `messages` shows the first as its title, so drop titles like "Success"; a toast that dismisses itself is swiped away on iOS and Android and has a close button only when persistent or on web); 0.37.0 moves to Lucide 1.72, which renames 21 icons (`circle-alert` → `circle-exclamation-point`, `triangle-alert` → `triangle-exclamation-point`; the package changelog lists the rest): rename them in `client/icons.json`, run `eslint --fix` for the `name` / `icon` attributes, then `bunx expo-ui-icons`; 0.36.0 adds a contrast setting (`standard` / `more`, following the OS by default; an app with its own `+html.tsx` boot script also stamps `data-contrast` in the same `try` as `data-theme`: `var c=localStorage.getItem("user-contrast-preference");root.dataset.contrast=(c==="more"||(c!=="standard"&&matchMedia("(prefers-contrast:more)").matches))?"more":"standard"`, otherwise the first frame paints at standard contrast), and 0.35.0 makes the Refined look (Geist, neutral greys, radius 8 controls) the default, and `applyLook(classicLook)` keeps the old one (see [Consumer migration to 0.35.0](#consumer-migration-to-0350)). Peer ranges: `expo`, `expo-font`, `expo-haptics`, `@expo/ui` ≥ 56 < 59; `react` ≥ 19.2 < 20; `react-native` ≥ 0.85 < 0.89; `react-native-web` ≥ 0.21 < 0.22; `zustand` ≥ 5 < 6; `react-native-gesture-handler` ≥ 2.30 < 4; `react-native-keyboard-controller` ≥ 1.21 < 2; `react-native-reanimated` ≥ 4.3 < 5; `react-native-safe-area-context` ≥ 5.6 < 6; `react-native-screens` ≥ 4.23 < 5; `react-native-svg` ≥ 15 < 16; `@react-native-async-storage/async-storage` ≥ 2.2 < 2.3. Optional, only for the components that use them: `expo-image`, `expo-video`, `expo-audio` for media, and `expo-blur`, `expo-glass-effect` for `Glass`, each ≥ 56 < 59.

**Required root setup:**

- Mount `UIProvider` once (props `notification`, `portalHost`, `statusBar` are opt-out). It renders the `@rn-primitives` portal host that `Dialog`, `Drawer`, `DropdownMenu`, `Popover`, `Select`, and `Tooltip` need, plus `Notification` and `StatusBar`.
- On iOS, set `statusBarStyle` on the root `Stack` from the app's theme, as `client/features/app/statusBarOptions.ts` does. Without it the clock and status icons follow the phone's light or dark setting, not the app's.
- Call `const { loaded } = useResources()` once near the root and hold rendering until `loaded`.

**Icons (`@mrmeg/expo-ui` 0.29.0+).** `Icon` draws Lucide glyph data the package ships; no icon library is a peer. Run `bunx expo-ui-icons init` once (it seeds `client/icons.json` from the `name="…"` / `icon="…"` literals in `app/`, `client/`, `shared/` and writes `client/icons.generated.ts`), typecheck, and `bunx expo-ui-icons add` every name it reports. Call `registerIcons(appIcons)` at module scope in the root layout (`registerIcons` from `@mrmeg/expo-ui/components/Icon`, `appIcons` from `@/client/icons.generated`) and in the Jest setup (in a `beforeAll`, so test-file mocks still reach `Icon`); delete the Lucide Jest module mapping and any `iconRegistry.generated` mock. Replace direct `lucide-react-native` imports with `<Icon name>` (or `component` for non-Lucide art), and `@expo/vector-icons` tab glyphs with template PNGs: list them as `tabIcons`, run `bunx expo-ui-icons tabs`, and pass `src={TAB_ICONS.<name>} renderingMode="template"` to `NativeTabs.Trigger.Icon`. Then drop both packages from `package.json` and add `bunx expo-ui-icons --check` and `bunx expo-ui-icons tabs --check` to CI. An app already on 0.27.x or 0.28.x follows [Consumer migration to 0.29.1](#consumer-migration-to-0291) step by step.

**Android tab bar colors.** Expo Router fills every `NativeTabs` color a layout leaves unset from the phone's wallpaper palette (Material You), so the bar changes from phone to phone. Set all of them from the theme, as `app/(main)/(tabs)/_layout.native.tsx` does: `backgroundColor`, `iconColor`, `labelStyle`, `indicatorColor` and `rippleColor`. The ripple is the one that goes unnoticed: left unset, each tab switch flashes the wallpaper's primary color across the indicator pill. The template uses `withAlpha(theme.colors.foreground, 0.12)`.

**Import only from public subpaths** (`.`, `/components`, `/hooks`, `/state`, `/constants`, `/lib`) — never `dist/` or a source checkout:

```ts
import { Button, ItemGroup, StyledText, TextInput } from "@mrmeg/expo-ui/components";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { notify } from "@mrmeg/expo-ui/state";
import { spacing } from "@mrmeg/expo-ui/constants";
```

**Notifications — use `notify`**, not `globalUIStore.show()` (`globalUIStore` remains for reactive subscriptions and tests):

```ts
notify.success("Saved", { messages: ["Your changes have been saved."] });
notify.error("Upload failed");   // .warning / .info take the same shape
notify.loading("Uploading…");    // persists until replaced or hidden
notify.hide();
notify({ type: "success", title: "Saved", action: { label: "View", onPress: openSaved } });

// Loading → success/error around a promise (rethrows on rejection):
await notify.promise(saveProfile(), {
  loading: "Saving…",
  success: "Profile saved",
  error: "Couldn't save your profile",
});
```

**Theme rules:**

- `useTheme()` returns `{ theme, scheme, getShadowStyle, getFocusRingStyle, withAlpha, getContrastingColor, getTextColorForBackground, getContrastRatio }`; colors live at `theme.colors.*`. Use semantic tokens — no hard-coded palettes, shadows, radii, or spacing in general-purpose UI.
- On web each `theme.colors.*` value is a CSS custom property, so hex-alpha concatenation (`theme.colors.x + "15"`) does not work. Use `withAlpha(theme.colors.x, 0.08)`.
- `primary` is the neutral action color (dark gray in light mode, near-white in dark); `accent` (teal) is for highlights, active tabs, badges.
- Use `getShadowStyle(type)` for elevation (`base`, `soft`, `sharp`, `subtle`, `elevated`, `glow`, `glass`, `card`, `cardHover`, `cardSubtle`) rather than the legacy `shadow*` props, which RN 0.85 and react-native-web 0.21 deprecate in favor of `boxShadow`. `Card`'s default variant already applies `getShadowStyle("subtle")`. Elevation is for collection tiles and overlays, not for boxing screen sections.

**Screen layout — flatten the card soup.** Screens get one horizontal inset, `spacing.screenPadding` (16), owned by the container or by its children, never both. Replace bordered, shadowed, or tinted panels around sections, forms, and row groups with flat content: lists and settings become `ItemGroup` + `Item` rows (full-width rows, inset hairlines; the scroll view then pads nothing horizontally), form fields span the column under section headers, and sections break on a header, `spacing.sectionSpacing`, or a `Separator`. Size photos, media, and charts to the column; on wide screens cap and centre the column (`maxWidth` + `alignSelf: "center"`) instead of boxing it. Keep `Card` for one item in a collection or one tappable object, never nested. Rules: `packages/ui/LLM_USAGE.md`, Screen Layout; a full screen: `packages/ui/docs/components/Item.md`, Minimal Examples.

**Component swaps.** Replace one-off primitives with package components: buttons, text inputs, switches/checkboxes, selects, tabs, dialogs, bottom sheets, dropdown menus, grouped lists (`ItemGroup`), badges, skeletons, empty states, icons. Full use-case index: `packages/ui/LLM_USAGE.md`; one doc per component under `packages/ui/docs/components/`.

- `Button` uses `preset`, not `variant`. Heights are compact: Button 28/32/40 (`sm`/`md`/`lg`), `TextInput`/`Select` 32/36/40, `Toggle` 32/36/40 (`sm`/`default`/`lg`), `Tabs` 32/36 (`sm`/`md`).
- Smoke-test web after the UI migration; style shapes that work on native can break react-native-web.

## Phase 5 — Screen Templates

17 self-contained screen templates live under `client/templates/<id>/`: `Screen.tsx` (the reusable screen, a named `<Name>Screen` export), `demo.tsx` (worked example with sample data), `meta.ts` (registry entry), `README.md`. `client/templates/registry.generated.ts` is produced by `bun run gen:templates` (verified by `gen:templates:check`) — rerun after adding or changing a folder. Demo routes at `app/(main)/(demos)/screen-<id>.tsx` re-export `demo.tsx` (`detail-hero.tsx` for `detail-hero`). Smaller composable sections follow the same pattern in `client/blocks/` with `bun run gen:blocks`.

Copy the folders you need (raw path `client/templates/<id>/Screen.tsx`), then refactor your screens to compose them. Templates are **starting points, not containers**: domain logic stays in `client/features/<feature>/` and passes data and callbacks in.

| Template id | Use for |
|-------------|---------|
| `card-grid` | Filterable card layout |
| `chat` | Messaging conversation |
| `dashboard` | Metrics and activity feed |
| `detail-hero` | Hero-image detail view |
| `error` | Error states (`not-found`, `offline`, `maintenance`, `permission-denied`, `generic`) |
| `faq` | Accordion of questions and answers |
| `form` | Multi-step wizard with validation |
| `hero` | Landing hero, centered and full-bleed |
| `list` | Search and pull to refresh |
| `notifications` | Grouped notification list |
| `pricing` | Plans and comparison |
| `profile` | Avatar, stats, sections |
| `search` | Filtered search results |
| `settings` | Grouped lists and toggles |
| `stats` | Metric grid with change indicators |
| `testimonials` | Snap-scrolling quote cards |
| `welcome` | Landing and social login |

## Phase 6 — App Conventions

- **Feature folders:** product code in `client/features/<feature>/`; no imports of sibling feature internals. The template gate is `scripts/check-feature-isolation.js` (`check:features`) — copy it to enforce this.
- **State:** React Query for server state, small Zustand stores for client state. No giant global stores.
- **Forms:** `react-hook-form` + `zod` resolvers behind form wrappers (template: `client/lib/form/`).
- **API routes:** `app/api/<feature>/<name>+api.ts` exporting `export async function GET(request: Request): Promise<Response>`. Shared auth/CORS/error helpers in `server/api/shared/`; keep route files thin. Return typed problem objects, not raw `Response` branching in UI code. Each `+api.ts` exports as its own self-contained server bundle, so consolidate sibling actions that share heavy dependencies behind one `app/api/<feature>/[action]+api.ts` dispatcher (template: `app/api/media/[action]+api.ts`).
- **Auth fetch:** one `authenticatedFetch`/`api.*` wrapper injects the Bearer token; UI code never builds auth headers. The wrapper imports no auth code — auth registers its token getter at startup, as the server registers its token verifier. Web requests stay same-origin; native ones resolve `/api/*` against `EXPO_PUBLIC_API_URL` and fail closed in a release build without it (expo-router's `origin` stays blank).
- **Android launch links:** an app that ships `expo-updates` copies `plugins/withAndroidLaunchLink.js` and applies it in `app.config.ts`. Without it, a link tapped after Android has closed the app in the background opens Home. It is native code: it reaches phones with a store build, and under the `fingerprint` runtime policy it starts a new runtime version (#298).
- **Stale chunks:** an app with its own reload after a deploy (an inline script in `+html.tsx`, a `beforeSend` rule that drops the report) replaces it with `client/logic/staleChunk.ts`, `client/lib/staleChunkReload.ts`, `client/lib/reloadPage.ts` and `client/features/app/RootErrorBoundary.tsx`, with their tests, then deletes the script, the rule and the old storage key. Before deleting the script, know what it did that these do not: it reloaded for any unhandled chunk failure, even over unsaved input. Nor do these reopen the page by themselves when the connection returns. Give each `import()` in an event handler a `catch`, and use `isChunkFailure` in any route-level `ErrorBoundary`. Keep the script if first scripts failing during a rolling deploy matters to the app (template: `docs/error-tracking.md`, "Stale Chunks After a Deploy").
- **Optional systems fail closed:** with a blank `.env`, auth, billing, media, and Sentry degrade to disabled/setup states instead of crashing.

## Phase 7 — Verification

Match the template's gates (add the scripts if missing):

```bash
bun run typecheck      # tsc --noEmit, strict
bun run lint           # expo lint (ESLint flat config)
bun run test:ci        # jest-expo + RNTL 14
bun run check:features # feature isolation (if adopted)
bun run build          # expo export → dist/client + dist/server
```

- RNTL 14 APIs are async: `await render(...)`, `await renderHook(...)`, `await fireEvent(...)`, `await act(...)`. Sync-style tests must be migrated.
- After `bun run build`, start the production server and load the app in a browser: every route renders, API and loader-backed routes return data, dark mode does not white-flash on first paint.

## Anti-Patterns to Remove While Migrating

Sweep for and delete: app-local duplicates of `@mrmeg/expo-ui` primitives (buttons, inputs, menus, modals, cards, typography); hard-coded colors, shadows, radii, spacing in general-purpose UI; fetch-on-mount for initial route data; top-level server-module imports in client-reachable files; UI branching on raw `Response` objects; cross-feature internal imports; startup logic that blocks first paint on persisted browser state; integrations that crash on a blank `.env`.

## Consumer migration to 0.35.0

From 0.34.x, run `bun add @mrmeg/expo-ui@^0.35.0`, then typecheck, test, and re-check screenshots: every built-in value of the look moved. The Refined look is the new default, so an app that calls nothing new gets it on upgrade: Geist replaces Inter (`@expo-google-fonts/geist` replaces `@expo-google-fonts/inter` in the package's `dependencies`), neutral greys replace zinc, Button and inputs use radius 8, the eyebrow is sentence case, and a new `link` color token colors link text. To keep the old look, call `applyLook(classicLook)` once at startup and load Inter (`useResources({ sans: "inter", sansFonts })` with `@expo-google-fonts/inter` on native); the steps are in `packages/ui/CHANGELOG.md`, `[0.35.0]`, "Migrating: keep the old look". A re-branded app that sets `link` itself keeps its link color; one that does not gets teal `#0F766E` / `#5EEAD4`.

## Consumer migration to 0.32.0

From 0.30.x, run `bun add @mrmeg/expo-ui@^0.35.0` (and `@mrmeg/expo-media@^0.6.0` with media), then `bunx expo-ui-icons`, `bunx expo-ui-icons tabs`, typecheck and test. Behaviour that changed:

- 0.31.0: Lucide 1.61 turns `music`, `music-2`, `music-3` and `music-4` into aliases, and `expo-ui-icons` rejects an alias in `client/icons.json`: rename them to `eighth-notes`, `eighth-note`, `half-note` and `sixteenth-notes`. `ThemeSelector` exposes `aria-checked` on web; `TextInput` reads helper text once on native.
- 0.32.0: `Checkbox` with `indeterminate` and `checked={false}` now draws the dash and reads as "mixed"; drop any `checked` passed only to make the dash appear.

New and opt-in, for a media library screen: `MediaTile`, `MediaGrid`, `MediaSelectionBar`, `UploadQueue` (subpath imports, `expo-image` for the tile and queue) and `useKeySelection`. `@mrmeg/expo-media` 0.6.0 adds `/picker` (`useMediaPicker`; `expo-image-picker` becomes an optional peer), `/upload-queue` (`useUploadQueue`, `useVideoThumbnailBackfill`), same-ID video thumbnail helpers (`videoThumbnailKey`, `withVideoThumbnailKeys`), `usePairedVideoList`, and the server option `deleteCompanions`; native video thumbnails, which were silently missing on iOS, now extract. The template's `app/(main)/(tabs)/media.tsx` is the reference screen.

## Consumer migration to 0.30.0

From 0.29.1 the upgrade is mostly additive. Run `bun add @mrmeg/expo-ui@^0.30.0`, then typecheck and test. Behaviour that changed:

- `SegmentedControl` selects no segment when `value` (or `defaultValue`) is not one of `values`; it used to show the first one selected. A screen that relied on that must pass a real value.
- `TextInput` names its native field from `label` and describes it with `errorText` / `helperText`; a consumer's own `accessibilityLabel` / `accessibilityHint` still win. Re-check screen-reader output on forms that set both.
- `Item` now forwards `accessibilityLabel`, `accessibilityHint`, `accessibilityActions`, `testID` and `ref`: drop any wrapper `Pressable` added only to carry them.

New and opt-in: `IconButton`, `buttonHeights`, and the media components (`Image`, `Video`, `AudioPlayer`, `MediaViewer`, plus `MediaControlButton`, `MediaScrubber`, `useMediaKeyboard`). Media components are imported by subpath (`@mrmeg/expo-ui/components/Video`), never from the barrel, and need their optional peer: `bunx expo install expo-image expo-video expo-audio` for the ones you use. `expo-audio` is native code, so rebuild dev clients after adding it; `Video`'s Picture in Picture needs the `expo-video` config plugin with `supportsPictureInPicture: true`. An app on 0.27.x or 0.28.x runs [Consumer migration to 0.29.1](#consumer-migration-to-0291) first.

## Consumer migration to 0.29.1

The upgrade every fleet app on `@mrmeg/expo-ui` 0.27.x or 0.28.x runs to reach 0.29.1. A per-app migration spec cites this section and lists only that app's deltas (call sites, prerequisite PRs, which steps it skips). Run the steps in order; each ends in a state that typechecks and passes tests.

### 1. Prerequisites

- **Clean lockfile.** The bump rewrites `bun.lock`, so start from a committed tree and a lockfile that installs as-is:

  ```sh
  git status --porcelain            # empty
  bun install --frozen-lockfile     # passes without changes
  ```

- **No UI spec in flight in the same repo.** Two branches that both change `bun.lock` or the same screens conflict. Merge or park every open UI or dependency PR first, then branch the migration from the updated base.
- **0.27 → 0.28 first, if the app is on 0.27.x.** 0.28 is a separate behavior change; apply it before the icon work (`packages/ui/CHANGELOG.md`, `[0.28.0]`):
  - `Checkbox` and `RadioGroup.Item` with a `label` are now one control; update tests that query them by role.
  - `Item`'s `separator` no longer defaults to `false`: delete manual dividers between rows, and replace bordered row panels with `ItemGroup` (step 9).
  - Move radius overrides into `setShape` slots (`input`, `card`, `sheet`, `badge`, `dialog`).
  - Optional adoptions: `Screen` + `useWindowInsets` instead of `SafeAreaView` / `useSafeAreaInsets` padding, `useNotificationOffset` in tab layouts, `<UIProvider haptics>` instead of per-control `expo-haptics` calls, `BottomSheet onDismissed` instead of timers.
  - Re-check screenshots: dark shadows are edge-lit, the `Skeleton` fill is `borderStrong`, native ships four Inter files.
- **Peers.** `expo` and `@expo/ui` ≥ 56 < 59, `react` ≥ 19.2, `react-native` ≥ 0.85 < 0.89, `react-native-svg` 15, `react-native-keyboard-controller` ≥ 1.21 (full list in Phase 4).

### 2. Accessibility gate (before the bump)

0.28 hides an `Icon` with no `accessibilityLabel` from assistive tech on every platform (`aria-hidden` on web, `accessible={false}` on native). An icon-only `Pressable` / `Button` that relied on the icon's old unnamed `role="img"` becomes an **unnamed button** after the bump. Fix these first, while the old behavior still lets you find them:

- Give every icon-only control its own name: `accessibilityLabel` on the `Pressable` (translated), `accessibilityRole="button"`, and leave the `Icon` unlabelled (it is decoration inside a named control).
- A standalone informational icon (status glyph with no text beside it) keeps `accessibilityLabel` on the `Icon`.

Lock it in with a guard test that renders each screen with icon-only controls and fails on any unnamed button (RNTL 14: `render` is async and `UNSAFE_root` is gone, so query by role):

```tsx
// client/__tests__/namedControls.test.tsx
import { render, screen, within } from "@testing-library/react-native";
import SettingsScreen from "@/app/(main)/(tabs)/settings";

function unnamedButtons() {
  return screen.queryAllByRole("button").filter(
    (button) =>
      !button.props.accessibilityLabel &&
      !button.props["aria-label"] &&
      !button.props["aria-labelledby"] &&
      within(button).queryAllByText(/\S/).length === 0
  );
}

it.each([["settings", SettingsScreen]])("%s names every button", async (_, Screen) => {
  await render(<Screen />);
  expect(unnamedButtons()).toHaveLength(0);
});
```

Add each screen with an icon-only control to the table. The test must pass on the old version and keep passing after step 3.

### 3. The bump

```sh
bun add @mrmeg/expo-ui@^0.29.1
bun install --frozen-lockfile     # the lockfile is now consistent
test -f node_modules/@mrmeg/expo-ui/dist/design-system.json   # the lint plugin reads it
```

Commit `package.json` and `bun.lock` alone. Typecheck now fails wherever the app passes a Lucide component or an unregistered name; steps 4 to 6 fix that.

### 4. Seed the icon manifest

`Icon` draws glyph data the app registers; 19 names are built in and `IconName` covers those plus the app's own.

```sh
bunx expo-ui-icons init           # writes client/icons.json and client/icons.generated.ts
bun run typecheck                 # lists names that are not registered
bunx expo-ui-icons add <name...>  # add each reported name, then rerun typecheck
```

What `init` finds: double-quoted kebab-case literals after `name` or `icon` with `=` or `:` (`name="search"`, `icon={"bell"}`, `{ icon: "bell" }`) in `app/`, `client/` and `shared/`, skipping tests, `__tests__`, `__mocks__` and `*.generated.ts`. It reports alias names it skipped (`home → house`); use the canonical name. It refuses to overwrite an existing manifest without `--force`.

What it misses, so grep for them and `add` by hand:

- Object literals under other keys (`{ glyph: "map-pin" }`, `{ iconName: "flag" }`), single-quoted or template-literal names.
- Names built at runtime (`` `signal-${level}` ``, `STATUS_ICON[status]`). List every value of the map in `add`, type the map as `Record<Status, IconName>`, and narrow untrusted strings with `isIconName(value)` from `@mrmeg/expo-ui/components/Icon`.
- Names that reached the app through `as=` or `component=` (step 6).

`add` resolves an alias to its canonical name and rejects names that are not in the shipped Lucide snapshot (1.57.0 in 0.29.1). Options: `--manifest <path>` (default `client/icons.json`), `--out <path>` (default `client/icons.generated.ts`).

### 5. Register the icons

Root layout, at module scope (not in a component or effect, so the server render, the first client render and the crash fallback all draw icons):

```tsx
// app/_layout.tsx (or the root layout module it renders)
import { registerIcons } from "@mrmeg/expo-ui/components/Icon";
import { appIcons } from "@/client/icons.generated";

registerIcons(appIcons);
```

Jest setup, in a `beforeAll` with lazy `require`s, so a test file's own `jest.mock(...)` calls bind before `Icon` loads:

```ts
// test/setup.ts
beforeAll(() => {
  const { registerIcons } = require("@mrmeg/expo-ui/components/Icon");
  const { appIcons } = require("@/client/icons.generated");
  registerIcons(appIcons);
});
```

An unregistered name renders nothing and warns once in development: `Icon: "x" is not a registered icon`.

### 6. `as=` and `component=` → `name`

App wrappers that take a Lucide component (`<AppIcon as={Search} />`, `<Icon component={ChevronRight} />`, `icon: Bell` in a config array) become names:

```tsx
// before
import { ChevronRight } from "lucide-react-native";
<Icon component={ChevronRight} size={16} color="mutedForeground" />
// after
<Icon name="chevron-right" size={16} color="mutedForeground" />
```

Type config arrays as `IconName` (`{ icon: "bell" as const }` or `icon: IconName`). Keep `component` only for non-Lucide art (a brand logo SVG). `ToggleIcon` and `ToggleGroupIcon` take `IconProps`, so `name` works there too. An app with many `as=` call sites rewrites them before running `init`, so the scan sees the names.

### 7. Drop Lucide

```sh
grep -rn "lucide" app client shared test jest.config.* package.json   # no hits left except docs
bun remove lucide-react-native
```

Also delete: the `lucide-react-native` entry in Jest `moduleNameMapper` or `transformIgnorePatterns`, any mock of `@mrmeg/expo-ui/components/iconRegistry.generated` (that export is gone), and `@expo/vector-icons` if tab icons were its last use (`tabIcons` in `client/icons.json`, then `bunx expo-ui-icons tabs`; it needs `rsvg-convert`, the check does not).

### 8. `--check` in CI

Add the drift checks to the app's validate job (or its `verify` script) so a name added to `icons.json` without regenerating fails the build:

```sh
bunx expo-ui-icons --check        # exit 1 if client/icons.generated.ts is missing or stale; writes nothing
bunx expo-ui-icons tabs --check   # only for apps with NativeTabs tabIcons
```

After any later kit bump that moves the Lucide snapshot, rerun `bunx expo-ui-icons` (and `tabs`) and commit the output.

### 9. Settings rows: `ThemeSelector`, `ItemGroup` / `Item`

Replace hand-rolled theme pickers (three radio rows, a `SegmentedControl`, a `Select`, a `ToggleGroup`) with one row holding `ThemeSelector`, bound to `useThemeStore`:

```tsx
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { ThemeSelector } from "@mrmeg/expo-ui/components/ThemeSelector";
import { useThemeStore } from "@mrmeg/expo-ui/state";

<ItemGroup title={t("settings.preferences")}>
  <Item>
    <ItemContent>
      <ItemTitle>{t("settings.themeTitle")}</ItemTitle>
      {userTheme === "system" && <ItemDescription>{t("settings.matchesDevice", { scheme })}</ItemDescription>}
    </ItemContent>
    <ItemActions>
      <ThemeSelector labels={{ system: t("settings.theme.system"), light: t("settings.theme.light"), dark: t("settings.theme.dark") }} />
    </ItemActions>
  </Item>
</ItemGroup>
```

Pass translated `labels`: they name each segment for screen readers. Show "matches device" only for the system preference. Move every other settings and profile row onto `ItemGroup` + `Item`; delete manual dividers, bordered row panels and per-row `Card`s. The row title names a trailing `Switch` / `Checkbox` / `Toggle`, so those need no label of their own. The template's `app/(main)/(tabs)/settings.tsx` is the reference screen.

### 10. `withAlpha`, not hex-suffix alpha

On web every `theme.colors.*` value is `var(--c-*)`, so `theme.colors.primary + "20"` is invalid CSS and the tint silently disappears (native still shows it, which hides the bug).

```ts
import { withAlpha } from "@mrmeg/expo-ui/hooks";   // also returned by useTheme()
backgroundColor: withAlpha(theme.colors.primary, 0.12)
```

Find them, then keep them out with a source-scan test:

```sh
grep -rnE "colors\.[A-Za-z]+ *\+ *[\"'\`]" app client shared
```

```ts
// client/__tests__/noHexAlpha.test.ts
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const HEX_ALPHA = /colors\.\w+\s*\+\s*["'`]/;

it("never appends hex alpha to a theme token", () => {
  const hits = ["app", "client", "shared"].flatMap((dir) =>
    (readdirSync(dir, { recursive: true }) as string[])
      .filter((file) => /\.tsx?$/.test(file) && !file.includes("__tests__"))
      .flatMap((file) =>
        readFileSync(join(dir, file), "utf8")
          .split("\n")
          .flatMap((line, i) => (HEX_ALPHA.test(line) ? [`${dir}/${file}:${i + 1}`] : []))
      )
  );
  expect(hits).toEqual([]);
});
```

### 11. Validation checklist

- [ ] `bun install --frozen-lockfile` passes; `git diff --stat` shows only the files this migration meant to touch.
- [ ] `grep -rn lucide app client shared test package.json` is empty; `@mrmeg/expo-ui` resolves to 0.29.1 (`bun pm ls | grep expo-ui`).
- [ ] `bun run typecheck`, `bun run lint` (and `bun lint:ui` where the app has it), `bun run test:ci` (or the app's CI test script) pass, including the named-controls and hex-alpha guards.
- [ ] `bunx expo-ui-icons --check` (and `tabs --check` with NativeTabs) passes and is wired into CI.
- [ ] Web: `bun run build && bun run start`; every route draws its icons in the server HTML, the theme row switches System / Light / Dark, tinted surfaces keep their tint in both schemes, and the console has no `is not a registered icon` warning or hydration warning.
- [ ] Native: a dev build on iOS and Android; icons render on every tab, VoiceOver / TalkBack name every icon-only control, and the crash fallback (throw from a screen in development) draws its icons and reports to Sentry.
- [ ] Screenshots re-checked where 0.28 changed shadows, skeletons or fonts.
