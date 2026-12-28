# @mrmeg/expo-ui

Reusable Expo and React Native UI primitives: design tokens, a theme store, and
a universal component library for iOS, Android, and web. MIT licensed.

**Status:** on npm.

```sh
bun add @mrmeg/expo-ui
```

```tsx
import { Button, ButtonText } from "@mrmeg/expo-ui/components/Button";
```

Mount `UIProvider` and call `useResources()` once at the app root
([App Startup](#app-startup)); the peers are under [Install](#install), and
each component family has a doc in [`docs/components/`](docs/components/index.md).

## For LLMs And Coding Agents

Agent docs ship in the tarball: `llms.txt` (the few cross-cutting rules, which
`expo-ui-agents` inlines into the app's `AGENTS.md`), `LLM_USAGE.md` (app setup,
theme, screen layout and the component index), `docs/components/<Family>.md`
(one file per family), and `llms-full.md` (all of them in one file).

`@mrmeg/eslint-plugin-expo-ui` turns the theme and text rules into diagnostics
at the call site: raw colors, off-scale spacing and radius, appearance overrides
on package components, and raw primitives that have a wrapper here. It reads
`@mrmeg/expo-ui/design-system.json` from the installed release, so its messages
quote that release's tokens, presets and sizes. Its first npm release is
pending, so until then nothing checks these rules in an app. Config:
[`../lint/README.md`](../lint/README.md).

## Agent Setup

An agent follows the rules already in its context far more reliably than rules
it has to decide to go and read. `expo-ui-agents` puts them there: it writes a
marked section into the app's root `AGENTS.md` with the version of each
installed `@mrmeg` package, its `llms.txt`, and the paths of its
version-matched docs in `node_modules`.

```sh
bunx expo-ui-agents           # write or refresh the section (creates AGENTS.md if absent)
bunx expo-ui-agents --check   # CI, after install: exit 1 when the section is missing or stale
```

Rerun it after upgrading a package. A first run inserts the section before
`## Agent Workflow` (or appends it), a rerun replaces it in place, and the rest
of the file stays as it was; `--help` lists the options.

## Install

```sh
bun add @mrmeg/expo-ui
```

Tested hosts: Expo SDK 56–58, React 19.2–19.3, React Native 0.85–0.88, React Native
Web 0.21. Install these peers at the versions your Expo SDK recommends: `expo`,
`@expo/ui`, `expo-font`, `expo-haptics`, `react`, `react-native`,
`react-native-web`, `react-native-gesture-handler`,
`react-native-keyboard-controller`, `react-native-reanimated` (`>=4.3.0 <5.0.0`),
`react-native-safe-area-context`, `react-native-screens`,
`@react-native-async-storage/async-storage`, `zustand`. Reanimated is native
code with a `react-native-worklets` partner, installed together at the
versions your SDK pins (4.3.1 on SDK 56, 4.5.1 on SDK 57, 4.7.1 on SDK 58):
`npx expo install react-native-reanimated react-native-worklets`.
`react-native-keyboard-controller` already requires it, so most native apps
have it; see [Motion](#motion) for the app-side setup. `Icon` draws SVG, so
also install `react-native-svg` (a native module, pinned by your SDK):
`npx expo install react-native-svg`. The icons themselves are
[Lucide](https://lucide.dev/icons) glyph data the package ships and renders;
no icon library is a peer (see [Icons](#icons)).

The media components are subpath imports (`@mrmeg/expo-ui/components/Video`),
never part of the `components` barrel or the root, so an app that does not use
them installs and bundles none of their peers. Install the ones for the
components you import, with `npx expo install`:

| Component | Optional peers |
|---|---|
| `Image`, `MediaTile`, `UploadQueue` | `expo-image` |
| `Video`, `MediaViewer` | `expo-video` and `expo-image`, which draws the poster |
| `AudioPlayer` | `expo-audio` and `expo-image`, which draws the artwork |
| `MediaGrid`, `MediaSelectionBar`, `MediaControlButton`, `MediaScrubber` | none |

`expo-audio` adds native code: rebuild your dev client after installing it.

`Glass` (`@mrmeg/expo-ui/components/Glass`) blurs with two more optional peers,
`expo-blur` and `expo-glass-effect` (Liquid Glass on iOS 26). Without them
every import still works, and `Glass` draws its translucent `solid` fill, as it
does with Reduce Transparency on. The packages load only when a `Glass` draws.

`@rn-primitives/*` are package dependencies, not peers, and the Allo font files
ship inside the package (see [Bundled fonts](#bundled-fonts)). No font package
is a dependency: `@expo-google-fonts/inter` and `@expo-google-fonts/geist` are
for an app that opts into those presets (see [Keep the old look](#keep-the-old-look)
and [Sans preset: Geist](#sans-preset-geist)). Overlay and collapse transitions
run on Reanimated 4 on native (CSS transitions and shared values, imported only
in `.native` files) and on plain CSS through react-native-web on web, with no
animation library in the web bundle; the older components still use React
Native's core `Animated` (see [Motion](#motion)). `BottomSheet`, `Slider`, and
`SegmentedControl` render native `@expo/ui` controls (`SegmentedControl` is
native except `size="lg"`, which the kit draws). i18n is optional.

Upgrading an app that already has it: [`docs/upgrading.md`](https://raw.githubusercontent.com/mrmeg/expo-template/main/docs/upgrading.md).

## Imports

```tsx
import { Button, StyledText, UIProvider } from "@mrmeg/expo-ui/components";
import { Button as ButtonDirect } from "@mrmeg/expo-ui/components/Button";
import { colors, spacing, typography } from "@mrmeg/expo-ui/constants";
import { colors as colorsDirect } from "@mrmeg/expo-ui/constants/colors";
import { useResources, useStyles, useTheme } from "@mrmeg/expo-ui/hooks";
import { useTheme as useThemeDirect } from "@mrmeg/expo-ui/hooks/useTheme";
import { globalUIStore, notify, ThemeColorScope, useThemeStore } from "@mrmeg/expo-ui/state";
import { configureExpoUiI18n, hapticLight } from "@mrmeg/expo-ui/lib";
import { translateText } from "@mrmeg/expo-ui/lib/i18n";
// The root barrel re-exports the whole public surface:
import { Button, colors, notify, UIProvider, useTheme } from "@mrmeg/expo-ui";
```

Importable paths: root, `components`, `components/*`, `constants`,
`constants/*`, `hooks`, `hooks/*`, `state`, `state/*`, `lib`, `lib/*`,
`fonts/allo-friendly`, `fonts/allo-round`, and `jest-setup` for Jest's
`setupFiles` only (see [Motion](#motion)). Never import from
`dist/*` or a source checkout path. `lib/*` (from 0.48.0) is each module of
`lib` on its own, such as `lib/i18n` or `lib/mediaTime`, for code that should
not load the whole `lib` barrel: every module the barrel exports, plus
`lib/mediaZoom` and `lib/webFullscreen`, which the barrel leaves out. The
package's other internal modules are not importable.

The package declares `sideEffects`: only `state/themeStore` does work at import
time (on native it loads the saved theme and starts the OS color-scheme
and contrast listeners). A bundler that tree-shakes (Expo with `EXPO_UNSTABLE_TREE_SHAKING=1`,
esbuild, Rollup, webpack) keeps only the modules a barrel import actually uses,
so `import { Button } from "@mrmeg/expo-ui"` costs about what the
`components/Button` deep import does. Metro without tree shaking bundles
everything a file imports, so the deep imports stay the smaller choice there.

## App Startup

Call `useResources()` once near the Expo app root before hiding the splash
screen, and mount `UIProvider` once near the root. On native, mount
`react-native-keyboard-controller`'s `KeyboardProvider` above `UIProvider` so
the package's root keyboard avoidance works.

```tsx
import { ThemeProvider } from "expo-router";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { UIProvider } from "@mrmeg/expo-ui/components";
import { colors } from "@mrmeg/expo-ui/constants";
import { useResources, useTheme } from "@mrmeg/expo-ui/hooks";

export default function RootLayout() {
  const { scheme } = useTheme();
  const { loaded } = useResources();

  if (!loaded) return null;

  return (
    <ThemeProvider
      value={{
        dark: colors[scheme ?? "light"].dark,
        colors: colors[scheme ?? "light"].navigation,
        fonts: colors[scheme ?? "light"].fonts,
      }}
    >
      <KeyboardProvider>
        <UIProvider>
          {/* App navigation goes here. */}
        </UIProvider>
      </KeyboardProvider>
    </ThemeProvider>
  );
}
```

On web with server rendering, tell the kit the visitor's scheme for the first
render: `<InitialSchemeProvider scheme={cookieScheme}>` around the root layout
(or `<UIProvider initialScheme>` when nothing above it reads the theme; without
the prop, `UIProvider` keeps the scheme of the provider around it), where
`cookieScheme` is `"light"` / `"dark"` read from the same cookie on the server
and the client — see the template's `shared/ssrColorScheme.ts`. `useTheme()`
paints it until the persisted preference has loaded.

A Radix-backed overlay (`Select`, `DropdownMenu`, `Popover`) inside a
server-rendered route logs a `useId` hydration mismatch in development, because
Expo Router's server renders the app inside `+html.tsx` while the client
hydrates `#root`. Wrap that subtree in `<Hydrated fallback={…}>` (from
`@mrmeg/expo-ui/components`): the fallback holds the layout in the server HTML
and the children mount in the first client render. Keep content that must be
server-rendered outside the gate. `Tabs`, `Accordion` and `Collapsible` can be
server-rendered as they are: from 0.48.0 each trigger and its panel carry the
kit's own pair of ids, which match in the server HTML, after hydration and when
a panel opens later. A trigger's `aria-controls` is written once its panel has
mounted, so the server HTML has none, and an `id`, `aria-controls` or
`aria-labelledby` you pass yourself wins. `Accordion` still logs the mismatch
in development, for the hidden button its web primitive renders beside each
trigger.


On iOS a light or dark choice also goes to `Appearance.setColorScheme`, so the
native tab bar, the native `Slider`, the keyboard and alerts match the app when
the phone is set to the other theme; `"system"` follows the phone again. To
follow the phone, store `"system"`, not a copy of React Native's
`useColorScheme()`, which reports the app's choice while one is set. A native
stack's clock and status icons need one option on the root `Stack`; see
[StatusBar](docs/components/StatusBar.md).

`UIProvider` is required before `Dialog`, `AlertDialog`, `BottomSheet`,
`Drawer`, `DropdownMenu`, `Popover`, `SelectContent`, `Tooltip`, and package
notifications.

| `UIProvider` prop | Default | Effect |
|---|---|---|
| `notification` | `true` | Mounts the `Notification` renderer for `notify` / `globalUIStore` |
| `portalHost` | `true` | Mounts the default `@rn-primitives` portal host |
| `statusBar` | `true` | Mounts the theme-aware `StatusBar`. On iOS a native stack also needs [`statusBarStyle`](docs/components/StatusBar.md) |
| `keyboardAvoiding` | `true` native, `false` web | Wraps children in `KeyboardAvoidingView` |
| `keyboardAvoidingProps` | — | Forwarded to that root wrapper |
| `haptics` | the current setting | Which controls vibrate on iOS and Android: `"off"`, `"selection"` or `"all"`. See [Press feedback and haptics](#press-feedback-and-haptics) |
| `initialScheme` | from the provider around it | Web: `"light"` or `"dark"`, the scheme of the server render and the first client render |
| `screenBackdrop` | `null` | Drawn behind every `Screen` below, such as an `AmbientGlow`. `<Screen backdrop={null}>` opts one out |
| `webDocumentScroll` | `false` | Web: the browser scrolls the page instead of a `ScrollView` per screen — see [Web document scrolling](#web-document-scrolling) |

For a subtree with custom keyboard behavior, use `KeyboardAvoidingView`
directly (`behavior`, `automaticOffset`, `contentContainerStyle`,
`keyboardVerticalOffset`).

### Web setup

Web needs two more pieces, because every web theme color is a CSS variable
(see [Web theming is CSS variables](#web-theming-is-css-variables)) and the
theme store boots at `"system"`/light so the first client render matches the
server-rendered or exported HTML:

1. **`app/+html.tsx`: define the variables.** Put `getThemeCssVariables()` (from
   `constants`) in the document's global `<style>`, passing the same overrides
   you give `setColors` if you re-brand. Without it every `var(--c-*)` color is
   unset. A blocking inline script that stamps `data-theme` on `<html>` from
   the persisted preference (`THEME_STORAGE_KEY`, from `state`) or
   `prefers-color-scheme` makes the first frame paint in the visitor's scheme
   before any JS runs. Stamp `data-contrast` in the same script, from
   `CONTRAST_STORAGE_KEY` or `prefers-contrast: more` (see [Contrast](#contrast)),
   so the first frame paints at the right contrast too.
2. **Root layout: sync the store after the first commit.** Call
   `syncThemeFromEnvironment()` (from `state`) in a top-level `useEffect` and
   return its result as the cleanup. It reads the persisted preference and
   starts following the OS color scheme. Never call it during render or at
   module scope: the server has no `window`, and reading it while hydrating
   would disagree with the markup. It is safe to call more than once
   (StrictMode's double effects, several roots): the calls share one OS
   listener, and each cleanup releases only its own call. `UIProvider` does not
   call it. A web app that skips it stays on the boot default until the user
   picks a theme. Native loads the preference and follows the OS at startup, so
   the call is optional there.

```tsx
// app/+html.tsx (head)
import { getThemeCssVariables } from "@mrmeg/expo-ui/constants";

<style>{`${getThemeCssVariables()} body { background-color: var(--c-background); }`}</style>

// Root layout
import { useEffect } from "react";
import { syncThemeFromEnvironment } from "@mrmeg/expo-ui/state";

useEffect(() => syncThemeFromEnvironment(), []);
```

### Web document scrolling

Mobile browsers collapse their toolbars only when the page itself scrolls,
never for a `ScrollView` inside a viewport-high box. `<UIProvider
webDocumentScroll>` (off by default; pass the same value on server and client)
switches web to the page scrolling:

- It adds one stylesheet to the head (`getWebDocumentScrollCss()`, a React 19
  style resource). It undoes the `height: 100%` and `body { overflow: hidden }`
  of Expo's `ScrollViewStyleReset`, keeps `#root` at least `100dvh`, and puts
  every element containing a page back in normal flow
  (`#root div:has([data-document-scroll-page])`), so a navigator's
  absolutely positioned screen grows with its page. Hidden screens stay
  `display: none`.
- `Screen scroll` renders that page: a frame `View` (`style`, `testID`) around
  a content `View` (`contentContainerStyle` plus the insets), marked with
  `data-document-scroll-page`, and no scroll view. `scrollProps` and
  `scrollComponent` apply on native only; on web listen on `window`.
- `Dialog`, `AlertDialog`, the overlay `Drawer`, `MediaViewer` and
  notifications cover the viewport with `position: fixed` wherever the page is
  scrolled. The overlay `Drawer` and `MediaViewer` lock the page while open
  (`useWebDocumentScrollLock`); the Radix-backed overlays lock it themselves.
  The lock writes only `<html>`: its `overflow`, a right padding (the
  scrollbar it hides) and `data-document-scroll-locked`, under which the
  stylesheet keeps `<body>` `overflow: visible`, so a Radix dialog on top
  cannot make body a scroll container for sticky bars to stick to. It never
  writes `<body>`, where `@expo/ui`'s BottomSheet and Radix keep theirs, so
  they open and close in any order without restoring each other's styles.
  With classic scrollbars, closing whichever opened first while the other
  stays open widens the page by the scrollbar's width until the other closes;
  closing the top one first shifts nothing.
- Safari on iPhone (seen on iOS 27.2) tints the status-bar and toolbar areas
  from the outermost fixed element at the window's edge, reading its
  background colour when that element appears. So the overlay `Drawer`'s fixed layer is its dim, faded as
  a whole with the panel inside, as a `Dialog`'s overlay is. Build your own
  window-covering overlay the same way: one fixed element, its background set
  from the first render, its content inside, faded with `opacity`.
- An overlay's content is not the page: `Dialog`, `AlertDialog`, `Drawer`
  (overlay and rail), `BottomSheet` and `Popover` wrap theirs in
  `WebDocumentScrollOff`, so a `Screen scroll` inside keeps its own
  `ScrollView`. Wrap your own overlay or panel content in it too
  (`useWebDocumentScrollPage()` says whether a `Screen scroll` here becomes
  the page).
- A screen without `Screen scroll` (a `FlatList` screen) keeps its viewport
  box and scrolls inside, as before.

The app does the rest: sticky headers and rails, per-route scroll offsets,
and its own overlays (`webFixedFill` instead of `StyleSheet.absoluteFill`,
`useWebDocumentScrollLock(open)`). The template's
[`docs/server-guide.md`](../../docs/server-guide.md#web-document-scrolling)
walks through all of it. Supports Safari and iOS 16 and later (`overflow-x:
clip`, and `overflow: hidden` that stops touch scrolling), Chrome 105 and
Firefox 121 (`:has()`); native ignores the prop.

### Keyboard dismissal

`DismissKeyboard` owns tap-away dismissal without claiming touches. Its scroll
view uses `keyboardShouldPersistTaps="always"`: RN's `handled` policy can blur
Expo-hosted fields independently when a finger travels without scrolling.
Single-finger dead-space taps dismiss on release; movement past 10 logical units
and multitouch cancel the tap. Real scrolling still dismisses (interactive on
iOS, an explicit scroll-begin handler on Android).

If a form supplies its own ScrollView inside `DismissKeyboard scrollable={false}`
or an app-level `useKeyboardDismissResponder` boundary, use `always` there too.
Avoid nested keyboard-avoiding wrappers; the package reuses `UIProvider`'s owner.
Call `dismissKeyboard()` explicitly from submit handlers.

## Motion

State-driven transitions use one set of `transition*` styles on every
platform. On native, Reanimated 4 runs them on the UI thread (CSS transitions
for opacity and transform, shared values for height); on web, react-native-web
compiles them to plain CSS, so no animation library reaches the web bundle. The
package imports `react-native-reanimated` only from files whose name contains
`.native.` (`lib/MotionView.native`, `hooks/useCollapse.native`); app code that
wants the same split keeps its Reanimated imports in `.native` files too. Press
feedback, `AnimatedView`, `useStaggeredEntrance` and the other older components
still animate with core `Animated`.

A screen is static by default. Animate the one moment per screen that earns it
(a result arriving, a first-run reveal) with `AnimatedView` or
`useStaggeredEntrance`, whose default is a plain fade; never stagger rows or
sections, and never animate every block on mount.

`Dialog`, `AlertDialog`, `Popover`, `DropdownMenu`, `Select` and `Tooltip`
animate out as well as in (on web `Select` and `DropdownMenuSubContent` leave
at once), and `Accordion` and `Collapsible` content animates
its height, all of it instant under the OS reduce-motion setting; the component
docs (`docs/components/`) give each one's behaviour.

**Tokens** (`@mrmeg/expo-ui/constants`). `durations` is `instant` 75, `fast`
150, `normal` 200, `slow` 300, `slower` 500 (ms). `easings` is `enter:
"ease-out"`, `exit: "ease-in"`, `move: "ease-in-out"`. An element entering eases
out; one leaving eases in and runs one duration step shorter than its enter
(`normal` in, `fast` out).

**`MotionView`** (`@mrmeg/expo-ui/lib`, with `MotionStyle`, `MotionViewProps`
and `NativeAnimatedStyle`) is a `View` whose `transition*` styles animate on
both engines. `MotionStyle` keeps to what both accept: `transitionProperty` of
`opacity` or `transform`, plus `height` on web, declared for the view's whole
life (Reanimated ignores a transition whose property is first declared in the
same update as the value change); `transitionDuration` / `transitionDelay` as
`"200ms"` strings; `transitionTimingFunction` as a CSS keyword (Reanimated does
not parse `cubic-bezier(...)`). `onTransitionEnd` fires for the view's own
transitions only, not a descendant's; on native it needs Reanimated 4.6 or
later and never fires before that.

**`usePresence(present: boolean, exitMs: number)`** (`@mrmeg/expo-ui/hooks`)
returns `{ mounted, shown, onTransitionEnd }`: render while `mounted`, style on
`shown`, and pass `onTransitionEnd` to the `MotionView` whose transition ends
the exit. It unmounts on that event, or `exitMs + 100` ms after `present` turns
false when none arrives (the only path on Reanimated before 4.6, SDK 56 and
57); `exitMs <= 0`, or a close before the enter transition has moved
(within two frames of `shown` turning true), unmounts at once.
A subtree present on the first render starts shown, so server markup is in its
final state; one that mounts later starts hidden and is shown two frames later.

```tsx
import { MotionView, type MotionStyle } from "@mrmeg/expo-ui/lib";
import { durations, easings } from "@mrmeg/expo-ui/constants";
import { usePresence, useReducedMotion } from "@mrmeg/expo-ui/hooks";

function Banner({ open, children }: { open: boolean; children: React.ReactNode }) {
  const reduceMotion = useReducedMotion();
  const { mounted, shown, onTransitionEnd } = usePresence(open, reduceMotion ? 0 : durations.fast);
  if (!mounted) return null;

  const style: MotionStyle = {
    opacity: shown ? 1 : 0,
    transitionProperty: "opacity",
    ...(reduceMotion
      ? null
      : {
        transitionDuration: shown ? `${durations.normal}ms` : `${durations.fast}ms`,
        transitionTimingFunction: shown ? easings.enter : easings.exit,
      }),
  };
  return <MotionView style={style} onTransitionEnd={onTransitionEnd}>{children}</MotionView>;
}
```

**`useCollapse(open: boolean, ms: number, options?: { keepMounted?: boolean })`**
(`@mrmeg/expo-ui/hooks`, or `@mrmeg/expo-ui/hooks/useCollapse`, whose
`react-native` export condition picks the native file) returns `{ mounted,
clipStyle, contentStyle, onContentLayout, onClipTransitionEnd }` for an outer
clipping `MotionView` and an inner content `View`. Web stages a CSS `height`
transition; native computes the height from Reanimated shared values on the UI
thread (there `onClipTransitionEnd` does nothing). Both use the `ease-in-out`
curve. `mounted` turns false once a close has run, unless `keepMounted`; `ms`
of 0 opens and closes at once.

```tsx
const collapse = useCollapse(open, reduceMotion ? 0 : durations.normal);
if (!collapse.mounted) return null;

<MotionView style={collapse.clipStyle} onTransitionEnd={collapse.onClipTransitionEnd}>
  <View style={collapse.contentStyle} onLayout={collapse.onContentLayout}>
    {children}
  </View>
</MotionView>
```

### Motion setup

- **Babel.** `hooks/useCollapse.native` is the package's one file with
  worklets. babel-preset-expo adds the worklets plugin when
  `react-native-worklets` is installed and runs it on `node_modules`; an app
  with its own Babel config must keep that plugin, or the hook throws when an
  accordion opens.
- **Static feature flags (recommended).** Add these to the app's
  `package.json`:

  ```json
  "reanimated": {
    "staticFeatureFlags": {
      "DISABLE_COMMIT_PAUSING_MECHANISM": true,
      "ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS": true,
      "IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS": true
    }
  }
  ```

  Reanimated pauses its updates while React commits a render, so without them a
  re-render that lands mid-animation (a tap's own `onPressOut`) freezes a
  transition for a frame and then jumps. They are compile-time flags read at
  `pod install` and Gradle time, so rebuild the native projects after adding
  them; nothing changes on web. They were tested together on Reanimated 4.7.1
  (SDK 58) only: on SDK 56 or 57, first check the names exist in
  `node_modules/react-native-reanimated/src/featureFlags/staticFlags.json`.
- **Jest.** List the kit's setup file in Jest's `setupFiles`:

  ```js
  // jest.config.js
  setupFiles: ["@mrmeg/expo-ui/jest-setup"],
  ```

  It stubs the three peers the kit loads that fail under Jest:
  `react-native-reanimated` (4.7 throws on import under Jest, its own
  `react-native-reanimated/mock` included), the AsyncStorage the theme store
  persists to, and `react-native-keyboard-controller`. In the Reanimated stub a
  plain `View` stands in for `Animated.View`, so CSS transitions never run and
  `onTransitionEnd` never fires (`usePresence` unmounts on its timer), and
  shared values settle at once. A `jest.mock` of your own for any of the three,
  in a later setup file or a test, replaces the kit's. Importing the kit
  calls nothing in Reanimated, so a suite that mocks it another way still loads.

  `dist` is ESM, so the package also goes in the `transformIgnorePatterns`
  allow-list: add `|@mrmeg/expo-ui` inside your pattern's `(?!(...))` group,
  or, on the preset's default, copy jest-expo 58's patterns with it appended.
  With bun's isolated installs the group also needs the store prefix
  (`node_modules/.bun/...`), as `.pnpm` is there for pnpm.

  ```js
  transformIgnorePatterns: [
    "/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation|@mrmeg/expo-ui))",
    "/node_modules/react-native-reanimated/plugin/",
    "/node_modules/@react-native/babel-preset/",
  ],
  ```

## Theme System

```tsx
import { StyleSheet, View } from "react-native";
import { StyledText } from "@mrmeg/expo-ui/components";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";

export function Intro() {
  const { theme } = useTheme();

  return (
    <View style={{ paddingHorizontal: spacing.screenPadding, gap: spacing.sm }}>
      <StyledText semantic="heading">Theme-aware section</StyledText>
      <StyledText semantic="body" style={{ color: theme.colors.mutedForeground }}>
        Uses package tokens instead of hardcoded colors.
      </StyledText>
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border }} />
    </View>
  );
}
```

Sections sit on the screen's 16 pt gutter and end in a hairline, not in a
bordered, shadowed panel; see [Screen layout](#screen-layout).

`useTheme()` returns the active `theme`, resolved `scheme`, persisted
`currentTheme`, `setTheme`, `toggleTheme`, resolved `contrast` with its
`currentContrast` and `setContrast` (see [Contrast](#contrast)), `getShadowStyle`,
`getFocusRingStyle(offset = 2)`, `getContrastingColor`, `getContrastRatio`,
`getTextColorForBackground`, and `withAlpha`. `getShadowStyle(type)` takes
`base`, `soft`, `sharp`, `subtle`, `elevated`, `glass`, `card`, `cardHover`, or
`cardSubtle` and returns a cross-platform `boxShadow` (RN 0.85 and
react-native-web 0.21 deprecate the legacy `shadow*` props). A `glow` preset
also exists, a primary-tinted halo kept for compatibility; it is not for CTAs
or primary buttons. The layers
follow the scheme: in dark the raised presets add a 1px inset white top
highlight to black shadows at real alpha (a faint drop shadow is invisible on a
near-black base); in light it is the shadow alone, at about twice the original
alpha. Only `subtle` follows the `elevation` treatment: the default, `hairline`,
makes it (default Button, Card) a 1px light shadow, and none in dark, where the
1px `border` carries the edge; `layered` gives it the dual-layer shadow above.
The other presets are unchanged.

Semantic tokens on `theme.colors`: `surfaceSunken`, `background`, `foreground`,
`card`, `cardForeground`, `popover`, `popoverForeground`, `text`, `textDim`,
`muted`, `mutedForeground`, `border`, `borderStrong`, `input`, `ring`,
`overlay`, `primary`, `secondary`, `accent`, their `*Foreground` pairs,
`link`, `destructive`, `success`, `warning`. `primary` is the neutral action
color, `secondary` a neutral secondary surface, `accent` the teal highlight
(the selection dot and fills), `link` the teal for link text (Button's `link`
preset, "See all" actions; light `#0F766E`, dark `#5EEAD4`), `input` the edge of
a form control (field, Select, outline Button, OTP cell, unselected
`Toggle` or `ToggleGroup` item; light
`#8E8E8E`, dark `#666666`, 3:1 on `background`, `card` and `popover`), `ring` the
focus outline (a native text field's edge moves to it while focused). The built-in palette is Tailwind's
neutral greys (light text `#0A0A0A`, primary `#171717`, border `#E5E5E5`; dark
background `#0A0A0A`, card `#171717`, muted `#262626`, primary `#E5E5E5`, dim text
`#A4A4A4`).

Surfaces are layered tiers: `surfaceSunken` (app
chrome such as the Drawer rail) < `background` (content) < `card`/`popover`
(raised panels) < `muted` (chips, insets). `border` is the hairline on `background`/`card`; use
`borderStrong` on filled surfaces. `textDim`/`mutedForeground` hold at least
7:1 against `background`/`card` and 6:1 against `muted` in both schemes,
enforced by a package test. If you override `background`, `card`, or `popover`,
re-check them against the template's Surface Lab (`/looks/surface-lab`).

When `currentTheme` is `"system"` the package tracks the OS color scheme and
updates every `useTheme()`/`useStyles()` consumer through the theme store. Do
not add app-level `Appearance` or `matchMedia` listeners for package
components. `THEME_STORAGE_KEY` (from `state`) is the persisted-preference key,
for a pre-boot theme script.

### Contrast

Contrast is a second level on top of light/dark, not a theme: `standard` or
`more`. The preference (`ContrastPreference`, from `state`) is `"system"` by
default, which follows the OS (web `prefers-contrast: more`, iOS Increase
Contrast, Android high text contrast, all through the same shared listener as
the color scheme); `"standard"` and `"more"` force a level. It is persisted
under `CONTRAST_STORAGE_KEY` (`"user-contrast-preference"`).

```tsx
const { contrast, currentContrast, setContrast } = useTheme();
// contrast: "standard" | "more" (resolved); currentContrast: "system" | "standard" | "more"
setContrast("more");
```

`useThemeStore` holds `userContrast`, `systemContrast` (boots as `"standard"`),
`setContrast` and `setSystemContrast`; `resolveContrastPreference(user, system)`
resolves them. Under `more` a few tokens change and the rest inherit the scheme
(`contrastColorOverrides`; `rawMoreContrastColors` is the literal table):

| Scheme | Token | Value |
|---|---|---|
| light | `accent` | `teal700` `#0F766E` |
| light | `warning` | `amber700` `#B45309` |

Dark changes no token: its standard `ring` (`#D4D4D4`) and
`destructiveForeground` (`#171717`) already clear the floors, as does the
standard light `ring` (`#171717`). Under more contrast a floating surface keeps
its border in light as well as its shadow (`useOverlayEdge`).

Tokens the app overrides through `setColors`, `ThemeColorScope` or a look
(`applyLook(classicLook)` sets full palettes) keep the app's value under more
contrast: the app owns those. On web the package writes `html[data-contrast]`
and `getThemeCssVariables()` emits the contrast blocks (an app override for a
token removes it from them); both levels share the same `theme` objects, so
memoized styles do not churn. A settings screen shows the resolved level in a
`Switch`: on toggle call `setContrast(desired === systemContrast ? "system" :
desired)` so landing back on the device's level follows the device again.

`useStyles()` memoizes theme-aware styles; its factory receives
`{ theme, spacing, withAlpha }` and its return also carries the `useTheme()`
helpers.

```tsx
import { useStyles } from "@mrmeg/expo-ui/hooks";

const { styles } = useStyles(({ theme, spacing, withAlpha }) => ({
  content: {
    paddingVertical: spacing.md,
    gap: spacing.sectionSpacing,
  },
  selectedIcon: {
    backgroundColor: withAlpha(theme.colors.primary, 0.12),
    borderRadius: spacing.radiusMd,
  },
}));
```

### Web theming is CSS variables

On web every `theme.colors.*` value resolves to a CSS custom property
(`var(--c-<kebab-token>)`), so styles built from the theme — including HTML
shells baked at export time — re-theme purely in CSS when `html[data-theme]`
changes. Native keeps literal values. Because the references are the same in
both schemes, web shares one object between them (`colors.light.colors ===
colors.dark.colors`), so a scheme switch keeps `theme.colors` identical and
anything memoized on it keeps its result. Re-brand through `setColors`, not by
mutating that object. The package keeps `html[data-theme]` on the resolved
scheme with one store subscription, started by the first `useTheme()` consumer
to mount.

Consequence: hex-suffix alpha (`theme.colors.x + "15"`) does not work. Use
`withAlpha(theme.colors.x, 0.08)`, exported standalone from `hooks` as well as
from `useTheme()`.

`constants` exports the escape hatches:

| Export | Use |
|---|---|
| `getThemeCssVariables(overrides?)` | The `--c-*` (and `--c-*-rgb`) definitions per scheme for a global `<style>` in `+html.tsx`; takes per-scheme brand overrides |
| `rawThemeColors.light` / `.dark` | Literal hex/rgba maps on every platform, for sinks that cannot take `var()` (e.g. `<meta name="theme-color">`) |
| `rawMoreContrastColors.light` / `.dark` | The same literal maps under more contrast (`contrastColorOverrides` merged in) |
| `resolveRawColor(color, scheme, contrast = "standard")` | Maps a `var(--c-*)` color back to that scheme's (and contrast level's) literal; literals pass through |

The React Navigation maps (`colors.<scheme>.navigation`) stay literal on web
too, because @react-navigation parses them with a color library.

### Spacing and density

`spacing` exposes an 8px base scale (`xxs` 2, `xs` 4, `sm` 8, `smd` 12, `md`
16, `mdl` 20, `lg` 24, `xl` 32, `xxl` 48, `xxxl` 64), radii (`radiusNone` 0,
`radiusXs` 4, `radiusSm` 8, `radiusMd` 10, `radiusLg` 14, `radiusXl` 18,
`radius2xl` 24, `radiusFull` 9999), icon sizes (`iconXs` 12, `iconSm` 16,
`iconMd` 24, `iconLg` 32, `iconXl` 48), and the semantic density tokens package
components read from. Prefer the semantic names so a density tune lands
everywhere at once:

| Token | Value | Use |
|-------|-------|-----|
| `screenPadding` | 16 | The one horizontal inset per screen: scroll content, landing blocks, text and forms between row groups |
| `sectionSpacing` | 24 | Gap between screen sections and `ItemGroup`s |
| `cardPadding` | 16 | Inside `Card` and `StatCard` tiles; not a layout inset |
| `dialogPadding` | 20 | `Dialog` and `AlertDialog` content |
| `rowPaddingY` / `rowPaddingX` | 10 / 16 | `Item` rows; `rowPaddingX` is the row's copy of the screen inset |
| `rowGap` | 12 | Gap between row media, content, actions |
| `rowMinHeight` | 40 | Visual row height on web; native rows keep `touchTarget` |
| `formRowMinHeight` | 32 | Checkbox and radio rows on web; native keeps `touchTarget` |
| `touchTarget` | 44 (48 on Android) | Minimum hit area for a control. Every kit control reaches it on native, by row height or by `hitSlop` computed from its drawn size. On web, `Button`, `IconButton`, `Toggle` and `ToggleGroup` items reach it through a transparent hit extender inside the drawn box (react-native-web ignores `hitSlop`). For your own small Pressable: `targetSlopFor`, `verticalSlopFor` and `WebHitTarget` from `@mrmeg/expo-ui/lib` |
| `minTarget` | 24 | Smallest pointer target the kit draws on web (WCAG 2.5.8); `Checkbox`/`RadioGroup` grow their hit box to it around a smaller drawn box |

Controls size themselves from their own `size` prop and ignore these tokens:
`Button` 28/32/40 (`sm`/`md`/`lg`), `TextInput` and `Select` 32/36/40
(`sm`/`md`/`lg`), `Toggle` 32/36/40 (`sm`/`default`/`lg`), `Tabs` 32/36
(`sm`/`md`).

### Screen layout

Phones are narrow, so every nested inset comes out of the content. Screens
built from this package are flat:

- **Start from `Screen`.** `<Screen edges={["bottom"]} scroll>` is the page
  container: safe-area insets on the edges the screen owns (`edges` is
  required — `["bottom"]` under a Stack header, `["top"]` above a tab bar,
  `["top", "bottom"]` headerless, `[]` when the navigator owns both), the one
  horizontal inset, the theme background under all of it. `scroll` puts the
  insets on the `ScrollView`'s content so it scrolls under the island and home
  indicator; `padded={false}` for full-bleed `ItemGroup` rows. Its
  `contentContainerStyle` padding is added to the insets, never replaced.
  Insets come from `useWindowInsets()` (`@mrmeg/expo-ui/hooks`), which also
  covers content the system presents outside the app's `SafeAreaProvider`
  (modals, native sheets), as `Notification`, `Dialog` and `BottomSheet` do.
- **One horizontal inset: `spacing.screenPadding` (16).** Either a container
  pads or its children do, never both. `Item` rows carry the inset themselves,
  so a screen of `ItemGroup`s pads nothing horizontally; text, forms, and
  buttons between the groups pad their own wrapper.
- **No boxes as layout.** Don't wrap a section, a form, or a group of rows in
  a bordered, shadowed, or tinted rounded panel. Separate sections with a
  header, `spacing.sectionSpacing`, or a hairline (`Separator`).
- **Lists and settings are `ItemGroup` + `Item`:** plain full-width rows,
  inset hairlines, no card per row, no border around the group. A `Switch`,
  `Checkbox` or `Toggle` in `ItemActions` takes its accessible name from the
  row's `ItemTitle` (`useItemControlLabel` does the same for a custom control).
- **Forms:** fields span the column, grouped under section headers.
- **Primary content fills the width.** Photos, video, maps, QR codes, and
  charts size to the column (`width: "100%"` plus `aspectRatio`), never a
  fixed size in whitespace.
- **Wide screens cap the column** instead of boxing it:
  `contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center" }}`.
- **`Card` is for** one item in a collection (a feed entry, a grid tile, a
  carousel slide) or a single tappable object. Never nest Cards.

On a 390 pt phone a boxed settings group puts row content 33 pt from each edge
(16 screen + 1 border + 16 row) and leaves 324 pt for it; the flat group puts
it 16 pt in and leaves 358 pt. [`LLM_USAGE.md`](LLM_USAGE.md#screen-layout) has
the rules and [`docs/components/Item.md`](docs/components/Item.md#minimal-examples)
a complete screen.

### Make the decisions

The neutral Refined defaults are a placeholder, not a design. Each app decides,
before it builds screens:

- **Color.** A brand `accent` and `primary` through `setColors`, with the
  neutral ground kept (see [Color overrides](#color-overrides)).
- **Shape.** A deliberate radius per slot through `setShape`: a button radius
  that suits the brand, a card radius to match, a badge as pill or square. Not
  one radius on everything (see [Shape overrides](#shape-overrides)).
- **One distinctive move.** A typeface through `setFonts`, a strong accent
  surface, or a single illustration. Spend it once.
- **Copy.** Sentence case for every button, title and row ("Add item", "Account
  settings"). No em dashes in UI strings. No hype words (seamless, powerful,
  unlock, supercharge).
- **Motion.** Static by default; one earned moment per screen, never per row.
- **Icons.** On a row or empty state only when the icon adds information.

### Color overrides

Colors resolve in three layers, last wins: package defaults (neutral greys/teal) →
global brand (`setColors`) → subtree scope (`ThemeColorScope`). Each override is
`{ light?, dark? }` of `Partial<ThemeColors>`, so you only pass the keys you
re-skin. With no override at either layer, `useTheme()` returns the base theme
by reference — no extra allocation.

```tsx
import { ThemeColorScope, useThemeStore } from "@mrmeg/expo-ui/state";

// One app-wide brand palette.
useThemeStore.getState().setColors({
  light: { primary: "#7c3aed", accent: "#14b8a6" },
  dark: { primary: "#a78bfa", accent: "#2dd4bf" },
});

// Per-subtree palette that must not leak globally: user-created themes,
// preview panes, embeds.
<ThemeColorScope colors={{ light: surveyColors, dark: surveyColors }}>
  <SurveyScreen />
</ThemeColorScope>
```

`ThemeColorScope` is React context: it applies only inside the provider and
unwinds when that subtree unmounts. Nested scopes compose (inner keys win,
outer fill in), and a scoped key beats the global brand inside it.

#### Extending the palette

An app with tokens the package does not have (a brand gold, a chart series)
declares them once on `ThemeColorExtensions`, and they become part of
`ThemeColors` everywhere: `setColors` and `ThemeColorScope` accept them,
`useTheme().theme.colors.brandGold` is typed, and `getThemeCssVariables`
emits a `--c-brand-gold` variable when the overrides you pass it name the
key. No side palette, no cast.

```ts
// theme.d.ts (any file in the app's TypeScript program)
declare module "@mrmeg/expo-ui/constants" {
  interface ThemeColorExtensions {
    brandGold: string;
  }
}

// startup
useThemeStore.getState().setColors({
  light: { primary: "#7c3aed", brandGold: "#c9a227" },
  dark: { primary: "#a78bfa", brandGold: "#ffe066" },
});

// anywhere
const { theme } = useTheme();
theme.colors.brandGold; // string
```

Two things to know. The package ships no value for an extension key, so
provide it in both schemes or it is `undefined` at runtime in the scheme that
lacks it. And on web the built-in tokens are `var(--c-*)` references while
extension values are literals per scheme, so with any override `theme.colors`
is a new object when the scheme changes (the identity caveat every override
already has); the CSS variable from `getThemeCssVariables` is the way to use
an extension token in an HTML shell.

### Shape overrides

`setShape` is the geometry counterpart, grouped per slot. Each slot takes a
`borderRadius`; `button` also takes `withShadow`:

```tsx
// Crisp controls, softer containers, a squarer badge; nothing is a pill.
useThemeStore.getState().setShape({
  button: { borderRadius: spacing.radiusXs, withShadow: false }, // flat, near-square `default` preset
  input: { borderRadius: spacing.radiusXs },                      // TextInput, Select, InputOTP
  card: { borderRadius: spacing.radiusMd },                       // Card, StatCard, bordered EmptyState, SkeletonCard
  dialog: { borderRadius: spacing.radiusMd },                     // Dialog and AlertDialog
  badge: { borderRadius: spacing.radiusSm },                      // squarer badges
});
```

| Slot | Reaches | Package default |
|---|---|---|
| `button` | Button, every preset (`withShadow` only affects `default`), and `ToggleGroup` with `variant="chip"` | `spacing.radiusSm` (8), shadow on |
| `input` | TextInput (`outline` and `filled`; `underlined` stays square), Select trigger, InputOTP cells | `spacing.radiusSm` (8) |
| `card` | Card (surface and pressable focus ring), StatCard, EmptyState with `bordered`, SkeletonCard, and the toasts `Notification` draws | `spacing.radiusLg` (14) |
| `sheet` | BottomSheet top corners, where the platform lets the sheet draw them (web, Android); iOS system sheets keep the system radius | platform |
| `badge` | Badge | `spacing.radiusFull` (pill) |
| `dialog` | Dialog and AlertDialog content | `spacing.radiusLg` (14) |

Precedence is caller-wins: a per-instance `style={{ borderRadius }}` or
`withShadow` prop beats the global override, which beats the package default.
`setShape({})` clears back to the defaults. A component reads its slot with
`useShape(slot)` from `@mrmeg/expo-ui/hooks` and layers the radius after its
static one; `shapeRadius(override)` turns the slot into a `{ borderRadius }`
style or `undefined` for that layering.

### Looks and treatments

The built-in values are the Refined look: Allo, neutral greys, 8 / 14 radius,
hairline elevation. A look bundles colors, fonts, shape, treatments, and the
sans/serif presets into one `Look` value; `applyLook(look)` sets them through
`setColors`, `setFonts`, `setShape`, `setTreatments`, and the preset setters, and
clears any slot the look omits back to the package default. All five come from
`@mrmeg/expo-ui/state`: `Look`, `applyLook`, `refinedLook` (the defaults),
`lumenLook` (Refined with `chrome: "glass"`), and `classicLook` (the pre-0.35
look). Pair `applyLook` with
`getThemeCssVariables(look.colors)` in `+html.tsx` so the first web paint matches.

Treatments are the component styling a color or radius cannot express.
`useThemeStore.getState().setTreatments(overrides)` sets them, `useTreatment(name)`
(from `hooks`) reads one, and `defaultTreatments` / `TreatmentOverrides` are
exported from `state`:

| Treatment | Values (default first) | Changes |
|---|---|---|
| `segmentedSelection` | `"surface"`, `"accent"` | The drawn SegmentedControl's selected segment (web, and `size="lg"`): a raised segment on the `muted` track (`background` in light, `borderStrong` in dark), or an `accent` fill |
| `switchTrack` | `"primary"`, `"accent"` | Switch's on-track: `primary` for both variants, or `accent`, where `variant="ios"` keeps the iOS system green |
| `eyebrow` | `"sentence"`, `"uppercase"` | The `eyebrow` role: 13 medium as written, or 12 semibold uppercase with +0.08em tracking |
| `focusRing` | `"soft"`, `"offset"` | Web focus ring: a 3px `ring` halo at 50%, drawn stronger where a lighter `ring` needs it to reach 3:1 on `background` (a `ring` under 3:1 when solid cannot), or a 2px `background` gap plus a 2px `ring` |
| `elevation` | `"hairline"`, `"layered"` | Only the `subtle` shadow: a 1px light shadow (none in dark), or the dual-layer shadow with the dark top highlight |
| `chrome` | `"solid"`, `"glass"` | Read by the host app, not the kit: its tab bar, top bar and headers as `Glass`, and an `AmbientGlow` behind its screens' tops |
| `surface` | `"flat"`, `"lit"` | `Card` (the `default` variant) and `Drawer` panels: flat fills, or a soft `accent` light from their top (a band behind a drawer's header), with a 1px top highlight on cards in dark. `useLitSurface` lights an app's own surface the same way |

```tsx
import { applyLook, refinedLook, useThemeStore } from "@mrmeg/expo-ui/state";
import { useTreatment } from "@mrmeg/expo-ui/hooks";

useThemeStore.getState().setTreatments({ eyebrow: "uppercase" }); // one treatment
applyLook({ ...refinedLook, id: "brand", name: "Brand", treatments: { switchTrack: "accent" } });
const selection = useTreatment("segmentedSelection"); // "surface" | "accent"
```

The template's Looks section (`/looks`, then `/looks/<id>` per look) previews
Refined, Classic, Meridian, Glass, and Editorial across the app and shows each
one's colors, type, shape, treatments, and snippet. Three tools sit under it:
the Themed Showcase (`/looks/themed-showcase`), the Surface Lab
(`/looks/surface-lab`), and the Material Lab (`/looks/material-lab`).

#### A subtree in another look

`LookScope` (from `state`) renders the kit components inside it with one look,
whatever the app applied with `applyLook`, `setColors`, `setFonts`,
`setShape` or `setTreatments`. The look is `refinedLook`, the package default,
unless you pass `look`. Outside the scope the app's look holds. Use it for a
screen that carries its own theme, such as a storefront in a shop's colors: the
scope gives the default shapes and type, and a `ThemeColorScope` inside it
gives the colors.

```tsx
import { LookScope, ThemeColorScope } from "@mrmeg/expo-ui/state";

<LookScope>
  <ThemeColorScope colors={shop.colors}>
    <ShopScreen />
  </ThemeColorScope>
</LookScope>
```

It follows `applyLook`'s rules: a slot the look leaves out is the package
default, and a look without `serif` keeps the app's serif. The scheme, the
contrast level and the app's own extension tokens still come from the app. A
`ThemeColorScope` above the `LookScope` does not reach in. A look's `sans`
faces must already be loaded, as for `applyLook`. On web the scope's colors are
literal values rather than `var(--c-*)`, since the CSS variables carry the
app's look. `useLookScope()` returns the scope's look, or null outside one.

#### Keep the old look

Call `applyLook(classicLook)` once at startup, and load Inter as well (it is an
opt-in preset now; see [Bundled fonts](#bundled-fonts)). The step-by-step
migration (native font map, web first paint, navigation fonts) is in the
[0.35.0 CHANGELOG entry](CHANGELOG.md#migrating-keep-the-old-look).

### Press feedback and haptics

Every pressable shares one pressed look: a 0.97 scale (0.92 on small controls)
plus `interaction.pressedOpacity` (0.85) on filled surfaces, and
`interaction.disabledOpacity` (0.5) when disabled — both from
`@mrmeg/expo-ui/constants`. Under the OS reduce-motion setting the scale stays
at 1 and only the opacity signals the press.

Haptics are one provider-level setting, read at event time:

```tsx
<UIProvider haptics="all">…</UIProvider>
// or, from startup code:
import { setHaptics } from "@mrmeg/expo-ui/state";
setHaptics("all");
```

| `haptics` | Fires on |
|---|---|
| `"off"` | nothing |
| `"selection"` (default) | state changes: Switch, Checkbox, RadioGroup, Slider, Toggle, ToggleGroup, SegmentedControl, ThemeSelector, and a TextInput's clear button |
| `"all"` | selection plus a light tap on press-in for Button, pressable Card and Item, and `useScalePress` consumers |

Two ways to disable a `Button`. `disabled` swallows presses, skips the scale
and haptic, dims, and leaves the web tab order — for actions that cannot run.
`aria-disabled` (or `accessibilityState={{ disabled: true }}`) is announced
and dimmed the same way but stays focusable and pressable, so the press can say
why: a required question's "Next", a "Publish" without a title. Prefer it
whenever the user could otherwise wonder why nothing happens.

```tsx
<Button text="Publish" aria-disabled={!title} onPress={() => (title ? publish() : notify.info("Add a title first"))} />
```

Two keyboard rules for a `Pressable` of your own on web. react-native-web
presses on Space only when the element is a `<button>`, so a custom `radio`,
`tab`, `checkbox` or `option` needs `webSpacePress()`; and `focusable={false}`
does not take a `Pressable` out of the Tab order, `tabIndex={-1}` does.

```tsx
import { webSpacePress } from "@mrmeg/expo-ui/lib/webSpacePress";

<Pressable accessibilityRole="radio" aria-checked={on} onPress={choose} {...webSpacePress()} />
```

Web never vibrates. A single `Button` can force either way with `haptic`
(`<Button haptic />`, `<Button haptic={false} />`); `useScalePress({ haptic })`
takes `true` (always), `false` (never) or `"setting"` (the default, follows the
provider). `hapticSuccess()` from `@mrmeg/expo-ui/lib` is there for completion
moments the app owns.

## Typography

```tsx
import { BodyText, CaptionText, HeadingText, StyledText } from "@mrmeg/expo-ui/components";

<HeadingText>Settings</HeadingText>
<BodyText>Manage your account.</BodyText>
<CaptionText>Changes sync automatically.</CaptionText>
<StyledText semantic="label" tx="common.email" />
```

`StyledText` props:

- `semantic`: `title`, `heading`, `subheading`, `body`, `caption`, `label`, `eyebrow`
- `size`: `xs`, `sm`, `base`, `body`, `lg`, `xl`, `xxl`, `display`
- `fontWeight`: `light`, `regular`, `medium`, `semibold`, `bold`
- `italic`: a real italic face where the family has one (an app's `setFonts`
  `italic` map, or the Newsreader serif preset below), otherwise
  `fontStyle: "italic"` and the platform synthesizes the slant. The Allo cuts
  are upright only, so `italic` on the sans face is always synthesized (Inter,
  the classic preset, has a real 400 italic on web only)
- `variant`: `sansSerif`, `serif`, `mono`
- `align`, `text`, `tx`, `txOptions`
- `selectable`: defaults to `true` on iOS and web and to `false` on Android
  (0.27.0), where a selectable `Text` is focusable and takes focus and the IME
  from an active input. Opt copyable content in per element with `selectable`
  (codes, addresses, chat bubbles). Package controls disable it on every
  platform for labels and interactive chrome where accidental drag selection
  would feel broken.

For app-owned `Pressable` labels, still set `selectable={false}` on the nested
`StyledText` so iOS and web show no selection cursor on control chrome. Ordinary
readable text keeps selection on iOS and web; on Android it selects only when
opted in.

Aliases: `DisplayText`, `TitleText`, `HeadingText`, `SubheadingText`,
`BodyText`, `CaptionText`, `LabelText`, `EyebrowText`, `MonoText` (code, IDs,
tabular figures), `SerifText`, `SansSerifText`, `SerifBoldText`,
`SansSerifBoldText`. `TextClassContext`, `TextColorContext`,
`TextStyleContext`, and `TextSelectabilityContext` are advanced exports package
controls use to pass nested text styling and control-label selectability. Import
them from `@mrmeg/expo-ui/components/StyledText.context`; the barrel leaves them
out.

`tx` is opt-in. Without a configured translator it renders its fallback text if
provided, otherwise the key; package-owned defaults such as notification titles
use readable fallbacks. Connect an existing i18n setup once at startup:

```tsx
import { configureExpoUiI18n } from "@mrmeg/expo-ui/lib";
import { i18n } from "./i18n";

configureExpoUiI18n((key, options) => i18n.t(key, options));
```

If the translator returns `undefined`, an empty string, or the key itself (as
`i18next` does when a key is missing), the kit uses its English fallback. A
prop passed directly to a component always wins over the key, for a name that
fits one place ("Clear search" on a search field): `accessibilityLabel` on a
part that is one control (`Drawer.Close`, `BottomSheet.Close`,
`BottomSheet.Handle`, `InputOTP`, `MediaScrubber`), a `…Label` prop where a
component has several (`TextInput`'s `clearLabel`, `showPasswordLabel`,
`hidePasswordLabel` and `errorLabel`, `BottomSheet`'s `closeLabel`,
`Drawer.Content`'s `backdropLabel`, `InputOTP`'s `cellLabel`,
`MediaTile`'s, `MediaSelectionBar`'s and `UploadQueue`'s labels), `requiredHint`, or
`ThemeSelector`'s `labels`. `Alert.show` takes `buttons`, and `ErrorBoundary`
a `FallbackComponent`.

#### Translation keys

Every built-in label, hint, status message, and announcement the kit renders or
speaks goes through `configureExpoUiI18n` under these keys:

| Key | English |
|-----|---------|
| `alert.ok` | `OK` |
| `avatar.groupSummary` | `{{count}} avatars` |
| `carousel.slide` | `Slide {{n}} of {{total}}` |
| `carousel.status` | `{{n}} of {{total}}` |
| `drawer.close` | `Close` |
| `drawer.closeDrawer` | `Close drawer` |
| `drawer.collapseSidebar` | `Collapse sidebar` |
| `drawer.expandSidebar` | `Expand sidebar` |
| `errorBoundary.description` | `Try again. If it keeps happening, close and reopen the app.` |
| `errorBoundary.retry` | `Try again` |
| `errorBoundary.title` | `Something went wrong` |
| `input.clear` | `Clear input` |
| `input.error` | `Error` |
| `input.hidePassword` | `Hide password` |
| `input.required` | `required` |
| `input.showPassword` | `Show password` |
| `media.audioError` | `Audio unavailable` |
| `media.audioPlayer` | `Audio player` |
| `media.captionsOff` | `Turn captions off` |
| `media.captionsOn` | `Turn captions on` |
| `media.close` | `Close` |
| `media.counter` | `{{n}} of {{total}}` |
| `media.enterFullscreen` | `Enter full screen` |
| `media.exitFullscreen` | `Exit full screen` |
| `media.hour` | `hour` |
| `media.hours` | `hours` |
| `media.imageError` | `Image failed to load` |
| `media.live` | `Live` |
| `media.loading` | `Loading` |
| `media.minute` | `minute` |
| `media.minutes` | `minutes` |
| `media.mute` | `Mute` |
| `media.next` | `Next` |
| `media.of` | `of` |
| `media.pause` | `Pause` |
| `media.pauseTitle` | `Pause {{title}}` |
| `media.play` | `Play` |
| `media.playbackSpeed` | `Playback speed {{rate}}` |
| `media.playTitle` | `Play {{title}}` |
| `media.previous` | `Previous` |
| `media.queue.clearFinished` | `Clear finished` |
| `media.queue.converting` | `Converting…` |
| `media.queue.convertingPercent` | `Converting {{percent}}%` |
| `media.queue.done` | `Uploaded` |
| `media.queue.failed` | `Failed` |
| `media.queue.more` | `{{count}} more` |
| `media.queue.optimizing` | `Optimizing…` |
| `media.queue.removeTitle` | `Remove {{name}}` |
| `media.queue.retryTitle` | `Retry {{name}}` |
| `media.queue.uploading` | `Uploading…` |
| `media.queue.waiting` | `Waiting` |
| `media.replay` | `Replay` |
| `media.retry` | `Retry` |
| `media.second` | `second` |
| `media.seconds` | `seconds` |
| `media.seek` | `Seek` |
| `media.seekBack` | `Back 10 seconds` |
| `media.seekForward` | `Forward 10 seconds` |
| `media.selection.clear` | `Clear` |
| `media.selection.delete` | `Delete` |
| `media.selection.deleteCount` | `Delete ({{count}})` |
| `media.selection.deselectAll` | `Deselect all` |
| `media.selection.items` | `{{count}} items` |
| `media.selection.selectAll` | `Select all` |
| `media.selection.selected` | `{{count}} selected` |
| `media.tile.delete` | `Delete {{name}}` |
| `media.tile.open` | `Open {{name}}` |
| `media.tile.play` | `Play {{name}}` |
| `media.tile.select` | `Select {{name}}` |
| `media.unmute` | `Unmute` |
| `media.video` | `Video` |
| `media.videoError` | `Video failed to load` |
| `notification.dismiss` | `Dismiss` |
| `notification.error` | `Error` |
| `notification.info` | `Info` |
| `notification.loading` | `Loading` |
| `notification.success` | `Success` |
| `notification.warning` | `Warning` |
| `otp.digit` | `Digit {{n}} of {{total}}` |
| `otp.input` | `Verification code input` |
| `sheet.changeHeight` | `Change sheet height` |
| `sheet.changeHeightHint` | `Moves the sheet to the next snap point` |
| `sheet.close` | `Close` |
| `theme.dark` | `Dark` |
| `theme.light` | `Light` |
| `theme.system` | `System` |

### Bundled fonts

The sans face is [Allo](https://github.com/joshpuckett/allo), one variable font
with weight, roundness and optical-size axes. The package bundles three cuts of
it, each its own family with optical size pinned at 14, so every app on the
package shares one typeface and roundness is the per-app or per-look dial:

| Cut | Roundness | `SansPreset` | Web family | Native families |
|---|---|---|---|---|
| Allo Sharp (default) | 0 | `"allo"` | `"Allo Sharp"` | `AlloSharp_400Regular` … `AlloSharp_700Bold` |
| Allo Friendly | 50 | `"allo-friendly"` | `"Allo Friendly"` | `AlloFriendly_*` |
| Allo Round | 100 | `"allo-round"` | `"Allo Round"` | `AlloRound_*` |

Serif is Georgia by default, or Newsreader through the serif preset below; mono
is the platform system monospace. Inter and Geist are opt-in sans presets the
app supplies (see [Sans preset: Inter](#sans-preset-inter) and
[Sans preset: Geist](#sans-preset-geist)). `SansPreset` is
`"allo" | "allo-friendly" | "allo-round" | "geist" | "inter"`, and
`sansPresetFamilies[preset]` (from `constants`) holds each one's web stack and
native names; `defaultSansPreset` is `"allo"`.

`useResources()` registers the four Allo Sharp weights on native (400, 500,
600, 700; `light` shares the 400 file), so `StyledText`'s `light`–`bold` range
resolves to real files instead of a faked OS bold. The files ship inside the
package and are `require`d one by one, so a native bundle carries those four
and no other cut, and a web bundle carries none. Icons are SVG drawn from glyph
data, so there is no icon font to load on any platform.

On web each cut is one weight-variable family (400 to 700), split by unicode
range into a Latin file and an extended file, so an English page downloads only
the Latin one (the sharp Latin file is 41 KB). Weight comes from a numeric
`fontWeight` on that family. `useResources()` looks for an element with
`sansStylesheetIds.allo` (`mrmeg-expo-ui-allo`) and, when there is none,
injects the package's own published CSS from jsDelivr (`getAlloStylesheetUrl`,
`font-display: swap`) after hydration. A production web app should self-host:
copy `allo-sharp-latin.woff2` and `allo-sharp-ext.woff2` from
`node_modules/@mrmeg/expo-ui/dist/fonts/allo/web/` into `public/fonts/allo/`,
then in app-owned `app/+html.tsx` preload the Latin file and render the
`@font-face` rules under the preset's id:

```tsx
import { getAlloFontFaceCss, sansStylesheetIds } from "@mrmeg/expo-ui/constants";

<link rel="preload" href="/fonts/allo/allo-sharp-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
<style id={sansStylesheetIds.allo}>{getAlloFontFaceCss("allo")}</style>
```

`getAlloFontFaceCss(preset?, { baseUrl?, display? })` returns a plain string,
safe to call while server rendering. `baseUrl` defaults to `"/fonts/allo"` and
`display` to `"optional"`: with the Latin file preloaded the face renders from
the first frame and a late arrival never swaps in. `alloWebFonts` names each
cut's files and `alloUnicodeRanges` holds the two ranges. The template's
`app/+html.tsx` is the worked example, and its
`__tests__/webFonts.guardrail.test.ts` pins the copies to the package's.

Three things change against other faces. Text widths differ slightly from
Geist's, so re-check tight single-line layouts. Allo's contextual alternates
are on by default in browsers and native text, so a typed `->` renders as an
arrow. Allo covers Latin scripts, Vietnamese included; Cyrillic, Greek and
other scripts fall back to the system face.

The package is MIT licensed; the bundled Allo files are under the SIL Open
Font License 1.1, which ships beside them as `dist/fonts/allo/OFL.txt`.

In this repository, `scripts/build-allo-fonts.py` (Python with `fonttools`)
cuts `src/fonts/allo/` from the pinned upstream variable font (Allo 1.0.1). The
outputs are committed; rerun it only for a new upstream release, following the
steps in its docstring, then copy the sharp web files to `public/fonts/allo/`.

### Sans preset: Allo Friendly and Allo Round

The two softer cuts are opt-in. Their native files are separate entries, so an
app on the default never bundles them:

```tsx
import { alloRoundFonts } from "@mrmeg/expo-ui/fonts/allo-round";
// or: import { alloFriendlyFonts } from "@mrmeg/expo-ui/fonts/allo-friendly";

const { loaded } = useResources({ sans: "allo-round", sansFonts: alloRoundFonts });
```

A `Look` picks a cut with `sans: "allo-friendly"` (its faces must already be
loaded on native), and `loadSansPreset(preset, nativeFonts?)` switches at
runtime. On web the cut's stylesheet loads on demand; to self-host it, copy its
two files and render `getAlloFontFaceCss("allo-round")` under
`sansStylesheetIds["allo-round"]`, with `display: "swap"` if the app switches
to it at runtime. Navigation fonts are module constants and stay on Allo Sharp;
an app on another cut builds its own from `sansPresetFamilies[preset]`.

### Sans preset: Inter

Inter is the sans face of `classicLook`, offered as an opt-in preset that mirrors
the Newsreader serif preset: the package does not depend on the font package, so
the app adds it and hands the native files over.

```bash
bun add @expo-google-fonts/inter
```

```tsx
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";

const { loaded } = useResources({
  sans: "inter",
  sansFonts: { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold },
});
```

On native the files register first and the theme store's `sansPreset` switches
to `"inter"` after; without `sansFonts` the hook warns once and keeps the current sans. On
web `sans: "inter"` injects a Google Fonts stylesheet (id
`mrmeg-expo-ui-inter`, four weights plus the 400 italic) unless the document
already has an element with that id. `loadSansPreset(preset, nativeFonts?)`
(from `hooks`) switches at runtime, for example before `applyLook(classicLook)`.
A `setFonts` sansSerif override wins over any preset. `interFamilies` (from
`constants`) holds the family names, for building navigation fonts. The
`light`–`bold` weights apply as for Allo.

### Sans preset: Geist

Geist was the default sans before 0.39.0, and the package no longer depends on
`@expo-google-fonts/geist`. An app that wants to stay on it adds the package and
passes its four weights, as for Inter:

```bash
bun add @expo-google-fonts/geist
```

```tsx
import { Geist_400Regular } from "@expo-google-fonts/geist/400Regular";
import { Geist_500Medium } from "@expo-google-fonts/geist/500Medium";
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold";
import { Geist_700Bold } from "@expo-google-fonts/geist/700Bold";

const { loaded } = useResources({
  sans: "geist",
  sansFonts: { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold },
});
```

On web it keeps a self-hosted `<style id="mrmeg-expo-ui-geist">` block, or lets
the hook inject the Google Fonts Geist stylesheet. Allo Sharp still loads
beside it (its native files, and on web its stylesheet unless the document has
a `mrmeg-expo-ui-allo` element), and navigation fonts stay on Allo Sharp unless
the app builds them from `sansPresetFamilies.geist`.

### Serif preset: Newsreader

Georgia is one face per platform, so `SerifText fontWeight="bold"` is a faux
bold and `italic` a synthesized slant. Newsreader is a real serif family —
four weights and a 400 italic — offered as an opt-in preset that costs an app
nothing unless it opts in: the package does not depend on the font package, so
the app adds it and hands the native files over.

```bash
bun add @expo-google-fonts/newsreader
```

```ts
// lib/newsreaderFonts.native.ts: per-weight subpaths, so the native bundle
// carries exactly these five files. The web twin exports `null`.
import { Newsreader_400Regular } from "@expo-google-fonts/newsreader/400Regular";
import { Newsreader_400Regular_Italic } from "@expo-google-fonts/newsreader/400Regular_Italic";
import { Newsreader_500Medium } from "@expo-google-fonts/newsreader/500Medium";
import { Newsreader_600SemiBold } from "@expo-google-fonts/newsreader/600SemiBold";
import { Newsreader_700Bold } from "@expo-google-fonts/newsreader/700Bold";

export const newsreaderFontMap = {
  Newsreader_400Regular,
  Newsreader_500Medium,
  Newsreader_600SemiBold,
  Newsreader_700Bold,
  Newsreader_400Regular_Italic,
};
```

```tsx
// where the app already calls useResources
const { loaded } = useResources({ serif: "newsreader", serifFonts: newsreaderFontMap });
```

On native `useResources` registers the files and then sets the theme store's
`serifPreset` to `"newsreader"`, so serif text resolves to
`Newsreader_400Regular` … `Newsreader_700Bold` (`light` shares the 400 file)
and `italic` to `Newsreader_400Regular_Italic` at every weight. On web it
injects one Google Fonts stylesheet (`Newsreader:ital,wght@0,400;0,500;0,600;0,700;1,400`)
under the id `mrmeg-expo-ui-newsreader` — put an element with that id in
`+html.tsx` (the Google Fonts `<link>`, or self-hosted `@font-face` rules as
this template does from `@fontsource-variable/newsreader`) and the hook skips
its own — and switches the preset at once
(the stack falls back to Georgia until the faces arrive); weight is numeric on
the shared `"Newsreader"` family. A `setFonts` serif override wins over the
preset and skips its load. Without `serifFonts` on native the hook warns once
and keeps Georgia. The family names are exported as `newsreaderFamilies` from
`@mrmeg/expo-ui/constants`; `SerifPreset` and `useThemeStore().serifPreset` /
`setSerifPreset` are the store side.

### Italic faces through `setFonts`

Each family group in `setFonts` takes an `italic` map beside the weights:

```ts
useThemeStore.getState().setFonts({
  families: {
    sansSerif: {
      regular: "Brand_Regular",
      bold: "Brand_Bold",
      italic: { regular: "Brand_Italic", bold: "Brand_BoldItalic" },
    },
  },
});
```

`italic` on `StyledText` (or `useFontStyle(weight, variant, { italic: true })`)
then uses the italic face for its weight, falls back to the group's italic
`regular` when that weight has none, and emits no `fontStyle`; a group with no
`italic` map synthesizes on its upright face.

### Font overrides

Forward your own faces with `setFonts`, once at startup after they are
registered:

```tsx
useThemeStore.getState().setFonts({
  families: {
    sansSerif: {
      regular: "HankenGrotesk_400Regular",
      medium: "HankenGrotesk_500Medium",
      semibold: "HankenGrotesk_600SemiBold",
      bold: "HankenGrotesk_700Bold",
    },
    serif: { regular: "Newsreader_400Regular", semibold: "Newsreader_600SemiBold" },
    mono: { regular: "JetBrainsMono_400Regular", medium: "JetBrainsMono_500Medium" },
  },
  webWeightStrategy: "family",
});
```

Overrides are partial at both levels: pass `sansSerif` alone and `serif`/`mono`
keep the package defaults, and within an overridden group any weight you omit
falls back to that group's `regular` (never to a package face), so Regular +
Medium is enough. `setFonts({})` clears back to the defaults.

When `sansSerif` is overridden, `useResources` skips loading the packaged
Allo faces entirely (native `.ttf`s and the web stylesheet). For the skip to
apply, call `setFonts` before the hook mounts (module scope, or ahead of
rendering the root); a later call still re-skins all text, it just doesn't
prevent the download.

| `webWeightStrategy` | Use when | Effect |
|---|---|---|
| `"numeric"` (default) | You ship **one multi-weight CSS family** (a variable font, like the package's own `"Allo Sharp"`) | A numeric `fontWeight` selects the `@font-face` variant |
| `"family"` | You load **per-weight faces via `expo-font`** | The family name alone carries the weight; the numeric `fontWeight` is suppressed |

`expo-font` registers each weight as its own single-face family on web as well
as native, so emitting a numeric weight on top makes the browser synthesise a
*second* bold layer over an already-bold face. Native always behaves as
`"family"`.

**iOS `TextInput` font names.** Native iOS `TextInput` passes `fontFamily` to
SwiftUI's `Font.custom(_:size:)`, which resolves fonts through CoreText by
their OpenType PostScript name (nameID 6, for example `"HankenGrotesk-Regular"`
or `"AlloSharp-Regular"`), bypassing `expo-font`'s UIKit family alias map. The
three bundled Allo presets (`"allo"`, `"allo-friendly"`, `"allo-round"`) supply
their own PostScript names automatically (`sansPresetFamilies[preset].postScript`),
so iPhone text fields render in Allo out of the box. For your own fonts (or an
opt-in preset such as Inter or Geist), add `postScript` inside the family
override — Android, web, `StyledText`, and every other component ignore it, and
missing weights fall back to `postScript.regular` (without `postScript`, iOS
fields keep the family name as given; an explicit `style={{ fontFamily }}` on a
field is always used as given):

```tsx
useThemeStore.getState().setFonts({ families: { sansSerif: { regular: "BrandSans_400Regular", postScript: { regular: "BrandSans-Regular" } } } });
```

To find a font file's PostScript name on macOS, open the `.ttf`/`.otf` in Font
Book, press `⌘I` (Show Font Info), and read **PostScript name** — or run
`fc-scan --format '%{postscriptname}\n' path/to/font.ttf` (OpenType `name`
table nameID 6).

> Prefer `setFonts` over patching `node_modules`. Bun keys
> `patchedDependencies` to an exact `name@version`, so a font patch silently
> stops applying the next time you bump the package.

## Component Guide

Every component is exported from `@mrmeg/expo-ui/components`, and from
`@mrmeg/expo-ui/components/<Name>` for a direct import, except `Glass` and the
media components, which are subpath-only (see [Install](#install)). Check this
table before building a new primitive.

| Component | Use For | Examples |
|-----------|---------|----------|
| `Accordion` | Multi-section disclosure | FAQ lists, grouped settings, help sections |
| `Alert` | Cross-platform imperative alerts | Destructive confirms, blocking messages |
| `AnimatedView` | Entrance and visibility animation; static by default | One earned moment per screen, not per row; a revealed panel |
| `Avatar`, `AvatarGroup` | Profile images with initials/icon fallback | Account menu, comment authors, overlapping team stacks |
| `Badge` | Short status labels; `variant="tinted"` with a `tone` (`success`, `warning`, `info`, `destructive`, `neutral`) for a soft fill with text at 4.5:1 or better | Draft/active state, counts, plan and role tags, order status |
| `BottomSheet` | Mobile-first modal sheets | Action pickers, mobile filters, quick edit forms |
| `Button` | Commands and CTAs | Submit, save, delete, navigation CTAs; loading state keeps the resting width |
| `Card` | One item in a collection, or a single tappable object; not a layout box. Takes `testID` and the accessibility props, pressable or not | Feed entries, grid tiles, carousel slides, a tappable summary |
| `Carousel` | Horizontally snapping slides with pressable dots | Onboarding pages, image galleries |
| `Checkbox` | Boolean selection | Terms consent, checklists, multi-select filters |
| `Collapsible` | One-off disclosure | Advanced settings, hidden helper text |
| `Dialog`, `AlertDialog` | Modal decisions and custom modal content | Confirm delete, edit profile, blocking warnings |
| `DismissKeyboard` | Tap-away keyboard dismissal | Forms, search and sign-in screens |
| `Drawer` | Side panels and drawer navigation | Filter drawer, app navigation, inspector panel |
| `DropdownMenu` | Menus and command lists | Row actions, account menu, sort menu, checkbox/radio groups |
| `EmptyState` | No-data or recoverable error regions; the icon is a bare glyph, `tile` opts into the muted square; `bordered` never inside a `Card` or `ItemGroup` | Empty inbox, no results, failed list load |
| `ErrorBoundary` | React render error fallback | Route-level and feature-level fallbacks |
| `Glass`, `GlassScene`, `GlassBackdrop`, `AmbientGlow` | Translucent floating chrome, and the glow behind a screen; subpath-only (`components/Glass`); blurs with the optional `expo-blur` and `expo-glass-effect`, and draws a solid fill without them | Tab bars, header buttons, chips over a photo |
| `Hydrated` | Holds its children until the first client render, with a fallback in the server HTML | A `Select`, `DropdownMenu` or `Popover` on a server-rendered route |
| `Icon` | Registered Lucide glyphs or custom art on theme tokens | Button accessories, menu icons, status glyphs |
| `IconButton` | Icon-only command: required `accessibilityLabel`, `Button` presets and states, `square` or `circle`, a `spacing.touchTarget` hit area on every platform | Refresh, close, camera and toolbar buttons |
| `AudioPlayer` | Themed audio player: `compact` row or `full` layout with artwork, title, scrubber, times and speed; `Live`, error and buffering states, web keyboard; subpath-only (`components/AudioPlayer`), needs `expo-audio` and `expo-image` | Voice notes, podcast episodes, track lists |
| `Image` | Picture sized from an aspect ratio, with `fit` and focal `position`, placeholder, error state and required `alt`; subpath-only (`components/Image`), needs `expo-image` | Feed photos, grid thumbnails, covers and heroes |
| `InputOTP` | Verification code entry | Email/SMS codes, MFA, invite codes |
| `Item` | List and settings rows on the density tokens; `ItemMedia` is a bare icon or `children`, `tile` adds the muted square; an icon only where it adds information | Settings lists, inbox rows, pickers, detail rows |
| `ItemGroup` | Flat grouped list: title, full-width `Item` rows with inset hairlines, footer | Settings sections, profile details, activity feeds |
| `KeyboardAvoidingView` | Native keyboard-aware layout | Screen roots, composer footers, form-heavy subtrees |
| `Label` | Accessible form labels | Required, disabled, and group labels |
| `MediaControlButton`, `MediaScrubber` | The round button and the seek bar the kit's players are built from; subpath-only (`components/MediaControlButton`, `components/MediaScrubber`) | Your own player's controls |
| `MediaViewer` | Full-screen lightbox over a list of images and videos: swipe or arrow paging, pinch / double-tap / wheel / keyboard zoom, swipe-down or Esc to close, custom video controls; subpath-only (`components/MediaViewer`), needs `expo-image` and `expo-video` | Photo and video galleries, a media library's preview, an attachment viewer |
| `MediaTile` | One square media tile: picture or video poster (or an icon when there is none), play button, selection ring, checkbox and delete chips, title and subtitle lines; memoized, callbacks get the `id`; subpath-only (`components/MediaTile`), needs `expo-image` | Cells of a photo or file library, an attachment picker |
| `MediaGrid` | `FlatList` of square tiles that fills the width in 2+ columns, capped and centered, measuring itself; also `mediaGridLayout(width, options)` and `useMediaGridLayout`; subpath-only (`components/MediaGrid`) | The grid behind `MediaTile`, any square-tile gallery |
| `MediaSelectionBar` | Flat toolbar over a media grid: select-all checkbox (indeterminate), "N selected" summary, Clear, destructive Delete (N) with a spinner; subpath-only (`components/MediaSelectionBar`) | Multi-select and bulk delete in a media library |
| `UploadQueue` | Uploads in progress as `ItemGroup` rows: preview, file name, status text, determinate or indeterminate `Progress`, retry and remove buttons, "Clear finished"; subpath-only (`components/UploadQueue`), needs `expo-image` | Upload screens, a background-upload tray |
| `MaxWidthContainer` | Centered responsive width on web; on iOS and Android it does not cap the width | Web pages, auth forms in a browser |
| `Notification` | Global toast surface | Saved/error/sync toasts, action toasts, loading toast |
| `Screen` | Page container: safe-area `edges`, one horizontal inset, theme background, optional scroll | Every screen root; under a header pass `edges={["bottom"]}` |
| `Popover` | Anchored contextual content | Inline help, quick previews, small forms |
| `Progress` | Determinate or indeterminate progress | Upload progress, onboarding completion |
| `RadioGroup` | Mutually exclusive choices | Plan interval, visibility choice, survey answer |
| `SectionHeader` | The title of a section, with an optional line under it | Report headers, an account or orders section |
| `SegmentedControl` | Segmented picker: native `@expo/ui` control at `md` on iOS/Android; the kit draws it on web and at `size="lg"` (`spacing.touchTarget` tall: 44 pt, 48 dp on Android); a `value` not in `values` selects none | View switchers, filters; `size="lg"` where segments need full-size targets |
| `Select` | Option menus | Country, category, status pickers; `label` drives default item text |
| `Separator` | Horizontal or vertical dividers | Section, menu, and toolbar dividers |
| `Skeleton` | Loading placeholders | List, profile card, dashboard loading |
| `Slider` | Numeric value selection (`@expo/ui`) | Volume, percentage, rating, threshold |
| `StatCard` | Metric tile: `label`, `value`, `unit`, `change` (only for a measured comparison), `icon` (only when it encodes a category), `onPress` | A scrolling KPI rail, one tappable metric |
| `StatusBar` | Theme-aware native status bar | Root layout status styling |
| `StyledText` and aliases | Theme-aware typography | Titles, labels, body copy, captions, translated text |
| `Switch` | Binary settings | Notification, privacy, and feature toggles |
| `Tabs` | In-page tabbed views | Profile sections, report views, settings categories |
| `TextInput` | Text entry with label, helper/error text, clear button, password reveal, numeric filtering, left/right elements | Email/password, search, multiline notes |
| `ThemeSelector` | Compact System / Light / Dark switch bound to the theme store (icon-only, or `showLabels`) | The appearance row of a settings screen |
| `Toggle` | Pressed/unpressed control | Favorite, mute, bold/italic, view mode |
| `ToggleGroup` | Single or multi toggle groups; `variant="chip"` is a wrapping row of filter chips on the look's button radius, each with an optional `count` | Alignment, formatting toolbar, filter chips |
| `Tooltip` | Short hover/focus help | Icon button labels, field hints, disabled-action reasons |
| `Video` | Video sized from its own aspect ratio, with `native`, `custom` (themed, identical on every platform) or no controls, a poster, loading and error states, and web keyboard shortcuts; subpath-only (`components/Video`), needs `expo-video` and `expo-image` | Clip players, feed videos, muted loops, lesson and tutorial video |

### Icons

`Icon` draws Lucide glyphs from plain data: each icon is a list of
`[tag, attrs]` SVG nodes on a 24×24 grid, stroked 2 px with round caps and
joins. The package owns both renderers: an inline `<svg>` on web and in
server-rendered HTML (stroked `currentColor` with the color as a style, so a
theme change recolors it through CSS and server and client markup match), and
`react-native-svg` on iOS and Android, drawn the way Lucide's own native
component draws it. No icon runtime or font ships, and each registered glyph
adds about 40 bytes (brotli) to the bundle.

`name` is typed by `IconName`: the names the package's own components draw
(`src/components/icon-names.json`: the chevrons, `check`, `x`, `trash`, the
status and theme-mode glyphs) plus every name the app registers. An app lists the Lucide
names it uses in `client/icons.json` and compiles them with the package's
`expo-ui-icons` CLI:

```json
{ "icons": ["archive", "bell", "compass"], "tabIcons": ["compass"] }
```

```sh
bunx expo-ui-icons init          # seed client/icons.json from name="…" / icon="…" literals in app/, client/, shared/
bunx expo-ui-icons add calendar  # add names; an alias is replaced by its canonical name
bunx expo-ui-icons               # write client/icons.generated.ts (--check: exit 1 when stale)
bunx expo-ui-icons tabs          # rasterize tabIcons to 1x/2x/3x template PNGs (--check never rasterizes)
```

The generated module exports the glyphs as `appIcons` and augments the
`IconRegistry` interface, so the new names type-check everywhere. Register them
once at module scope in the root layout, so they are in place before any route
renders, on the server as well as the client:

```tsx
import { registerIcons } from "@mrmeg/expo-ui/components/Icon";
import { appIcons } from "@/client/icons.generated";

registerIcons(appIcons);
```

An unregistered literal is a type error. A name that arrives at runtime (a
database field, a server payload) renders nothing and warns once in
development; check it with `isIconName(value)`, which narrows to `IconName`.
The CLI rejects a name that is not in the snapshot, and an alias with its
canonical name (`home → house`); the alias map also ships in
`design-system.json` as `icons.aliases`. Brand glyphs (`github`, `chrome`,
`facebook`, `instagram`, `linkedin`, `twitter`) have no Lucide equivalent.

`tabs` writes `assets/icons/tabs/<name>.png` (plus `@2x` and `@3x`) and
`client/tabIcons.generated.ts` (`TAB_ICONS`, `TabIconName`) for a native tab
bar: `<NativeTabs.Trigger.Icon src={TAB_ICONS.compass} renderingMode="template" />`.
The PNGs are black on transparent and the platform tints them. Freshness is a
hash of each glyph's SVG in `assets/icons/tabs/manifest.json`, so `tabs --check`
and an up-to-date `tabs` need no rasterizer; only a changed tab icon needs
`rsvg-convert` (`brew install librsvg`, or point `RSVG_CONVERT` at it).

`color` takes a theme color name or a literal. `accessibilityLabel` names an
icon that stands alone (`role="img"` + `aria-label` on web, `accessible` +
`accessibilityLabel` on native); an icon without one is hidden from assistive
tech — the glyph beside text that already says it would otherwise be announced
as an unnamed image — and `decorative` only remains to silence a labelled icon.
On web the SVG carries ARIA only (`aria-hidden` or `role="img"`), never the
RN-only accessibility props. A named icon's SVG root takes `testID`, which
defaults to `icon-<name>` in development. Instead of `name`, `Icon` and
`Button.Icon` take `component` (an `IconComponent`) for art that is not a
Lucide icon, such as a brand mark: any component that accepts `size` and
`color`, sized, colored, themed, and hidden from assistive tech exactly like a
named icon. `Button.Icon`, `ToggleIcon`, and `ToggleGroupIcon` take the same
props, default their color to the control's label color, and are decorative.

```tsx
import { Button, Icon } from "@mrmeg/expo-ui/components";
import { GitHubMark } from "@/client/components/GitHubMark";

<Icon name="circle-check-big" color="success" size={16} />
<Icon component={GitHubMark} color="accent" />
<Button onPress={goHome}>
  <Button.Icon name="house" />
  <Button.Text>Home</Button.Text>
</Button>
```

The Lucide snapshot ships as `dist/icons/lucide.json` (Lucide 1.93.0: every
icon plus the alias map) and the CLI compiles against it, so adding a name needs
no package release. Lucide renames about one name in six minor releases and
sometimes redraws a glyph under a stable name, so the snapshot is pinned
exactly and moves only in a package release: after upgrading, run
`bunx expo-ui-icons` and `bunx expo-ui-icons tabs`, review the glyph diff, and
replace any name the CLI now rejects. Lucide is ISC-licensed (its
Feather-derived icons MIT); the license ships as `dist/icons/LICENSE.lucide`.

Tests need no icon mock and no Lucide module mapping: glyphs are plain objects
drawn with `react-native-svg`. Register `appIcons` in the Jest setup (lazily, in
a `beforeAll`, so test-file mocks still apply to `Icon`) and query a named icon
by its `icon-<name>` test id.

In this repository, `bun run ui:icons` regenerates `iconBuiltins.generated.ts`,
`src/icons/lucide.json`, and `src/icons/LICENSE.lucide` from the exactly pinned
`lucide-static` devDependency and `icon-names.json`. A Lucide bump changes that
pin, then `bun install`, `bun run ui:icons`, `bun run icons`, and
`bun run icons:tabs`. The template app's own list is `client/icons.json`
(`bun run icons`, `bun run icons:tabs`).

### Compound Parts

| Root | Exported Parts |
|------|----------------|
| `Accordion` | `AccordionItem`, `AccordionTrigger`, `AccordionContent` |
| `AlertDialog` | `AlertDialogTrigger`, `AlertDialogContent`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogAction`, `AlertDialogCancel`, plus `DialogHeader`/`DialogFooter` (as `AlertDialog.Header`/`.Footer`) |
| `Avatar` | `AvatarGroup`, `getAvatarInitials` |
| `BottomSheet` | `BottomSheetTrigger`, `BottomSheetContent`, `BottomSheetHandle`, `BottomSheetHeader`, `BottomSheetBody`, `BottomSheetFooter`, `BottomSheetClose` |
| `Button` | `ButtonText`, `ButtonIcon` |
| `Card` | `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter` |
| `Collapsible` | `CollapsibleTrigger`, `CollapsibleContent` |
| `Dialog` | `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription`, `DialogClose` |
| `Drawer` | `DrawerTrigger`, `DrawerContent`, `DrawerHeader`, `DrawerBody`, `DrawerFooter`, `DrawerClose`, `DrawerToggleCollapse` |
| `DropdownMenu` | `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuGroup`, `DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuLabel`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuPortal`, `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent` |
| `Item` | `ItemGroup`, `ItemMedia`, `ItemContent`, `ItemTitle`, `ItemDescription`, `ItemActions` |
| `Popover` | `PopoverTrigger`, `PopoverContent`, `PopoverHeader`, `PopoverBody`, `PopoverFooter` |
| `RadioGroup` | `RadioGroupItem` |
| `Select` | `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`, `SelectGroup`, `SelectLabel`, `SelectSeparator` |
| `Skeleton` | `SkeletonText`, `SkeletonAvatar`, `SkeletonCard` |
| `Tabs` | `TabsList`, `TabsTrigger`, `TabsContent`, `TabsTriggerText` (`Tabs.Trigger.Text`) |
| `Toggle` | `ToggleIcon` |
| `ToggleGroup` | `ToggleGroupItem`, `ToggleGroupIcon` |
| `Tooltip` | `TooltipTrigger`, `TooltipContent`, `TooltipBody` |

Every part above has a named export. Dot notation on the root exists only for
`AlertDialog`, `BottomSheet`, `Button`, `Dialog`, `Drawer`, `Popover`,
`RadioGroup`, `Select`, `Tabs`, and `Tooltip`; `Accordion`, `Avatar`, `Card`,
`Collapsible`, `DropdownMenu`, `Item`, `Skeleton`, `Toggle`, and `ToggleGroup`
are named exports only.

### Hooks

| Hook | Returns |
|------|---------|
| `useResources(options?)` | `{ loaded, error }` — loads the Allo Sharp faces (icons are SVG drawn from glyph data, nothing to load); `{ serif, serifFonts, sans, sansFonts }` opt into the Newsreader serif and the other sans presets |
| `useTreatment(name)` | The active value of one treatment (`segmentedSelection`, `switchTrack`, `eyebrow`, `focusRing`, `elevation`, `chrome`, `surface`) |
| `useLitSurface(kind)` | Under `surface: "lit"`, the style that lights a `"card"` or a `"panel"` (drawer, rail) from its top with `accent`; `null` when the treatment is `"flat"`. Spread it after the surface's own style. `litSurfaceStyle(kind, color, dark)` is the pure form |
| `loadSansPreset(preset, nativeFonts?)` | Loads a sans preset and switches `sansSerif` to it |
| `useTheme()` | Active theme, scheme helpers, shadow/contrast/alpha helpers |
| `useStyles(factory)` | Memoized theme-aware styles plus the `useTheme()` helpers |
| `useDimensions()` | `{ width, height, orientation, isSmallScreen, isMediumScreen, isLargeScreen }` against `SCREEN_SIZES` (768 / 1000 / 1200) |
| `useFontStyle(weight?, variant?, options?)` | `{ fontFamily, fontWeight?, fontStyle? }` resolved through `setFonts` overrides; `{ italic: true }` picks the italic face |
| `useReducedMotion()` | `true` when the OS asks for reduced motion |
| `useFocusVisible(options?)` | `{ focused, onFocus, onBlur }` for a `Pressable`; on web `focused` follows `:focus-visible` (keyboard only), so layer `getFocusRingStyle()` while it is true, last in `style`. It also replaces the browser's own outline; if the ring goes on a box inside the `Pressable`, set `outlineStyle: "none"` on the `Pressable` while it shows |
| `useScalePress(options?)` | `{ animatedStyle, pressHandlers, scale }`: the style goes on an `Animated.View`, and `pressHandlers` (`onPressIn`, `onPressOut`) spreads on the `Pressable` inside it (`scaleTo`, `haptic`, `disabled`; `reducedMotionOpacity` dims while pressed under Reduce Motion, for a control with no other pressed state) |
| `useOverlayEdge()` | `edge(shadow, borderColor?)`: the edge of a floating surface, a `soft` or `elevated` shadow with a transparent border in light, the `border` hairline in dark, both under more contrast. Keep the surface's `borderWidth` and spread the result before a caller's `style` |
| `useStaggeredEntrance(options?)` | One-off entrance animated style, a plain `fade` by default (`type`, `delay`; `STAGGER_DELAY` is 30). For one earned moment per screen, never per row; call it at a component's top level |
| `usePresence(present, exitMs)` | Keeps a subtree mounted through its exit transition: `{ mounted, shown, onTransitionEnd }` (see Motion) |
| `useCollapse(open, ms, options?)` | Height animation for collapsible content: clip and content styles plus layout and transition-end handlers (see Motion) |
| `useHydrated()` | `false` on the server and in the first client render, then `true`; always `true` on iOS and Android |
| `useWindowInsets()` | The window's safe-area insets, also inside a `Modal` or a native sheet, where `useSafeAreaInsets()` reads zeros |
| `useNotificationOffset(offset)` | Nothing. Keeps toasts clear of a bar the layout owns while it is mounted: `{ top?, bottom? }` from the window edge |
| `useShape(slot)` | The `setShape` override for one slot, or `undefined`; `shapeRadius(override)` turns it into a style |
| `useMediaKeyboard(handlers)` | Props for a player's focusable container that map the usual keys (Space, arrows, M, F, Escape) to your handlers on web; `{}` on iOS and Android |
| `useKeySelection(visibleKeys)` | `{ selected, count, isSelected, toggle, toggleAll, clear, remove, allSelected, someSelected }`: multi-select over string keys that prunes keys no longer visible; `toggle`, `toggleAll`, `clear` and `remove` are stable |

`SsrViewportContext` (from `state`) supplies the first-render viewport width on
web, where the window cannot be read during export or hydration. Right after
hydration `useDimensions()` switches to the real window. On web every consumer
shares one `resize` listener and one snapshot, re-renders only when the width or
height changes, and a component that mounts later reads the current viewport
straight away. The `mrmeg-vw` cookie (the width a server can seed the next
render from) is written once per page view and then once resizing settles.

### Patterns And Gotchas

- Use `Button.preset`, not `variant`: `default` is the neutral primary action,
  `secondary` a neutral secondary surface, `outline` lower emphasis, `ghost`
  compact toolbars, `link` text-like commands, `destructive` dangerous actions.
  By default every platform extends a compact Button's vertical target to
  `spacing.touchTarget` (44 pt; 48 dp on Android) without changing its layout: native through vertical-only `hitSlop` (`top`
  and `bottom`, `left: 0, right: 0`, so neighbours in an 8 pt gap row never
  overlap sideways), web through a transparent vertical hit extender inside the
  drawn 28/32/40 pt box, so visual size, layout and popover anchoring do not
  change; a caller `hitSlop` replaces both (on web it is honoured too). Under
  React Native's New Architecture (Fabric), however, hit-testing clips to each
  ancestor's layout frame before reaching descendants, so `hitSlop` on a 28,
  32 or 40 pt button is lost whenever its enclosing row is no taller than the
  button itself. Two ways out: pass `minTouchTarget` (default `false`) on
  `Button` or `IconButton` so its root `Pressable` reserves the full target
  height (and width, for icon-only buttons) with no negative margins
  and centres the drawn surface inside it — suppressing default native
  `hitSlop` and the default web hit extender so the two do not stack, with
  `asChild` popovers/menus anchoring to that root box — or give the
  enclosing row at least `minHeight: spacing.touchTarget` so the
  default `hitSlop` stays inside the row's bounds and `asChild` triggers keep
  anchoring to the drawn surface edge. Nested `StyledText` inherits the Button
  size, so use `size="sm"` for popover, tooltip, and toolbar triggers.
- A plain `View` whose `opacity` or `pointerEvents` follows state (`disabled`,
  `loading`, `checked`, `editable`) must be `collapsable={false}` on Android.
  Fabric hoists the children of a filled or bordered View into its parent while
  the opacity is 1 and pulls them back when it changes, and a flip racing a
  navigation pop crashes with `addViewAt: … View already has a parent`. The
  package pins its own surfaces (`Button`, `Checkbox`, `TextInput`, `Slider`,
  `InputOTP`, `Switch` labels); spread `stateSurfaceProps()` from `@mrmeg/expo-ui/lib` on
  app-owned surfaces (`<View {...stateSurfaceProps()} style={{ opacity:
  disabled ? 0.5 : 1 }} />`). `Pressable` already pins itself. iOS and web get
  no prop.
- Pair a standalone `Label` with its control using two DISTINCT ids: `nativeID`
  is the label's own id, `htmlFor` is the input's id (`<Label
  nativeID="email-label" htmlFor="email-input">` + `<TextInput
  nativeID="email-input" />`). One id on both renders duplicate ids on web and
  associates nothing. Prefer `TextInput`'s own `label` prop when no separate
  label element is needed.
- `TextInput` renders a native field on iOS and Android. Inline slots
  (`leftElement`, `rightElement`, `clearable`, and `showSecureEntryToggle`) lay
  out as RN siblings inside the rounded surface so text never runs under them;
  only the automatic error icon remains web-only. Native honours the mappable
  subset of `style` and `focusedStyle`: typography (`color`, `fontSize`,
  `fontFamily`, `fontWeight`, `lineHeight`, `letterSpacing`, `textAlign`),
  box sizing and layout (`minHeight`, `height`, `maxHeight`, `width`,
  `minWidth`, `maxWidth`, `margin*`, `alignSelf`, `flex*`), numeric padding
  (`padding*`), and surface properties (`backgroundColor`, `border*`, `opacity`,
  with error `borderColor` and disabled `opacity` still winning). The `rows` /
  `numberOfLines` props win over `style.minHeight` and `style.height` on
  multiline fields, and the `textAlign` prop wins over `style.textAlign`;
  `fontStyle`, `textTransform`, `textDecoration*`, `fontVariant`,
  `textShadow*`, `textAlignVertical`, `writingDirection`, `includeFontPadding`,
  `transform`, shadows, non-numeric padding, and iOS `textAlign: "justify"` are
  ignored on native. On iOS, `fontFamily` is resolved by SwiftUI `Font.custom`
  using the font's PostScript name rather than an `expo-font` alias (see
  [Font overrides](#font-overrides)). On Android a
  `secureTextEntry` field declares a password keyboard (`textPassword`, or
  `numberPassword` for numeric keyboards) in both the masked and the revealed
  eye-toggle state, with autocorrect off by default, and the placeholder
  inherits the field's `textStyle` font family, size, weight, spacing and
  alignment while keeping `placeholderTextColor`; that Android field is
  package-owned on top of `@expo/ui/jetpack-compose`'s `BasicTextField`, while
  iOS uses `@expo/ui`'s universal field (SwiftUI `SecureField`). On Android the
  native field reports a blur when it is first composed; the package forwards
  `onBlur` only after the field has reported focus, so blur validation never
  flags an untouched field and app code needs no touched-fields guard. The
  native field is named from `label` and described by `helperText` plus, for a
  `required` field, `requiredHint` (", required"); the visible label and helper
  text are hidden from assistive tech so they are not read twice. `errorText`
  stays its own element (out of the hint, which can be switched off and whose
  change is never spoken) and is announced when it appears or changes, on web
  too. The errors of a submit that failed several fields are read one after
  another; `InputOTP` announces its `errorText` the same way.
  `requiredHint` defaults to the app's translation of `input.required`
  (`"required"`). Web names the field with `aria-label`, describes it with
  `aria-describedby` and states `required` with `aria-required`. A field with
  `editable={false}` is `aria-disabled` and `readonly` there, so it keeps its
  Tab stop and its text can be copied.
- `BottomSheet` renders the platform's native sheet through `@expo/ui`: iOS
  SwiftUI `.sheet()`, Android Material3 `ModalBottomSheet`, web HTML `<dialog>`. The
  platform owns gestures and keyboard avoidance, so `swipeEnabled`,
  `avoidKeyboard`, and `dismissKeyboardOnDrag` are accepted for call-site
  ergonomics but have no effect. On iOS the sheet presentation itself keeps the
  hosted content above the keyboard — a short sheet is lifted whole, a tall one
  is shrunk — so `Footer` and the tail of `Body` end at the keyboard's top with
  only their home-indicator padding as clearance (device-verified on iOS 27 with
  `@expo/ui` 58); on Android Material3's `ModalBottomSheet` shrinks the sheet
  for the keyboard and `@expo/ui`'s `RNHostView` re-reports its size to the
  React Native shadow tree, so the hosted column follows and `Footer` stays
  above the keyboard — this needs the app built against `expo-modules-core`
  >= 57.0.4 (expo/expo#47778; older cores dropped that size update until the
  activity redrew, leaving `Footer` under the keyboard; no 56.x release has the
  fix). Run `npx expo install --fix` (or `bun update expo-modules-core`) and
  rebuild; the sheet warns once in development on Android when the native core
  is older. Web has none. Do not wrap sheet content in another
  `KeyboardAvoidingView`: it would lift twice.
  `onDismissed` (root prop) fires once per close after the sheet is fully gone;
  present the next modal — a `Dialog` (an RN `Modal` on iOS), a native stack
  modal — from it, not from `onOpenChange(false)` or a timer: on iOS the sheet
  is still dismissing when `onOpenChange` fires and UIKit rejects a `Modal`
  presented then ("already presenting") with no retry. Detection per platform:
  iOS uses `@expo/ui`'s native `onDismiss` event, raised by SwiftUI
  `.sheet(isPresented:onDismiss:)` after the dismissal transition; Android uses
  `@expo/ui`'s close callback, raised after Material's hide animation for a
  swipe / back / scrim dismissal and with the removal of the Compose sheet for a
  prop-driven close (which has no exit animation); web derives it from the HTML
  `<dialog>`'s `close` event, which `@expo/ui` raises when its exit animation
  ends (immediately under reduced motion).
  The sheet hosts its content in a separate
  native window outside the app's `DismissKeyboard`, so `BottomSheet.Content`
  mounts its own tap-away keyboard-dismiss boundary on the content column: it
  never claims the touch (buttons, tabs and other fields fire on the first tap
  with the keyboard up) and dismisses an unclaimed dead-space tap on release,
  matching `DismissKeyboard`. `BottomSheet.Body` sets
  `keyboardShouldPersistTaps="always"` on its ScrollView so that column boundary
  owns dismissal; do not pass `never`, which lets RN claim the first tap on a
  body control and blur the field instead. That covers ScrollViews inside the
  sheet only: the sheet's content stays in the screen's React tree even though
  it is drawn in another window, and RN's responder negotiation walks that tree,
  so a ScrollView of your own *around* the `BottomSheet` left on the default
  `keyboardShouldPersistTaps="never"` claims the first tap on any sheet control
  (`Footer` included) while a sheet field is focused and blurs the field instead
  of firing the control. With `"handled"` the control fires, but after a Back
  swipe hid the keyboard and the sheet closed, the first tap on the screen is
  lost. Set `keyboardShouldPersistTaps="always"` on scroll views that contain a
  sheet, or use `Screen scroll` or `DismissKeyboard`, which see to both; the
  sheet warns once in development on Android when it observes such a swallowed
  tap. Android has only two snap states
  (partial / expanded) and maps extra snap points to the nearest; because
  Material ignores percentage snap points, the Android body fills the rendered
  sheet height rather than a window-percentage cap. `BottomSheet.Content` also
  takes `backgroundStyle`, merged over the themed card default on the native
  sheet surface (web panel, Android `containerColor`, iOS
  `presentationBackground`). That surface is the sheet's only background: the
  content column paints no fill of its own, so a translucent card reads as one
  layer from the grabber down (a second, column-level fill made the 16 pt
  strip behind the iOS grabber a different shade), and
  `{ backgroundColor: "transparent" }` alone lets custom chrome such as a glass
  backdrop show through.
- `Dialog`, `AlertDialog`, `Popover`, `DropdownMenu`, `Select` and `Tooltip`
  load their web engine in one separate chunk once the page is idle, or sooner
  when a visitor reaches for one (hovering, focusing or pressing a trigger, or an
  `open` of `true`), not with the page bundle. A visitor who saves data gets it
  only when they reach for one. If that fetch fails (offline, or a
  stale chunk after a deploy), the kit logs the error once to `console.error`, leaves the page and
  trigger intact with the pop-up closed, and tries again on the next press or
  state-driven open. Call `preloadOverlays()` from `@mrmeg/expo-ui/lib` when a
  page is idle (for example, in an effect on your root layout or home route) if
  you want the chunk cached before the user goes offline or opens a
  conditionally mounted overlay. It resolves once ready and rejects without
  producing an unhandled rejection if ignored; on native it resolves
  immediately.
- `Dialog` and `AlertDialog` present their content through React Native's
  `Modal` on iOS, rendered inline where the dialog sits in the tree
  (transparent, `overFullScreen`, no animation of its own; the package's fade
  and scale still run inside). The Modal presents a real view controller, which
  `@expo/ui`-hosted controls need: `expo-modules-core`'s SwiftUI hosting view
  drops its content when no `UIViewController` sits above it, so inside
  react-native-screens' `FullWindowOverlay` — which adds its container straight
  to the window — a package `TextInput`, `Slider` or `SegmentedControl`
  rendered as an empty box that could not take focus (device-verified on
  iOS 27). RN presents a `Modal` from the view controller nearest its host
  view, so the dialog stacks above whatever screen, native stack modal or sheet
  contains it (device-verified over a `presentation: "modal"` route);
  `portalHost` is honored on Android and web only. `Drawer`, `Popover`,
  `Select`, `DropdownMenu` and `Tooltip` still use that overlay on iOS, so do
  not put `@expo/ui`-hosted controls inside them yet, and do not place a
  `Dialog` inside their content either — it has no view controller to present
  from there; render it at screen level and open it from the item's
  `onPress`. Dialog content sits outside `UIProvider`'s root keyboard
  avoidance on both native platforms (the iOS Modal is presented outside it;
  the Android portal host is a sibling of it), so the dialog owns keyboard
  avoidance on iOS and Android: the centered container is a package
  `KeyboardAvoidingView` (`behavior="padding"`), the card recenters above the
  keyboard with its fields and footer visible, and `useKeyboardAvoidance()` is
  `true` inside dialog content. Do not wrap dialog content in another
  `KeyboardAvoidingView`. Web has no software keyboard and no avoidance owner
  (`useKeyboardAvoidance()` is `false` there). Dialog content also owns tap-away
  keyboard dismissal on iOS and Android with the same boundary as
  `DismissKeyboard` and `BottomSheet.Content`: `Dialog` carries it on the card
  itself (the primitive's native content claims every touch inside the card so
  the backdrop's close-on-press never fires there, and that claim would stop a
  boundary on any ancestor from ever being asked), `AlertDialog` on its
  centered container. A tap on the card's dead space (padding, labels, the gap
  between fields and footer) hides the keyboard on release, a `Dialog` backdrop
  tap closes the dialog and the keyboard with it, and `Close`, `Action`,
  `Cancel`, buttons and fields still fire on the first tap; no
  `DismissKeyboard` is needed inside a dialog (inert on web, which has no
  software keyboard). The platform close request
  (hardware back, TV menu) routes to the root's `onOpenChange(false)`. Android
  and web render dialog content inline into the portal host.
- `PopoverContent` treats `side` as a preference. On iOS and Android it opens
  on the other side when the content does not fit and there is more room
  there, caps its height to the room it gets, and scrolls the children inside
  that cap; `insets` default to the safe area, so the card stays clear of the
  status bar and home indicator. Pass `scrollable={false}` when the content
  brings its own `FlatList` (a VirtualizedList inside a vertical ScrollView
  warns): the cap still applies, but the popover can no longer measure its full
  height, so it stays on `side`. A `style` merges over the themed surface
  (background, border, radius, shadow) instead of replacing it. On web, Radix
  flips it and the card is capped to the space Radix measures; the primitive
  cannot pass Radix a collision padding, so a card wider than the room beside
  its trigger can sit flush against the viewport edge. A `PopoverTrigger` ref
  (`PopoverTriggerRef`) exposes `open()` and `close()`. On web the popover takes
  the focus as it opens, unless the user is typing in a field inside its trigger
  (a search field over its results); Tab then goes from the field into the
  popover. For a field outside the trigger, call
  `event.preventDefault()` in `onOpenAutoFocus`.
- `DropdownMenu`, `Popover`, `Select`, `Tooltip`, `Dialog` and `AlertDialog` are
  drawn above the whole app, so an open one outlives the screen it belongs to. Call
  `closeFloatingOverlays()` from `@mrmeg/expo-ui/lib/floatingOverlays` when the
  pathname changes, in a component of its own in the root layout, before the
  navigator. It closes a dialog only with `dialogs: true`: leave that out if a
  dialog in the app holds text that must survive a change of screen.

  ```tsx
  function CloseOverlaysOnNavigate() {
    const pathname = usePathname();
    useEffect(() => closeFloatingOverlays({ dialogs: true }), [pathname]);
    return null;
  }
  ```
- `Carousel` renders every child (no virtualization), so slides survive into
  the exported HTML shell and the first client frame; use `FlatList` for large
  or unbounded data. An `itemWidth` of 1 or less (default `0.85`) is a fraction of
  the carousel width so the next slide peeks, but that fraction measures the
  viewport until first layout — pass absolute pixels (`> 1`) inside a
  constrained parent.
- Pass `Avatar` both a `source` and a `name` whenever you have them: `name`
  supplies the initials shown while the image is missing, loading, or failed,
  plus the default accessibility label. `SkeletonAvatar` is the loading
  placeholder, not a substitute. Inside `AvatarGroup`, children inherit the
  group's `size`/`shape` and gain the ring, so set those on the group; the
  group announces its count as a hidden summary and leaves each member
  individually announceable, so do not wrap it in your own `accessible`
  container.
- `Drawer.Header` takes `icon`, `title`, and `action` slots for a compact
  app-brand row; a string `title` uses the package typography, and
  `Drawer.ToggleCollapse` in `action` gives a trailing rail control.
  `Drawer.Content` owns safe-area top/bottom padding — do not duplicate it in
  children.
```tsx
import { Drawer, Icon } from "@mrmeg/expo-ui/components";
import { Image } from "@mrmeg/expo-ui/components/Image";

<Drawer.Header
  icon={<Image source={appLogo} alt="" style={{ width: 24, height: 24 }} />}
  title={appName}
  action={
    <Drawer.ToggleCollapse>
      <Icon name="panel-left" decorative />
    </Drawer.ToggleCollapse>
  }
/>
```

### Quick Examples

```tsx
import {
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@mrmeg/expo-ui/components";

<ItemGroup title="Subscription" footer="Renews on the 1st of each month.">
  <Item>
    <ItemContent>
      <ItemTitle>Pro plan</ItemTitle>
      <ItemDescription>$12 / month</ItemDescription>
    </ItemContent>
  </Item>
  <Item onPress={openBillingPortal}>
    <ItemContent>
      <ItemTitle>Manage billing</ItemTitle>
    </ItemContent>
    <ItemActions>
      <Icon name="chevron-right" size={18} color="mutedForeground" />
    </ItemActions>
  </Item>
</ItemGroup>
```

```tsx
import { Button, Switch, TextInput } from "@mrmeg/expo-ui/components";

<TextInput
  label="Email"
  placeholder="you@example.com"
  autoCapitalize="none"
  keyboardType="email-address"
  errorText={emailError}
/>

<Switch checked={enabled} onCheckedChange={setEnabled} variant="ios" />

<Button preset="default" size="lg" fullWidth loading={isSubmitting} text="Continue" />
```

```tsx
import { EmptyState, Progress, SkeletonCard } from "@mrmeg/expo-ui/components";
import { notify } from "@mrmeg/expo-ui/state";

{isLoading ? <SkeletonCard /> : null}
<Progress value={65} variant="accent" />
<EmptyState align="leading" title="No loans yet" description="A tool you borrow shows here with the day it is due back." />

notify.success("Saved", {
  messages: ["Your changes were saved."],
  action: { label: "View", onPress: openSavedItem },
});
```

`notify` also exposes `error`, `warning`, `info`, `loading`, `hide`, and
`promise(promise, { loading, success, error })`. Notifications auto-dismiss
after 4s (`DEFAULT_NOTIFICATION_DURATION`) unless a `duration` is given;
`duration: 0` keeps one up until dismissed and `notify.loading` never
auto-dismisses. `position` is `"top"` (default) or `"bottom"`. `globalUIStore`
stays available for reactive selectors and tests.

A bottom toast renders in the root layout, above every navigator, so a layout
that owns a bar registers where it ends with `useNotificationOffset` from
`@mrmeg/expo-ui/hooks`; the toast then sits 8 pt past the larger of the
safe-area inset and the offset. The offset is measured from the window edge and
includes the inset, so a JS tab layout passes `useBottomTabBarHeight()` as-is
and a `NativeTabs` layout passes the platform bar height plus
`useWindowInsets().bottom`. Pass `null` while the bar is hidden (keyboard up).

```tsx
import { Tabs } from "expo-router";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useNotificationOffset } from "@mrmeg/expo-ui/hooks";

function ToastOffset() {
  useNotificationOffset({ bottom: useBottomTabBarHeight() });
  return null;
}

// Render <ToastOffset /> inside a tab screen (it must be a descendant of <Tabs>).
```

## Package Release

```sh
bun run pkg ui release -- --patch --publish
```

Use `--patch`, `--minor`, `--major`, or an exact version such as `0.2.0` (the
committed version itself releases without a bump). The command updates
`packages/ui/package.json` and `bun.lock`, runs `bun run packages:peer-check`
then `bun run pkg ui typecheck`, `test`, and `build`, packs one tarball, runs
`bun run pkg ui consumer-smoke -- --tarball <that tarball>`, and publishes that
same tarball with `npm publish <tarball> --access public` only when
`--publish` is present (which also requires a working `npm whoami`). Without
`--publish` it is the same bump and gate run as a dry run.

A clean working tree is required; commit first or pass `--allow-dirty`.

CI also installs and exports packed consumers against Expo 56, 57, and 58
(`.github/workflows/package-compatibility.yml`).

### GitHub Publishing

If npm login email is unavailable, publish through GitHub Actions trusted
publishing:

1. In npm package settings for `@mrmeg/expo-ui`, add a trusted publisher:
   GitHub Actions, owner `mrmeg`, repository `expo-template`, workflow filename
   `publish-packages.yml`.
2. Bump `packages/ui/package.json` in a commit and push it to `main`.

`publish-packages.yml` publishes every workspace package. It runs on a push to
`main` that changes a `packages/*/package.json` and on `workflow_dispatch`, using
npm OIDC rather than a checked-in token or local npm login. On push it releases
the committed version when that version changed in the push and npm does not
have it yet, through the same release script as the local command, then
publishes the smoked tarball with provenance and tags `expo-ui-v<version>`.
Manual runs take `package=ui`, `version` (`patch`, `minor`, `major`, or exact
`x.y.z`), and `ref` (default `main`); they bump the version and commit it to
`ref`, run the gates, publish, and tag. If a manual run fails after the bump
landed, rerun it with the exact current version (e.g. `version=0.1.3`) — the
committed version does not bump again.

Keep `repository.url` in `package.json` as
`git+https://github.com/mrmeg/expo-template.git`: npm trusted publishing checks
that metadata, and publish-time URL normalization can block OIDC auth.

If package settings block trusted publishing, add an npm automation or granular
publish token to GitHub Actions secrets as `NPM_TOKEN` and rerun the same
workflow; it is used only for the publish step. Keep npm tokens in developer or
CI configuration, never in the repository.

## Package Checks

```sh
bun run packages:peer-check
bun run pkg ui typecheck
bun run pkg ui test
bun run pkg ui build
bun run pkg ui pack
bun run pkg ui consumer-smoke
```

`pkg ui pack` is a dry pack, so the published file list and package size can be
inspected before release. `pkg ui consumer-smoke` installs the packed tarball
into a clean fixture, checks every documented export-map target resolves,
type-checks all public entrypoints, imports the Node-safe subpaths
(`constants/spacing`, `constants/motion`, `components/keyboardFocusRegistry`,
`state/notify` with `state/globalUIStore`, `state/SsrViewportContext`) in plain
Node, and runs iOS, Android, and web `expo export`s against the packed package
at the workspace's Expo version, without a custom Metro config. The web export's
source maps must show one copy of React, react-dom, react-native-web, and every
`@radix-ui/*` / `@rn-primitives/*` module: a consumer install that resolves two
copies of `@radix-ui/react-slot` crashes the web `AlertDialog` with
`React.Children.only expected to receive a single React element child`. Pass
`-- --tarball <file>` to smoke an existing tarball instead of building one.

### Design-system manifest

`pkg ui build` also writes `dist/design-system.json`
([`scripts/build-design-system-manifest.mjs`](../../scripts/build-design-system-manifest.mjs)):
the spacing, radius and icon scales, the palette, the light and dark themes, the
font variants, every component's variant and size values, and `icons` (the
builtin `IconName` list as `names`, Lucide's renamed-name `aliases`, and the
snapshot's `lucide` version), serialized out of `src` by the same extractor the
lint rules use. It is exported as
`@mrmeg/expo-ui/design-system.json`, and `@mrmeg/eslint-plugin-expo-ui` reads it
in projects that install this package instead of checking out its sources — which
is what lets the design-system rules quote this release's presets and tokens.
`pkg ui consumer-smoke` asserts the packed tarball carries it and that it parses at
`schemaVersion: 2` with a non-empty component list. The build fails rather than
writing an empty manifest, so a broken extractor cannot ship as "no rules to
enforce".
