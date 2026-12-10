<!-- GENERATED FILE - do not edit. Rebuild with `bun run docs:ui`. -->

<!-- Sources: LLM_USAGE.md, then docs/components/*.md (frontmatter restated as three lines under each heading) -->

# @mrmeg/expo-ui LLM Usage Guide

Read from `node_modules/@mrmeg/expo-ui/LLM_USAGE.md` before building app UI.

Run `bunx expo-ui-agents` in the app root so `AGENTS.md` carries these rules
without a read: it writes a marked section with the compact index and
version-matched doc paths of each installed `@mrmeg` package. Rerun it after
upgrading a package; `bunx expo-ui-agents --check` in CI fails when the section
is stale.

Component rules live in `docs/components/<Family>.md`; open only the families you use.

## First Rule

Do not recreate primitives this package already provides. Import from
`@mrmeg/expo-ui` and compose the exported components.

## Make The Decisions

The neutral Refined defaults are a placeholder, not a design. Each app decides:

- **Color:** a brand `accent` and `primary` through `setColors`; keep the neutral ground.
- **Shape:** a deliberate radius per slot through `setShape`, never one radius everywhere.
- **One distinctive move:** a typeface, an accent surface, an illustration. Spend it once.
- **Copy:** sentence case for every button, title and row; no em dashes in UI strings; no hype words (seamless, powerful, unlock).
- **Motion:** static by default. Animate one moment per screen that earns it; never stagger rows or sections.
- **Icons:** on a row or empty state only when it adds information; `ItemMedia` and `EmptyState` draw a bare glyph unless given `tile`.

## Stable Import Paths

```tsx
import { Button, StyledText, UIProvider } from "@mrmeg/expo-ui/components";
import { Button as ButtonDirect } from "@mrmeg/expo-ui/components/Button";
import { colors, spacing, typography } from "@mrmeg/expo-ui/constants";
import { useResources, useStyles, useTheme } from "@mrmeg/expo-ui/hooks";
import { globalUIStore, notify, ThemeColorScope, useThemeStore } from "@mrmeg/expo-ui/state";
import { configureExpoUiI18n, hapticLight } from "@mrmeg/expo-ui/lib";
// The root barrel re-exports the whole public surface:
import { Button, colors, UIProvider, useTheme } from "@mrmeg/expo-ui";
```

Importable paths: root, `components`, `components/*`, `constants`,
`constants/*`, `hooks`, `hooks/*`, `state`, `state/*`, `lib`, `fonts/allo-friendly`,
`fonts/allo-round`. Never import from
`@mrmeg/expo-ui/dist/*`, a source checkout path, or copied app-local component files.

Hosts: Expo 56–58 (58 in beta), React 19.2, React Native 0.85–0.88, React
Native Web 0.21.
Install the peer versions recommended by the consuming app's Expo SDK.

## Required App Setup

Call `useResources()` once near the Expo app root; it resolves `{ loaded, error }`
and loads the Allo Sharp weights (web: one stylesheet). Mount `UIProvider` once near the root; it owns the package
`Notification`, `StatusBar`, the default `@rn-primitives` portal host, and the
native keyboard-avoiding root. It is required before `Dialog`, `AlertDialog`,
`BottomSheet`, `Drawer`, `DropdownMenu`, `Popover`, `SelectContent`, `Tooltip`,
or `notify`.

```tsx
import { ThemeProvider } from "expo-router";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { UIProvider } from "@mrmeg/expo-ui/components";
import { colors } from "@mrmeg/expo-ui/constants";
import { useResources, useTheme } from "@mrmeg/expo-ui/hooks";

export function RootLayout() {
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

`UIProvider` props, all opt-out: `notification`, `portalHost`, `statusBar`
(default `true`), `keyboardAvoiding` (default `true` on native, `false` on web),
and `keyboardAvoidingProps` forwarded to the root wrapper. Native keyboard
avoidance is `react-native-keyboard-controller`, so mount its `KeyboardProvider`
above `UIProvider`; use `KeyboardAvoidingView` directly only for a subtree with
custom behavior.

Web setup, two more steps (every web theme color is a `var(--c-*)`, and the
theme store boots at `"system"`/light so the first client render matches the
server or exported HTML):

1. `app/+html.tsx`: put `getThemeCssVariables()` (from `constants`) in the
   global `<style>`, with the same overrides passed to `setColors` if the app
   re-brands; without it every theme color is unset. Optionally add a blocking
   inline script that sets `documentElement.dataset.theme` and `.contrast` from
   `localStorage[THEME_STORAGE_KEY]` / `[CONTRAST_STORAGE_KEY]` (from `state`)
   or the OS media queries, so the first frame paints right.
2. Root layout: `useEffect(() => syncThemeFromEnvironment(), []);`
   (`syncThemeFromEnvironment` from `state`). It reads the persisted preference
   and follows the OS color scheme, and returns its cleanup. Never call it
   during render or at module scope. Safe to call more than once: calls share
   one OS listener and each cleanup releases only its own call. `UIProvider`
   does not call it; without it a web app stays on the boot default until the
   user picks a theme. Optional on native, which loads the preference at
   startup.

i18n is optional. Do not add app-level i18n setup just to use this package;
plain children and `text` props work without `i18next` or `react-i18next`. `tx`
props render their fallback text when provided, otherwise the key.

```tsx
import { configureExpoUiI18n } from "@mrmeg/expo-ui/lib";
import { i18n } from "./i18n";

configureExpoUiI18n((key, options) => i18n.t(key, options));
```

## Theme And Text Rules

- Use `useTheme()` and semantic tokens instead of hardcoded colors.
- Use `StyledText` or its semantic aliases instead of raw `Text` for app UI.
- Use `Button.preset`, not `variant`.
- Button visible heights: `sm` 28, `md` 32, `lg` 40. `TextInput`/`Select`: 32/36/40. `Toggle` sizes are `sm`/`default`/`lg` (32/36/40). `Tabs`: `sm`/`md` (32/36). `SegmentedControl` `md` ≈32 (iOS, web) / 40 (Android) / `lg` 44.
- Web SSR paints the visitor's scheme: wrap the root layout in `<InitialSchemeProvider scheme>` (`@mrmeg/expo-ui/state`) with the `"light"`/`"dark"` value read from a cookie on both server and client (template: `shared/ssrColorScheme.ts`, written by `+html.tsx` and `client/features/app/colorSchemeCookie.ts`); `useTheme()` uses it until `hasLoadedTheme`. Never read `localStorage` for the first render.
- Web console hygiene: animate with `useNativeDriver: shouldUseNativeDriver` (`@mrmeg/expo-ui/lib`), never `true`; set `pointerEvents` in `style`, never as a prop (react-native-web deprecates the prop, and its lazy warning module has overflowed the first SSR render of deep routes).
- Motion: `durations` / `easings` (`constants`), `MotionView` (`lib`), `usePresence` / `useCollapse` (`hooks`); import `react-native-reanimated` only in `.native` files; Jest: `setupFiles: ["@mrmeg/expo-ui/jest-setup"]`.
- Haptics are one setting: `<UIProvider haptics="off" | "selection" | "all">` (default `"selection"`: Switch/Checkbox/Toggle/ToggleGroup/SegmentedControl/ThemeSelector tap on change; `"all"` adds a light tap on press for Button, pressable Card and Item). Do not call `expo-haptics` per control; force one Button with `haptic`. Pressed/disabled looks come from `interaction.pressedOpacity` / `interaction.disabledOpacity` in `@mrmeg/expo-ui/constants`.
- Keep app monitoring, auth, API, and domain behavior outside this package.

Semantic color tokens on `theme.colors`: `surfaceSunken`, `background`,
`foreground`, `card`, `cardForeground`, `popover`, `popoverForeground`, `text`,
`textDim`, `muted`, `mutedForeground`, `border`, `borderStrong`, `input`, `ring`,
`overlay`, `primary`, `primaryForeground`, `secondary`, `secondaryForeground`,
`accent`, `accentForeground`, `link`, `destructive`, `destructiveForeground`,
`success`, `warning`.

Token intent:

- `primary`: neutral action color; `secondary`: neutral secondary surface
- `accent`: teal dot and fills; `link`: link text
- `input`: form-control border; `ring`: focus outline
- `popover`: elevated overlay surface
- `surfaceSunken`: app-chrome surface one tier below `background`
- `borderStrong`: hairline for elements on filled surfaces, where `border` blends in

Elevation is a surface-tier ladder plus a hairline `border`: `surfaceSunken`
(chrome) < `background` < `card`/`popover` < `muted`. In dark, `getShadowStyle`
presets other than `subtle` add a 1px inset top highlight; `subtle` (Button,
Card) is a 1px light shadow and none in dark unless `elevation: "layered"`. A
fork that overrides `background`, `card`, or `popover` should
re-check against the template's `/looks/surface-lab`.

Defaults are the Refined look; `applyLook(classicLook)` restores the pre-0.35 look. See README "Looks and treatments".

On web every `theme.colors.*` value is a CSS custom property (`var(--c-*)`), so
themes swap in CSS when `html[data-theme]` changes; native keeps literals. Both
web schemes share one `colors` object (`colors.light.colors ===
colors.dark.colors`); re-brand with `setColors`, never by mutating it. Hex
alpha concatenation (`theme.colors.x + "15"`) does **not** work — use
`withAlpha(theme.colors.x, 0.08)`, exported standalone from `hooks` and from
`useTheme()`. For sinks that cannot take `var()` (e.g. `<meta name="theme-color">`)
use `rawThemeColors.light/.dark` or `resolveRawColor(color, scheme)`;
`getThemeCssVariables(overrides?)` emits the `--c-*` definitions for an app's
`+html.tsx`. All three come from `@mrmeg/expo-ui/constants`.

Use `getShadowStyle(type)` for elevation — `base`, `soft`, `sharp`, `subtle`,
`elevated`, `glass`, `card`, `cardHover`, `cardSubtle` — returning a
cross-platform `boxShadow` (RN 0.85 + react-native-web 0.21 deprecate the legacy
`shadow*` props). `glow` exists but is not for CTAs or primary buttons. Use
`getFocusRingStyle(offset?)` for web focus styling. Keep web controls compact;
package controls already provide native hit slop or 44px touch rows.

Use `useStyles()` for memoized theme-aware local styles. Its factory receives
`{ theme, spacing, withAlpha }`:

```tsx
const { styles } = useStyles(({ theme, spacing, withAlpha }) => ({
  content: {
    paddingVertical: spacing.md,
    gap: spacing.sectionSpacing,
  },
  selectedIcon: {
    backgroundColor: withAlpha(theme.colors.primary, 0.12),
  },
}));
```

Layout spacing uses semantic density tokens, not raw scale steps:
`spacing.screenPadding` (16) for the one horizontal inset of a screen or block,
`spacing.sectionSpacing` (24) between sections and `ItemGroup`s,
`spacing.dialogPadding` (20) for dialogs, and `spacing.rowPaddingY`/`rowPaddingX`
(10/16) with `spacing.rowGap` (12) for list rows. `Item` already applies the row
tokens and keeps a 44px hit area on native while rendering 40px on web.
`spacing.cardPadding` (16) is the inner padding of `Card` and `StatCard` tiles,
not a layout inset. See Screen Layout below.

When the saved theme preference is `system`, the package theme store owns the OS
color-scheme and contrast subscription (web included). Do not add app-local
Appearance or `matchMedia` listeners. `THEME_STORAGE_KEY` (from
`state`) is the persisted-preference key, for a pre-boot theme script.

`useTheme()` resolves colors in three layers, last wins: package defaults →
global brand (`useThemeStore.getState().setColors(overrides)`) → scoped override
(`ThemeColorScope`). Each override is `{ light?, dark? }` of
`Partial<ThemeColors>`; only the keys you pass are replaced. Wrap a subtree in
`<ThemeColorScope colors={{ light, dark }}>` for colors that must not leak
(previews, embeds): React context, its keys beat the global
brand, nested scopes merge (inner wins). `<LookScope look?>` (`state`) renders
its subtree in one look (default `refinedLook`) whatever the app applied; a
`ThemeColorScope` inside it colors that subtree. With no override at either layer,
`useTheme()` returns the base theme by reference.

Fonts and shape have matching global injection points. `setFonts({ families: {
sansSerif?, serif?, mono? }, webWeightStrategy? })` replaces the bundled faces
(Allo / Georgia / system-mono) everywhere text renders; partial groups and
weights are fine (missing weights fall back to `regular`), and an overridden
`sansSerif` makes `useResources` skip downloading Allo (call `setFonts` before
mount). Each group takes `italic: { weight: face }`. `webWeightStrategy:
"family"` fits per-weight `expo-font` faces, `"numeric"` (default) one
multi-weight CSS family. `useResources({ serif: "newsreader", serifFonts })`
and `{ sans: "inter", sansFonts }` opt into the presets (README "Typography").
`setShape({ button?, input?, card?, sheet?, badge?, dialog? })` re-shapes a
slot globally (`{ borderRadius }`; `button` also takes `withShadow`): `input`
reaches TextInput, Select and InputOTP; `card` Card, StatCard, bordered
EmptyState and SkeletonCard; `sheet` the BottomSheet's top corners; `dialog`
Dialog and AlertDialog. Per-instance props and caller `style` always win. Extra
color tokens are declared by augmenting `ThemeColorExtensions` (README
"Extending the palette"); provide every key in both schemes.

`@mrmeg/eslint-plugin-expo-ui` (`bun add -d`) enforces these rules as ESLint
diagnostics (raw colors, off-scale spacing and radius, appearance overrides on
package components, raw primitives), quoting this package's `design-system.json`.
Its first npm release is pending. Config:
https://raw.githubusercontent.com/mrmeg/expo-template/main/packages/lint/README.md

## Screen Layout

Build screens flat. On a 390 pt phone every nested inset comes out of the
content: a settings group boxed inside a padded screen puts its rows 33 pt from
each edge (16 screen + 1 border + 16 row) and leaves 324 pt for them; the same
rows in an `ItemGroup` sit 16 pt in and get 358 pt.

- **Every screen root is `Screen`, with explicit `edges`.** `<Screen
  edges={["bottom"]} scroll>` under a Stack header; `edges={["top"]}` above a
  tab bar; `["top", "bottom"]` for a headerless screen or a modal; `[]` when the
  navigator insets both. Never pad `insets.top` under a header or
  `insets.bottom` above a tab bar (double padding), and never leave a headerless
  screen without `"top"` (content under the Dynamic Island). `scroll` puts the
  insets on the content container; `padded={false}` for full-bleed `ItemGroup`
  rows; `contentContainerStyle` padding adds to the insets. Read insets with
  `useWindowInsets()` (works inside modals and native sheets too), not
  `useSafeAreaInsets()`.
- **One horizontal inset per screen: `spacing.screenPadding` (16).** Either a
  container pads or its children do, never both. `Item` rows, and `ItemGroup`
  titles and footers, carry the 16 themselves, so a scroll view of
  `ItemGroup`s gets no horizontal padding; text, forms, and buttons between the
  groups pad their own wrapper.
- **No boxes as layout.** Never wrap a section, a form, or a group of rows in a
  bordered, shadowed, or tinted rounded `View`, or in a `Card`. Separate
  sections with a header (an `ItemGroup` title, `SectionHeader`),
  `spacing.sectionSpacing`, or a hairline (`Separator`).
- **Lists and settings: `ItemGroup` + `Item`.** Full-width rows and touch
  targets, hairlines inset under the title, no card per row, no border around
  the group. Pass the rows as direct children (a mapped array works; a
  Fragment counts as one row) and leave `separator` off: the group draws the
  line under every row but the last. A `Switch`, `Checkbox` or `Toggle` in
  `ItemActions` is named by the row's `ItemTitle` automatically (its text as
  `accessibilityLabel` / `aria-label`; a composed title links by id after
  hydration); pass `accessibilityLabel` only when the title is not the right
  name.
- **Forms:** fields span the column, grouped under section headers, not cards.
- **Primary content fills the width.** QR codes, photos, maps, media, and
  charts size to the column (`width: "100%"` with `aspectRatio`, or a size
  computed from the column width), never a fixed size floating in whitespace.
  A photo library is a grid of width-sized tiles, not rows of 56 pt thumbnails.
- **Wide screens:** cap and centre the column instead of boxing it: `width:
  "100%", maxWidth: 640, alignSelf: "center"` on the scroll view's
  `contentContainerStyle` (960 for dense grids and dashboards).
- **When a `Card` is right:** one item in a collection (a feed entry, a grid
  tile, a carousel slide) or a single tappable object. Its parts pad
  `spacing.cardPadding`, a tile's inner padding. Never nest Cards or put one in
  a padded panel. `StatCard` follows the same rule (tiles in a scrolling
  metrics rail, or one tappable metric); a summary of numbers is flat text on
  the gutter.
- Dialog, sheet, and popover chrome keep their own surfaces; these rules are
  for screen content.

The complete flat screen is the Minimal Example in
[`docs/components/Item.md`](docs/components/Item.md#minimal-examples).

## Component Use-Case Index

Check this before creating a new app-local primitive. All components come from
`@mrmeg/expo-ui/components`; `@mrmeg/expo-ui/components/<Name>` also works.

<!-- component-index:start -->
| Component | Use for |
|---|---|
| [Accordion](docs/components/Accordion.md) | Multi-section disclosure |
| [Alert](docs/components/Alert.md) | Cross-platform imperative alerts |
| [AnimatedView](docs/components/AnimatedView.md) | Entrance and visibility animation |
| [AudioPlayer](docs/components/AudioPlayer.md) | Audio with themed controls |
| [Avatar](docs/components/Avatar.md), `AvatarGroup` | Profile images with initials/icon fallback |
| [Badge](docs/components/Badge.md) | Short status labels |
| [BottomSheet](docs/components/BottomSheet.md) | Mobile-first modal sheets |
| [Button](docs/components/Button.md) | Commands and CTAs |
| [Card](docs/components/Card.md) | One item in a collection (feed entry, grid tile, carousel slide) or a single tappable object |
| [Carousel](docs/components/Carousel.md) | Horizontally snapping slide row with pressable dots |
| [Checkbox](docs/components/Checkbox.md) | Boolean selection |
| [Collapsible](docs/components/Collapsible.md) | One-off disclosure |
| [Dialog](docs/components/Dialog.md), `AlertDialog` | Modal decisions and custom modal content |
| [DismissKeyboard](docs/components/DismissKeyboard.md) | Tap-away keyboard dismissal |
| [Drawer](docs/components/Drawer.md) | Side panels and drawer navigation |
| [DropdownMenu](docs/components/DropdownMenu.md) | Menus and command lists |
| [EmptyState](docs/components/EmptyState.md) | No-data or recoverable error regions |
| [ErrorBoundary](docs/components/ErrorBoundary.md) | React render error fallback |
| [Glass](docs/components/Glass.md) | Chrome floating over content: back button, chip, buy bar |
| [Hydrated](docs/components/Hydrated.md) | Holding a Radix-backed subtree on a server-rendered web route until hydration, to avoid a `useId` mismatch |
| [Icon](docs/components/Icon.md) | Registered Lucide glyphs or custom art with theme tokens |
| [IconButton](docs/components/IconButton.md) | Icon-only command; `accessibilityLabel` required; ≥44 pt hit area; adjacent `sm` IconButtons need a ≥16 pt gap (hit slop extends 8 pt) |
| [Image](docs/components/Image.md) | Any picture |
| [InputOTP](docs/components/InputOTP.md) | Verification code entry |
| [Item](docs/components/Item.md), `ItemGroup` | List / settings rows with density tokens; a pressable row takes `accessibilityLabel` / `Hint` / `accessibilityActions`, `testID`, `ref`; `ItemGroup`: A titled group of full-width `Item` rows with inset hairlines and an optional footer |
| [KeyboardAvoidingView](docs/components/KeyboardAvoidingView.md) | Native keyboard-aware layout root |
| [Label](docs/components/Label.md) | Accessible form labels |
| [MaxWidthContainer](docs/components/MaxWidthContainer.md) | Centered responsive width |
| [Media](docs/components/Media.md), `MediaControlButton`, `MediaScrubber` | Icon control over video or images; seek bar |
| [MediaLibrary](docs/components/MediaLibrary.md), `MediaTile`, `MediaGrid`, `MediaSelectionBar`, `UploadQueue` | One square tile of a media library; a grid of square tiles; select-all, count, Clear, Delete (N) over a grid; uploads in progress |
| [MediaViewer](docs/components/MediaViewer.md) | Full-screen lightbox over images and videos |
| [Notification](docs/components/Notification.md) | Global toast surface |
| [Popover](docs/components/Popover.md) | Anchored contextual content |
| [Progress](docs/components/Progress.md) | Determinate or indeterminate progress |
| [RadioGroup](docs/components/RadioGroup.md) | Mutually exclusive choices |
| [Screen](docs/components/Screen.md) | Page container with required safe-area `edges`, one horizontal inset, optional scroll |
| [SectionHeader](docs/components/SectionHeader.md) | Title and description that introduce a section |
| [SegmentedControl](docs/components/SegmentedControl.md) | Native segmented picker (`@expo/ui`); `size="lg"` = 44 pt drawn control; a value not in `values` selects none |
| [Select](docs/components/Select.md) | Option menus |
| [Separator](docs/components/Separator.md) | Horizontal or vertical dividers |
| [Skeleton](docs/components/Skeleton.md), `SkeletonText`, `SkeletonAvatar`, `SkeletonCard` | Loading placeholders |
| [Slider](docs/components/Slider.md) | Numeric value selection (`@expo/ui`) |
| [StatCard](docs/components/StatCard.md) | Metric tile in a collection (a scrolling KPI rail) or one tappable metric |
| [StatusBar](docs/components/StatusBar.md) | Theme-aware native status bar |
| [StyledText](docs/components/StyledText.md) | Theme-aware typography |
| [Switch](docs/components/Switch.md) | Binary settings |
| [Tabs](docs/components/Tabs.md) | In-page tabbed views |
| [TextInput](docs/components/TextInput.md) | Text entry with label, helper/error text, clear, password reveal |
| [ThemeSelector](docs/components/ThemeSelector.md) | System / Light / Dark switch wired to the theme store; icon-only fits an `ItemActions` slot, `showLabels` stretches |
| [Toggle](docs/components/Toggle.md), `ToggleIcon` | Pressed/unpressed control; an `iconOnly` toggle needs `accessibilityLabel` (dev warns once) |
| [ToggleGroup](docs/components/ToggleGroup.md) | Single or multi toggle groups |
| [Tooltip](docs/components/Tooltip.md) | Short hover/focus help |
| [Video](docs/components/Video.md) | Inline video |
<!-- component-index:end -->

## Component Selection Rules

- `Button` commands · `IconButton` an icon-only command · `Toggle` one pressed state · `ToggleGroup` a related set · `Switch` binary settings · `RadioGroup` few exclusive choices · `Select` longer option sets.
- `Dialog` blocking decisions · `Popover` contextual controls · `Tooltip` short explanations · `DropdownMenu` action lists.
- `ItemGroup` + `Item` lists and settings · `Card` one item in a collection or one tappable object, never a wrapper around a section, form, or row group, never nested · `EmptyState` no-data or recoverable errors · `Skeleton` loading content with stable layout · `Progress` real or indeterminate progress.
- A plain `View` whose `opacity`/`pointerEvents` follows state must be `collapsable={false}` on Android (Fabric re-parents its children on the flip; a flip racing a navigation pop crashes). Package surfaces are pinned; spread `stateSurfaceProps()` from `@mrmeg/expo-ui/lib` on app-owned ones. `Pressable` already pins itself.

Every compound part has a named export (`CardHeader`, `AccordionItem`,
`SelectContent`, …). Dot notation exists only on `AlertDialog`, `BottomSheet`,
`Button`, `Dialog`, `Drawer`, `Popover`, `RadioGroup`, `Select`, `Tabs`, and
`Tooltip` — `Card`, `Accordion`, `Collapsible`, `DropdownMenu`, `Item`,
`Skeleton`, `Toggle`, and `ToggleGroup` are named exports only.

## Media

Media components are subpath-only. Import `Image`, `Video`, `AudioPlayer` and
`MediaViewer` from `@mrmeg/expo-ui/components/Image`, `components/Video`,
`components/AudioPlayer` and `components/MediaViewer`, never from the
`components` barrel or the root: the barrel stays free of media modules, so an
app that never renders media installs nothing new. A test
(`src/__tests__/mediaPeers.test.ts`) fails if anything reachable from the root
barrel imports a media peer.

Media peers and the iOS 26 swipe-back note: [`docs/components/Media.md`](docs/components/Media.md).

## Validation

Changing package code or shipped docs? Run the gates from the monorepo root:
`typecheck`, `test`, `build`, `pack`, `consumer-smoke` (`bun run pkg ui <gate>`).
Docs-only changes need at least `bun run pkg ui pack`, which proves the new docs
land in the npm tarball.

---

<!-- Source: docs/components/Accordion.md -->

# Accordion

- Components: `Accordion`, `AccordionContent`, `AccordionItem`, `AccordionTrigger`
- Use for: Multi-section disclosure
- Instead of: Custom FAQ/settings expanders

Use the compound parts instead of custom expanders.

`AccordionContent` animates its height open and closed over `durations.normal`
with `ease-in-out` (a CSS transition on web, Reanimated shared values on the UI
thread on native), and an item closing as another opens keeps the total height
level. Closed content unmounts once the close has run; pass `forceMount` to keep
it mounted while closed, clipped to height 0 and `aria-hidden`. An item open on
the first render does not animate, and server markup has it at full height. The
first open of an item can join the curve with a step of a few px while its
content is measured. Under reduce motion it opens and closes at once. A `style`
on `AccordionContent` applies to the content view inside the clip.

On native the content is measured out of flow, so it does not contribute to
the accordion's width: give `Accordion` its width from its parent (stretch)
rather than letting it shrink-wrap.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).

---

<!-- Source: docs/components/Alert.md -->

# Alert

- Components: `Alert`
- Use for: Cross-platform imperative alerts
- Instead of: `window.alert` or duplicated RN/web branching

Avoid `window.alert` and duplicated native/web branching.

---

<!-- Source: docs/components/AnimatedView.md -->

# AnimatedView

- Components: `AnimatedView`
- Use for: Entrance and visibility animation
- Instead of: Hand-rolled one-off Animated wrappers

Keep simple reveal effects in this wrapper. A screen is static by default: use `AnimatedView` for the one moment per screen that earns an entrance (a result arriving, a first-run reveal), never per row or per section, and never to stagger a list. `delay` orders the pieces of one reveal.

`AnimatedView` runs an entrance with core `Animated` through
`useStaggeredEntrance` (from `hooks`): `type` is `fade` (default),
`fadeSlideUp`, `fadeSlideDown` or `scale`, over `enterDuration` (200 ms) after
`delay`. A view that was server-rendered or present during hydration starts and
stays at its final state, so server markup never ships hidden and nothing
animates while the page hydrates; views that mount after hydration, and every
native view, animate in. Nothing animates under reduce motion. A
`pointerEvents` prop is folded into `style`, since react-native-web deprecates
the prop.

---

<!-- Source: docs/components/AudioPlayer.md -->

# AudioPlayer

- Components: `AudioPlayer`
- Use for: Audio with themed controls

`AudioPlayer` (`components/AudioPlayer`, needs `expo-audio` and `expo-image`):
a themed, flat audio player with the same controls on iOS, Android and web,
including desktop browsers. It draws no container; put it in a `Card` (one
item in a collection) or an `Item` row.

```tsx
import { AudioPlayer } from "@mrmeg/expo-ui/components/AudioPlayer";

<AudioPlayer source={note.url} title="Voice note" />
<AudioPlayer
  variant="full"
  source={episode.url}
  title={episode.title}
  subtitle={show.name}
  artwork={show.cover}
  onEnd={playNext}
/>
```

- `variant="compact"` (default) is one 44 pt row: play and pause, a scrubber,
  and the total length until it starts, then the elapsed time. Use it for
  voice notes and attachments. `variant="full"` adds 56 pt `artwork`, a
  `title` over a `subtitle`, a full-width scrubber, elapsed and `-remaining`
  times, and a speed button (1×, 1.25×, 1.5×, 2×, 0.75×; `showSpeed={false}`
  hides it). Use it for episodes and tracks. `showMute` adds a mute button in
  either variant.
- `title` also names the controls for assistive tech ("Play {title}", "Pause
  {title}"). The scrubber announces the position in words, and the numeric
  times are hidden from assistive tech. On iOS a magic tap on the player
  toggles play.
- Words go through `translateText` under `media.play`, `media.pause`,
  `media.playTitle` and `media.pauseTitle` (with `{ title }`), `media.loading`,
  `media.audioError`, `media.mute`, `media.unmute`, `media.playbackSpeed`
  (with `{ rate }`), `media.audioPlayer` and the shared `media.seek` /
  `media.live`; the English fallback is already filled in.
- Web: focus the player, then Space or K plays and pauses, ←/→ move 5 s, and M
  mutes (with or without the `showMute` button, which only shows the state).
  The keys act only while focus is inside the player.
- A source that fails to load, or no `source` at all, disables the controls
  and shows "Audio unavailable" in place of the time; `onError(message)` is
  called once per message. A play request the browser refuses (autoplay
  before a gesture) is reported to `onError` but leaves the player usable.
  `onEnd` fires when playback reaches the end (not while `loop`), and the next
  play starts from 0. A live stream, whose length is never known, shows
  `Live` and disables the scrubber.
- Scrubbing pauses a playing clip, seeks on release and resumes. To own the
  player (to read it elsewhere, or to set `useAudioPlayer` options such as
  `downloadFirst`, `crossOrigin` or `updateInterval`), create it with
  `useAudioPlayer(source, options)` and pass it as `player`. The component then
  never pauses, replaces or releases it. Without `player` it creates one,
  pauses it on unmount and releases it.
- Web server rendering: `expo-audio`'s web player builds an
  `HTMLAudioElement`, which a server does not have. `AudioPlayer` renders the
  same layout with a disabled play button and `--:--` on the server and
  through the hydration pass, and creates the player once hydrated (on
  native, and whenever you pass `player`, at once). Do not call
  `useAudioPlayer` during a server render yourself.
- The audio session is yours. `AudioPlayer` never calls `setAudioModeAsync`,
  which is process-wide, so set it once at app start:
  - iOS plays nothing with the silent switch on unless you call
    `setAudioModeAsync({ playsInSilentMode: true })`.
  - Background playback needs the `expo-audio` config plugin (its
    `enableBackgroundPlayback` adds the iOS `audio` background mode and the
    Android foreground service) and
    `setAudioModeAsync({ shouldPlayInBackground: true })`. On Android,
    sustained background playback also needs `lockScreen`.
  - `lockScreen` publishes `title`, `subtitle` (as the artist) and `artwork`
    to the lock screen and notification while playing, and clears them on
    unmount. It requires `setAudioModeAsync({ interruptionMode: "doNotMix" })`.
- Web, remote files: an `<audio>` element plays a file from another origin
  without CORS headers. The server must send `Access-Control-Allow-Origin`
  for the page's origin only when you pass `headers` in the source or create
  the player with `downloadFirst` or `crossOrigin`.
- Platform gaps, from reading `expo-audio` 58.0.10: its web player reports
  `isLoaded: true` and `isBuffering: false` on every update, so the loading
  spinner (shown on native while buffering, or between play and load) never
  appears on web. `AudioPlayer` does not read a file's embedded ID3 cover art:
  the `artwork` prop is the only picture. Per-format results (MP3 CBR and VBR,
  WAV, FLAC, Ogg and WebM Opus, long files, live, broken files) are in the
  Media Lab Audio section (`/media-lab`) and its `observed` badges.

---

<!-- Source: docs/components/Avatar.md -->

# Avatar

- Components: `Avatar`, `AvatarGroup`
- Use for: Profile images with initials/icon fallback
- Instead of: Circles with a nested `Image` plus initials `Text`

- `Avatar` with both `source` and `name` whenever both exist: `name` supplies the initials shown when the image is absent, still loading, or failed, plus the default accessibility label. Inside `AvatarGroup`, set `size`/`shape` on the group — children inherit them and gain the ring; the group's count is a hidden summary node, so each member stays individually announceable and the group needs no `accessible` wrapper.
- `testID` lands on the avatar's root.

---

<!-- Source: docs/components/Badge.md -->

# Badge

- Components: `Badge`
- Use for: Short status labels
- Instead of: Custom pill `View` + `Text`

Prefer over custom pill views.

- `variant="tinted"` with a `tone` (`success`, `warning`, `info`, `destructive`, `neutral`, the default) is a soft fill of the tone over the background with text in the tone, darkened or lightened until it reads at 4.5:1 or better on that fill, in every look, scheme and contrast level (brand colors from `setColors` included, given as hex or `rgb()`; another format falls back to the `secondary` colors). Use it for status that sits in content, such as an order's state in a row; the solid variants stay for the loud cases.
- `testID` lands on the badge's root.

```tsx
<Badge variant="tinted" tone="success">Paid</Badge>
<Badge variant="tinted" tone="warning">Due soon</Badge>
```

---

<!-- Source: docs/components/BottomSheet.md -->

# BottomSheet

- Components: `BottomSheet`, `BottomSheetTrigger`, `BottomSheetContent`, `BottomSheetHandle`, `BottomSheetHeader`, `BottomSheetBody`, `BottomSheetFooter`, `BottomSheetClose`
- Use for: Mobile-first modal sheets
- Instead of: Custom absolute-position sheets

`BottomSheet` renders the platform's native sheet through `@expo/ui` (iOS
SwiftUI `.sheet()`, Android Material3 `ModalBottomSheet`, web `vaul`). The
platform owns gestures and keyboard avoidance: `swipeEnabled`, `avoidKeyboard`,
and `dismissKeyboardOnDrag` are accepted for call-site ergonomics but have no
effect. On iOS the sheet presentation lifts or shrinks the hosted content so
`Footer` and the tail of `Body` end at the keyboard's top (device-verified);
on Android Material3 shrinks the sheet and `@expo/ui`'s `RNHostView` re-reports
its size to the shadow tree, which needs the app built against
`expo-modules-core` >= 57.0.4 (expo/expo#47778) — below that the column keeps
its detent height and `Footer` sits under the keyboard; the sheet warns once in
dev on Android, and the fix is `npx expo install --fix` plus a rebuild, never
padding in app code. Do not nest a `KeyboardAvoidingView` inside a
sheet. `BottomSheet.Content` mounts the tap-away keyboard-dismiss boundary on
its column, and `BottomSheet.Body` sets `keyboardShouldPersistTaps="always"` on
its ScrollView so that boundary owns dismissal; do not pass `never`. Sheet
content stays in the screen's React tree although it is drawn in another
window, so a ScrollView *around* a `BottomSheet` on the default
`keyboardShouldPersistTaps="never"` claims the first tap on any sheet control
(`Footer` included) while a sheet field is focused and blurs the field instead:
give scroll views that contain a sheet `keyboardShouldPersistTaps="always"` (or
`"handled"`), or use `DismissKeyboard`; the sheet warns once in dev on Android
when it sees such a tap. `Slider` and `SegmentedControl` are also
`@expo/ui`-backed.

`BottomSheet` `onDismissed` fires once per close after the sheet is fully gone
on every platform (iOS: `@expo/ui`'s native SwiftUI `onDismiss` event, after
the transition; Android: `@expo/ui`'s post-animation close callback; web: the
HTML `<dialog>` `close` event at the end of the exit animation). Open the next
modal — a `Dialog`, a native stack modal — from `onDismissed`, never from
`onOpenChange(false)` or a timer: on iOS the sheet is still dismissing when
`onOpenChange` fires and a `Modal` presented then is rejected.

`BottomSheet.Content` themes the native sheet surface with the card color. Pass
`backgroundStyle={{ backgroundColor: "transparent" }}`, plus a `style` clearing
the content column's card fill, when custom chrome such as a glass backdrop must
show through.

---

<!-- Source: docs/components/Button.md -->

# Button

- Components: `Button`, `ButtonText`, `ButtonIcon`
- Use for: Commands and CTAs
- Instead of: Pressable plus custom text styling

- `disabled` blocks the press (no `onPress`, no scale/haptic, out of the web tab order). To keep a button focusable and pressable while announced and dimmed as disabled — so the press can explain why — use `aria-disabled` (or `accessibilityState={{ disabled: true }}`), never a hand-rolled opacity style.

- The default radius is 8 (`spacing.radiusSm`, retuned through `setShape({ button })`). The `link` preset's text is the `link` color token, not `accent`, and the `default` preset's shadow is the hairline `subtle` (none in dark).

- Use `Button size="sm"` for compact popover, tooltip, and toolbar triggers; nested `StyledText` inherits the Button size.

- Native touch targets in tight rows: by default `Button` reaches 44 pt vertically via vertical-only `hitSlop` on native (`left: 0, right: 0`, so neighbours in an 8 pt row never overlap sideways) and a transparent vertical hit extender on web. Under React Native's New Architecture (Fabric), touches outside a parent's bounds never reach descendants, so `hitSlop` is clipped whenever a 28, 32, or 40 pt button sits in a row shorter than 44 pt. Two ways out: pass `minTouchTarget` (default `false`) to reserve a real 44 pt of height on the root `Pressable` (and 44 pt of width for icon-only buttons) with the drawn surface centred inside and no negative margins — suppressing default `hitSlop` and the web hit extender so they do not stack, while `asChild` popovers/menus anchor to the 44 pt root box — or give the enclosing row `minHeight: spacing.touchTarget` (44 pt) so `hitSlop` stays inside the row and `asChild` triggers keep anchoring to the drawn surface edge.

---

<!-- Source: docs/components/Card.md -->

# Card

- Components: `Card`, `CardHeader`, `CardContent`, `CardFooter`, `CardTitle`, `CardDescription`
- Use for: One item in a collection (feed entry, grid tile, carousel slide) or a single tappable object
- Instead of: Hand-rolled bordered tiles; never a box around a section, form, or row group

Not a layout box: never around a section, form, or row group; never nested. Parts pad `spacing.cardPadding`.

`testID` and the accessibility props (`accessibilityLabel`, `accessibilityHint`, `accessibilityRole`, `accessibilityState`, `aria-*`, `accessible`) land on the card's root, so a test or screen reader finds the card without a wrapping `View`. With `onPress` the role defaults to `button` and `disabled` is merged into `accessibilityState`.

---

<!-- Source: docs/components/Carousel.md -->

# Carousel

- Components: `Carousel`
- Use for: Horizontally snapping slide row with pressable dots
- Instead of: Snap `ScrollView` plus manual offset math

- `Carousel` for a horizontal snap row of a known, small set of slides. It renders every child (no virtualization), so slides survive into the exported HTML shell and the first client frame; use `FlatList` for large or unbounded data. Dots are pressable and jump to their slide. A fractional `itemWidth` (default `0.85`) measures the viewport until the first layout, so pass absolute pixels (`> 1`) when the parent is narrower than the window and the first frame matters.

---

<!-- Source: docs/components/Checkbox.md -->

# Checkbox

- Components: `Checkbox`
- Use for: Boolean selection
- Instead of: Custom checkmark controls

`indeterminate` with `checked={false}` draws the dash and reads as "mixed"; pressing it checks.

---

<!-- Source: docs/components/Collapsible.md -->

# Collapsible

- Components: `Collapsible`, `CollapsibleContent`, `CollapsibleTrigger`
- Use for: One-off disclosure
- Instead of: Local animated height wrappers

Use for advanced settings or helper sections.

`Collapsible` owns its open state: controlled with `open` and `onOpenChange`, or
uncontrolled from `defaultOpen`. `CollapsibleContent` must be inside the
package's `Collapsible` and throws otherwise.

`CollapsibleContent` animates its height open and closed over
`durations.normal` with `ease-in-out` (a CSS transition on web, Reanimated
shared values on the UI thread on native). Closed content unmounts once the
close has run; pass `forceMount` to keep it mounted while closed, clipped to
height 0 and `aria-hidden`. Content open on the first render does not animate,
and server markup has it at full height. An open section keeps following its
content's height when children measure a frame after mount (such as an Android
Compose `TextInput`) or grow and shrink later (such as a validation error line
appearing) without re-running the open animation. The first open can join the curve with
a step of a few px while the content is measured. Under reduce motion it opens
and closes at once. A `style` on `CollapsibleContent` applies to the content
view inside the clip.

On native the content is measured out of flow, so it does not contribute to
the collapsible's width: give `Collapsible` its width from its parent
(stretch) rather than letting it shrink-wrap.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).

---

<!-- Source: docs/components/Dialog.md -->

# Dialog

- Components: `Dialog`, `AlertDialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription`, `DialogClose`, `AlertDialogTrigger`, `AlertDialogContent`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogAction`, `AlertDialogCancel`
- Use for: Modal decisions and custom modal content
- Instead of: Custom modal overlays

Requires root `UIProvider` portal host.

`Dialog` and `AlertDialog` present their content through React Native's `Modal`
on iOS, rendered inline where the dialog sits (transparent, `overFullScreen`,
unanimated; the package fade/scale run inside), so it stacks above whatever
screen, native stack modal or sheet contains it; `portalHost` is honored on
Android and web only. `@expo/ui`-hosted controls (`TextInput`, `Slider`,
`SegmentedControl`) need a view controller above them and render as empty,
unfocusable boxes inside react-native-screens' `FullWindowOverlay`, which
`Drawer`, `Popover`, `Select`, `DropdownMenu` and `Tooltip` still use on iOS —
keep hosted controls out of those, and do not place a `Dialog` inside their
content (no view controller to present from; render it at screen level and open
it from the item's `onPress`). The dialog owns keyboard avoidance on iOS and
Android (its content sits outside `UIProvider`'s root avoidance on both: the iOS
Modal and the Android portal host): the centered container is a package
`KeyboardAvoidingView` (`behavior="padding"`), the card recenters above the
keyboard with fields and footer visible, and `useKeyboardAvoidance()` is `true`
in dialog content; do not wrap dialog content in another `KeyboardAvoidingView`.
Web has no software keyboard and no avoidance owner. Dialog content owns tap-away
keyboard dismissal on iOS and Android (the same boundary as `DismissKeyboard`,
on the `Dialog` card itself and on the `AlertDialog` centered container:
dead-space taps hide the keyboard on release, a `Dialog` backdrop tap closes the
dialog and the keyboard with it, controls and fields fire on the first tap); do
not wrap dialog content in `DismissKeyboard` for that. Android and web render dialog content inline into
the portal host.

Both dialogs animate in and out on iOS, Android and web: the backdrop fades and
the card scales from 0.96, entering over `durations.normal` with
`easings.enter` and leaving over `durations.fast` with `easings.exit`. Every
close animates, Android back and accessibility escape included. The dialog
stays mounted until the backdrop's own fade has ended (or 100 ms past the exit
duration when no end event arrives, as on Reanimated before 4.6), and a
backdrop tap while it closes cannot reopen it; on iOS the `Modal` stays
presented, and blocks touches to the screen, until then. Under reduce motion it
opens and closes at once.

---

<!-- Source: docs/components/DismissKeyboard.md -->

# DismissKeyboard

- Components: `DismissKeyboard`
- Use for: Tap-away keyboard dismissal
- Instead of: Screen-level keyboard handling

`DismissKeyboard` owns tap dismissal; its ScrollView uses
`keyboardShouldPersistTaps="always"` so RN cannot independently blur a hosted
field after a non-scrolling drag. Use `always` for your own scroll view inside
that boundary too. Dead-space taps dismiss on release; movement and multitouch
cancel. Actual scrolling retains platform-specific dismissal. Submit handlers
call `dismissKeyboard()` explicitly.

---

<!-- Source: docs/components/Drawer.md -->

# Drawer

- Components: `Drawer`, `DrawerTrigger`, `DrawerContent`, `DrawerHeader`, `DrawerBody`, `DrawerFooter`, `DrawerClose`, `DrawerToggleCollapse`
- Use for: Side panels and drawer navigation
- Instead of: Custom sliding panels

- `Drawer.Header` takes `icon`, `title`, and `action` slots for a compact app-brand row; put `Drawer.ToggleCollapse` in `action` for a trailing rail control. `Drawer.Content` owns safe-area top/bottom padding — do not duplicate it in children.

## Minimal Examples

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

---

<!-- Source: docs/components/DropdownMenu.md -->

# DropdownMenu

- Components: `DropdownMenu`, `DropdownMenuCheckboxItem`, `DropdownMenuContent`, `DropdownMenuGroup`, `DropdownMenuItem`, `DropdownMenuLabel`, `DropdownMenuPortal`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuSub`, `DropdownMenuSubContent`, `DropdownMenuSubTrigger`, `DropdownMenuTrigger`
- Use for: Menus and command lists
- Instead of: Homemade popover menus

Requires root `UIProvider` portal host.

`DropdownMenuContent` fades in and out and the card scales from 0.98: enter
over `durations.normal` with `easings.enter`, exit over `durations.fast` with
`easings.exit`, and at once under reduce motion. The menu stays mounted until
its fade has ended and takes no touches while it closes. On native the kit
closes item and overlay presses through `onOpenChange`, so the exit animates
(an item with `closeOnPress={false}` still keeps the menu open); Android back,
accessibility escape and a trigger ref's `close()` go through the primitive,
which clears the trigger position, and close at once. A caller's `asChild` on
`DropdownMenuContent` makes its own child the card, which then does not scale;
the fade still runs.

`DropdownMenuSubContent` renders inline on native and fades and scales the same
way. On web it renders through the primitive's own portal and appears and
leaves without a transition.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).

---

<!-- Source: docs/components/EmptyState.md -->

# EmptyState

- Components: `EmptyState`
- Use for: No-data or recoverable error regions
- Instead of: One-off empty placeholders

Props: `icon`, `iconSize`, `tile`, `title`, `description`, `actionLabel`, `onAction`, `actionPreset`, `bordered`.

- **The icon is a bare glyph.** Add one only when it adds information (a failed load reads differently from no results). `tile` puts it on the muted rounded square, for a state that needs a stronger focal point.
- **`bordered`** draws the dashed "empty slot" frame. Use it where the state is a page's content region, never inside a `Card` or `ItemGroup` (a box in a box).
- Copy: a sentence-case title with no period, and a description that says what happens next.

## Minimal Examples

```tsx
import { EmptyState, Progress, SkeletonCard } from "@mrmeg/expo-ui/components";

{isLoading ? <SkeletonCard /> : null}
<Progress value={65} variant="accent" />
<EmptyState icon="inbox" title="No messages" description="New messages will appear here." />
```

---

<!-- Source: docs/components/ErrorBoundary.md -->

# ErrorBoundary

- Components: `ErrorBoundary`
- Use for: React render error fallback
- Instead of: Unhandled screen crashes

Use for route or feature boundaries.

---

<!-- Source: docs/components/Glass.md -->

# Glass

- Components: `Glass`
- Use for: Chrome floating over content: back button, chip, buy bar
- Instead of: Panels around content

`Glass`, `GlassScene`, `GlassBackdrop` and `AmbientGlow` (`components/Glass`; blurs on native with
the optional peers `expo-blur` and `expo-glass-effect`): a translucent material for what floats over the page. Content stays
flat on the ground; only floating chrome is glass.

```tsx
import { Glass, GlassBackdrop, GlassScene } from "@mrmeg/expo-ui/components/Glass";

<GlassScene style={{ flex: 1 }}>
  <GlassBackdrop style={{ flex: 1 }}>
    <ScrollView>
      {/* photos, titles, rows */}
    </ScrollView>
  </GlassBackdrop>
  <Glass variant="control" style={{ position: "absolute", top, left: 16, width: 44, height: 44 }}>
    <Pressable accessibilityLabel="Back" onPress={back}>…</Pressable>
  </Glass>
  <Glass material="regular" style={buyBar}>…</Glass>
</GlassScene>
```

- **Every platform draws the same four layers**: a blur of what is behind, the
  theme's `background` as a tint, a 1px edge with a light along the top, and a
  soft shadow. The values are `glassMaterials` and `glassEdges` (constants).
- **`material`**: `thin` for chips over photos, `regular` (default) for bars and
  buttons, `thick` for panels over busy content. Each has a `fill` alpha (over
  a blur) and a higher `solid` alpha (no blur).
- **Blur, per platform.** Web: CSS `backdrop-filter` (blur plus saturate).
  iOS: `expo-blur` on the ultra-thin system material. Android 12+: `expo-blur`
  blurring the `GlassBackdrop` of the enclosing `GlassScene`, which is why the
  scene exists: Android can only blur a target view, and a `Glass` inside its
  own backdrop (a chip on a photo in the scroll) draws solid there.
- **No blur, still glass.** Android 11 and older, Reduce Transparency (iOS
  setting, web `prefers-reduced-transparency`) and `blur={false}` draw the tint
  at the `solid` alpha with the same edge and shadow, and so does an app
  without `expo-blur`: the peers load only when a `Glass` draws, so every
  import works without them. Design for this first: text on glass must read
  on the solid fill too.
- **`variant="control"`** is Liquid Glass on iOS 26 (`expo-glass-effect`,
  `interactive` reacts to touch), with the app's scheme passed in. Elsewhere it
  is the regular material.
- **`radius`** defaults to a pill. `tint` swaps the tint color (a sky, a brand).
  The rules are `resolveGlassRender`, a pure function.
- **`AmbientGlow`** paints up to three soft radial glows (`backgroundImage`,
  native since React Native 0.80 and CSS on web): the light floating glass picks
  color up from. Use it only behind real media or content (a cover photo, an
  artwork), positioned absolutely behind that block, with theme colors
  (`theme.colors.accent`) or colors sampled from the media. Never raw hex, and
  never a screen backdrop: with nothing behind it to color, it is decoration.

```tsx
import { AmbientGlow } from "@mrmeg/expo-ui/components/Glass";

<View>
  <AmbientGlow colors={[theme.colors.accent]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 320 }} />
  <Image source={cover} style={{ width: "100%", aspectRatio: 1 }} />
</View>
```

The Material Lab (`looks/material-lab`) shows it all on one screen.

---

<!-- Source: docs/components/Hydrated.md -->

# Hydrated

- Components: `Hydrated`
- Use for: Holding a Radix-backed subtree on a server-rendered web route until hydration, to avoid a `useId` mismatch
- Instead of: Branching on `typeof window`

A Radix-backed component (`Tabs`, `Accordion`, `Collapsible`, `Select`, `DropdownMenu`, `Popover`) on a server-rendered web route logs a `useId` hydration mismatch (Expo Router hydrates `#root`, the server rendered `+html.tsx`). Wrap that subtree — not the page — in `<Hydrated fallback={…}>` (`@mrmeg/expo-ui/components`) with a fallback that holds its height; never branch on `typeof window`. Content that must be in the server HTML stays outside the gate.

---

<!-- Source: docs/components/Icon.md -->

# Icon

- Components: `Icon`
- Use for: Registered Lucide glyphs or custom art with theme tokens
- Instead of: Raw vector icons with hardcoded colors

- `Icon` and `Button.Icon` take `name` (a kebab-case Lucide name typed `IconName`: the package builtins plus the names the app lists in `client/icons.json`, compiled with `bunx expo-ui-icons` and registered once with `registerIcons(appIcons)` at module scope in the root layout) or `component` (an `IconComponent` taking `size` and `color`, for art that is not a Lucide icon). Both are sized, colored with theme tokens, and hidden from assistive tech unless `accessibilityLabel` names a standalone icon (`decorative` only silences a labelled one); `Button.Icon` inherits the button's label color and is decorative by default. A missing name is a type error: run `bunx expo-ui-icons add <name>` (it maps an alias such as `home` to `house`) rather than importing an icon library. Check a name that arrives at runtime with `isIconName`.

Icons are SVG drawn from glyph data, so there is no icon font to load.

---

<!-- Source: docs/components/IconButton.md -->

# IconButton

- Components: `IconButton`
- Use for: Icon-only command; `accessibilityLabel` required; ≥44 pt hit area; adjacent `sm` IconButtons need a ≥16 pt gap (hit slop extends 8 pt)
- Instead of: `Button` with only an `Icon` child, or a raw `Pressable` + `Icon`

Use when: Icon-only commands (refresh, close, toolbar).

`accessibilityLabel` is required; `Button` presets, `square` or `circle`, 44 pt hit area everywhere. Adjacent `sm` IconButtons need a 16 pt gap (their hit slop reaches 8 pt out). Never a `Button` with only an `Icon` child.

---

<!-- Source: docs/components/Image.md -->

# Image

- Components: `Image`
- Use for: Any picture

`Image` (`components/Image`, needs `expo-image`): a picture that sizes itself
from an aspect ratio instead of fixed pixels. A muted frame shows while it
loads and when it fails (an `image-off` icon, or your `fallback`), then goes
transparent, so a transparent PNG, WebP, SVG or AVIF shows the surface behind
it in both themes.

```tsx
import { Image } from "@mrmeg/expo-ui/components/Image";

<Image source={photo.url} alt={photo.title} aspectRatio={{ width: photo.width, height: photo.height }} radius="md" />
<Image source={cover} alt="" aspectRatio="16:9" maxHeight={240} position="top" />
<Image source={{ uri, cacheKey: key }} alt="" style={{ width: 96, height: 96 }} recyclingKey={key} />
```

- Pick one sizing mode. `aspectRatio` (`16 / 9`, `"16:9"` or
  `{ width, height }`, for example from upload metadata) draws full width of
  the parent at that ratio, capped by `maxWidth` / `maxHeight` and centered;
  prefer it whenever the size is known, since the box is pure style and a
  server-rendered page already carries the final layout. `aspectRatio="auto"`
  starts at `fallbackAspectRatio` (default 1) and moves to the picture's own
  ratio once it loads: one layout shift, once per mount (change `key` to
  re-measure for a new picture). `fill` absolutely fills a positioned parent
  you size. With none of these, size the frame with `style` (width, height,
  flex), as with a raw `expo-image`. `maxHeight` is enforced through the
  width, so a tall picture in a wide column stays centered instead of
  letterboxed.
- `fit` is `cover` by default; `contain`, `fill`, `none` and `scale-down`
  follow CSS `object-fit`, and `position` (`"top"`, `{ top: "20%", left: 0 }`)
  is the focal point of a `cover` or `none` crop. Letterboxing is
  transparent. `radius` takes the `spacing.radius*` names and is applied to
  the frame and the image.
- `alt` is required. Describe the picture; pass `alt=""` for a decorative one
  (a thumbnail inside a pressable that is already named), which hides it from
  assistive tech. A JS caller that omits it gets a development warning and
  the image is treated as decorative.
- In a recycled list (FlashList, FlatList cells) set
  `recyclingKey={item.id}`, so a reused cell shows a blank frame instead of
  the previous picture. Pass `source={{ uri, cacheKey }}` when the URL changes
  but the picture does not (re-signed URLs), so the cache hits.
- `placeholder` takes a blurhash string (bare, or with `blurhash:/`), a
  thumbhash string with its `thumbhash:/` prefix (a bare string is read as a
  blurhash), or a low-resolution URL or `{ uri }`; there is no spinner. `transition` (ms, default 200) is forced to 0 under
  reduced motion. `onLoad({ width, height })` reports the natural size and
  `onError` the failure; a new `source` clears an error. A `null` source keeps
  the frame in its loading look and calls nothing.
- Formats are the platform decoder's. HEIC shows the error state in Chrome
  (it has no HEIC decoder) while iOS and WebKit decode it; convert HEIC to
  JPEG or WebP before serving it to the web (`@mrmeg/expo-media`'s processing
  does). The Media Lab lists what each surface did per format.
- Web: `expo-image` adds its `<img>` after mount, so the server HTML carries
  the sized, muted frame but not the `<img>` (a low-resolution `placeholder`
  URL is the exception). The `<img>` has `alt`, `loading="lazy"` and, from
  `priority`, `fetchpriority`.

---

<!-- Source: docs/components/InputOTP.md -->

# InputOTP

- Components: `InputOTP`
- Use for: Verification code entry
- Instead of: Several manually managed text inputs

Prefer over manually managed text input groups.

---

<!-- Source: docs/components/Item.md -->

# Item

- Components: `Item`, `ItemGroup`, `ItemMedia`, `ItemContent`, `ItemTitle`, `ItemDescription`, `ItemActions`
- Use for: List / settings rows with density tokens; a pressable row takes `accessibilityLabel` / `Hint` / `accessibilityActions`, `testID`, `ref`; `ItemGroup`: A titled group of full-width `Item` rows with inset hairlines and an optional footer
- Instead of: Hand-rolled row `View`s; `ItemGroup`: Bordered or shadowed boxes around rows, a `Card` per row, hand-drawn dividers

Applies the row density tokens and a 44px native hit area (40px on web). A pressable row (`onPress`) is one button and takes `accessibilityLabel`, `accessibilityHint`, `accessibilityActions`, `onAccessibilityAction`, `testID` and `ref`; hint and actions are native-only. A static row takes `testID` and `ref` and ignores the accessibility props.

`ItemMedia` is the fixed-size leading slot (`size`, default 40): a bare icon, or `children` (an avatar, a thumbnail). `tile` adds the muted rounded square behind it, for a thumbnail placeholder or a status ground. Give a row an icon only when it adds information (a file type, a status, a brand); rows that differ by their text need none, and an icon on every row is noise.

`ItemGroup` props: `title`, `description`, `footer`, `style`, `testID`. Draws inset hairlines between rows; no border, fill, or horizontal padding, so the parent must not pad either.

## Minimal Examples

A flat settings screen: groups of full-width rows, one 16 pt inset, a capped
column on wide screens, no boxes.

```tsx
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  Button,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Switch,
} from "@mrmeg/expo-ui/components";
import { spacing } from "@mrmeg/expo-ui/constants";

export function SettingsScreen({ onEditProfile, onSignOut }: { onEditProfile: () => void; onSignOut: () => void }) {
  const [push, setPush] = useState(true);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ItemGroup title="Account">
        <Item onPress={onEditProfile}>
          <ItemContent>
            <ItemTitle>Edit profile</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Icon name="chevron-right" size={18} color="mutedForeground" />
          </ItemActions>
        </Item>
        <Item>
          <ItemContent>
            <ItemTitle>Push notifications</ItemTitle>
            <ItemDescription>Replies and mentions</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Switch checked={push} onCheckedChange={setPush} />
          </ItemActions>
        </Item>
      </ItemGroup>

      <ItemGroup title="About" footer="Version 1.4.0">
        <Item>
          <ItemContent>
            <ItemTitle>Build</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ItemDescription>2026.09.25</ItemDescription>
          </ItemActions>
        </Item>
      </ItemGroup>

      {/* Not rows, so it pads its own wrapper to the same 16 pt gutter. */}
      <View style={styles.gutter}>
        <Button preset="destructive" fullWidth text="Sign out" onPress={onSignOut} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // No horizontal padding: the rows carry the screen's inset.
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingVertical: spacing.md,
    gap: spacing.sectionSpacing,
  },
  gutter: {
    paddingHorizontal: spacing.screenPadding,
  },
});
```

---

<!-- Source: docs/components/KeyboardAvoidingView.md -->

# KeyboardAvoidingView

- Components: `KeyboardAvoidingView`
- Use for: Native keyboard-aware layout root
- Instead of: Repeated app-local keyboard wrappers

Use when: Native keyboard-aware roots, composer footers, form-heavy subtrees.

`UIProvider` already mounts one root; use directly only for custom subtrees.

---

<!-- Source: docs/components/Label.md -->

# Label

- Components: `Label`
- Use for: Accessible form labels
- Instead of: Plain styled text labels

- Pair a standalone `Label` with its control using two DISTINCT ids: `nativeID` is the label's own id, `htmlFor` is the input's id (`<Label nativeID="email-label" htmlFor="email-input">` + `<TextInput nativeID="email-input" />`). One id on both renders duplicate ids on web and associates nothing. Prefer `TextInput`'s own `label` prop when no separate label element is needed.

---

<!-- Source: docs/components/MaxWidthContainer.md -->

# MaxWidthContainer

- Components: `MaxWidthContainer`
- Use for: Centered responsive width
- Instead of: Per-screen max-width wrappers

Use for web and tablet constrained layouts.

---

<!-- Source: docs/components/Media.md -->

# Media

- Components: `MediaControlButton`, `MediaScrubber`
- Use for: Icon control over video or images; seek bar

None knows about storage; `@mrmeg/expo-media` supplies the data.

Each media module is an optional peer; install only what you import, at the
version your Expo SDK recommends (`npx expo install <name>`):

- `expo-image` for `Image`.
- `expo-video` for `Video`.
- `expo-audio` for `AudioPlayer`, which draws its artwork with `Image`, so it
  needs `expo-image` as well. `expo-audio` adds native code, so a dev client
  built before you installed it needs a fresh build.
- `MediaViewer` needs the peers of the media it shows.

On iOS 26 the native stack backs out on a horizontal swipe anywhere on the
screen, and a JS gesture cannot stop it, so dragging the seek bar of a custom
`Video` or an `AudioPlayer` (or any `MediaScrubber`) pops the screen. Set
`fullScreenGestureEnabled: false` in the stack options of the screens that
show them; the edge swipe still goes back.

For custom media UI, build on the shared primitives, none of which import a
media module:

- `MediaControlButton` from `components/MediaControlButton`: an icon-only
  control for chrome drawn over video or images (white glyph on a translucent
  black circle that reads over any frame, at least 44 pt to hit). On a themed
  surface use `IconButton` (`preset="ghost"`, `shape="circle"`) instead.
  `accessibilityLabel` is required; `selected` sets the toggle state for mute.
- `MediaScrubber` from `components/MediaScrubber`: a seek bar with
  `onScrubStart`, `onScrubChange(seconds)` and `onScrubEnd(seconds)`,
  `tone="overlay"` over video or `"default"` on a themed surface, a buffered
  fill, screen-reader increment and decrement by `step`, and ←/→/Home/End on
  web. It is not `Slider`, which has no sliding start or end events.
- `useMediaKeyboard` from `hooks`: spread its result on a focusable container
  for Space/`k`, arrows, `m`, `f`, Esc and zoom keys on web. It acts only on
  keys you pass a handler for, and only inside that container.
- `formatMediaTime`, `mediaTimeA11y`, `mediaFrameStyle`, `parseAspectRatio` and
  `useMediaAspectRatio` from `lib`: `m:ss` or `h:mm:ss` readouts and their
  spoken form, a full-width ratio frame capped by `maxHeight`, and the ratio an
  `aspectRatio="auto"` prop resolves.

Built-in icons for media controls: `play`, `pause`, `volume-2`, `volume-x`,
`maximize`, `minimize`, `rotate-ccw`, `chevron-left`, `chevron-right`, `x`,
`image-off`, `captions`.

---

<!-- Source: docs/components/MediaLibrary.md -->

# MediaLibrary

- Components: `MediaTile`, `MediaGrid`, `MediaSelectionBar`, `UploadQueue`
- Use for: One square tile of a media library; a grid of square tiles; select-all, count, Clear, Delete (N) over a grid; uploads in progress

### Media management components

Presentational pieces for a media library screen: a grid of tiles, a selection
toolbar, and an upload queue. They are subpath-only like the rest of Media
(`MediaTile` and `UploadQueue` draw with `Image`, so they need `expo-image`;
`MediaGrid` and `MediaSelectionBar` need no media peer) and know nothing about
storage keys, signed URLs, queries or `@mrmeg/expo-media`: you pass
primitives in and get the tile `id` back in every callback. Compose them as
`MediaSelectionBar` over a `MediaGrid` of `MediaTile`s, with `useKeySelection`
holding the selection and `UploadQueue` above or beside it.

- `MediaTile` (`components/MediaTile`): one square tile. Props are primitives
  and the component is memoized, so pass callbacks that keep their identity.
  `id`, `kind` (`"image" | "video" | "file"`), `source` (`{ uri, cacheKey? }`
  or a `require()`d asset: an image, or a video's poster), `size` (edge in points), `title` and
  `subtitle` (one line each, under the tile), `selected`, `disabled`. An image
  or file tile is pressable (`onPress(id)`); a video shows a centered play
  button that calls `onPress(id)`. The checkbox chip (top left) and the delete
  chip (top right) render only when `onToggleSelect(id)` / `onDelete(id)` are
  given. The selection ring is drawn over the picture and does not resize it.
  Without a `source` it draws an icon (`play` for video, `image-off` otherwise;
  override with `fallbackIcon`), and the delete chip's glyph is `deleteIcon`
  (default the built-in `trash`). Screen-reader labels come from
  `accessibilityLabel ?? title ?? kind` through `openLabel`, `playLabel`,
  `selectLabel` and `deleteLabel`, each a `(name) => string` with an English
  default that goes through `translateText` (`media.tile.open`, `.play`,
  `.select`, `.delete`, each with `{ name }`). `source` is compared by `uri` and
  `cacheKey`, so an inline `{ uri, cacheKey }` does not defeat the memo.

  ```tsx
  <MediaTile
    id={file.key}
    kind="image"
    source={{ uri: file.url, cacheKey: file.key }}
    size={tileSize}
    title={file.name}
    subtitle="1.2 MB"
    selected={selection.isSelected(file.key)}
    onPress={openViewer}
    onToggleSelect={selection.toggle}
    onDelete={confirmDelete}
  />
  ```

- `MediaGrid` (`components/MediaGrid`): a `FlatList` of square tiles.
  `data`, `keyExtractor` and `renderTile({ item, index, size })` (hand `size`
  to `MediaTile`), plus `minTileWidth` (160), `gap` (`spacing.sm`), `rowGap`
  (`spacing.md`), `minColumns` (2) and `maxWidth` (960; the column is centered
  and padded by `spacing.screenPadding`). It measures itself with `onLayout`,
  seeds from the window width, and remounts when the column count changes
  (`numColumns` cannot change on a mounted list). Every other `FlatList` prop
  passes through: `refreshControl`, `ListHeaderComponent`,
  `ListEmptyComponent`, `testID`; `contentContainerStyle` is merged and your
  `onLayout` runs after the grid's. Pass `extraData={selection.selected}` so
  tiles redraw when the selection changes. `mediaGridLayout(width, options)`
  (pure, `{ columns, tileSize }`) and `useMediaGridLayout(options)` are
  exported for a screen that sizes things itself.

  ```tsx
  <MediaGrid
    data={files}
    keyExtractor={(file) => file.key}
    extraData={selection.selected}
    renderTile={({ item, size }) => <MediaTile id={item.key} kind="image" source={{ uri: item.url }} size={size} />}
  />
  ```

- `MediaSelectionBar` (`components/MediaSelectionBar`): the flat toolbar row
  (hairline under it, not a panel) above the grid, in the same capped column.
  `selectedCount`, `totalCount`, `onToggleAll`, `onClear`, `onDelete`, `busy`
  (disables everything) and `deleting` (spinner on Delete). It shows the
  select-all checkbox (indeterminate for a partial selection), "N selected" or
  "N items", Clear once anything is selected, and a destructive "Delete (N)"
  that is disabled at zero. Confirm the delete in your own dialog from
  `onDelete`. Labels (`selectAllLabel`, `deselectAllLabel`, `clearLabel`,
  `selectedSummary(count)`, `totalSummary(count)`, `deleteLabel(count)`) have
  English defaults through `translateText`; `deleteIcon` defaults to `trash`.
- `UploadQueue` (`components/UploadQueue`): uploads in progress as `ItemGroup`
  rows. `entries` are `UploadQueueEntry` (`id`, `fileName`, `kind`, `status`:
  `"queued" | "processing" | "uploading" | "done" | "failed"`, `previewUri?`,
  `progress?` 0 to 1, `phase?`, `errorMessage?`); the media package's queue
  items satisfy it as they are. Each row shows a preview (or a kind icon), the
  file name, status text, and a `Progress` bar while processing or uploading
  (determinate when `progress` is a number, else indeterminate). `onRetry(id)`
  adds a retry button to failed rows, `onRemove(id)` a remove button to queued,
  failed and done rows, and `onClearFinished` a header action once anything is
  done or failed; each exists only when its handler does. `title` is the
  section header. `maxVisible` caps the rows drawn and counts the rest in a
  footer (`moreLabel(count)`, default "N more"), so a large pick cannot push a
  grid below it off screen. `statusLabel(entry)` replaces the status text (default
  `uploadQueueStatusLabel`: "Waiting", "Optimizing…", "Converting 42%",
  "Uploading…", "Uploaded", the `errorMessage` or "Failed"); `retryLabel`,
  `removeLabel`, `clearFinishedLabel` and `kindIcons` localize the rest. Each
  row is one screen-reader element reading "file name, status", and a row that
  moves to done or failed is announced once.

  ```tsx
  <UploadQueue title="Uploading" entries={queue.items} onRetry={queue.retry} onRemove={queue.remove} onClearFinished={queue.clearFinished} />
  ```

- `useKeySelection(visibleKeys)` from `hooks`: selection state over string
  keys for the grid above, returning `{ selected, count, isSelected, toggle,
  toggleAll, clear, remove, allSelected, someSelected }`. Selected keys that
  leave `visibleKeys` (an item deleted, a filter changed) are pruned, and
  `toggle`, `toggleAll`, `clear` and `remove` keep their identity. Call
  `remove(keys)` once a delete succeeds.

Built-in glyphs only: the package draws `play`, `image-off`, `trash`, `x`,
`rotate-ccw`, `check` and `minus` in these components. Your app's registered
`video`, `file` and `image` give a closer look through `fallbackIcon` and
`kindIcons`; an app that registers its own `trash` draws that one.

---

<!-- Source: docs/components/MediaViewer.md -->

# MediaViewer

- Components: `MediaViewer`
- Use for: Full-screen lightbox over images and videos

`MediaViewer` (`components/MediaViewer`, needs `expo-image` and `expo-video`):
a full-screen lightbox for a list of images and videos, on iOS, Android and
web. Build `items` from your whole list so swiping spans the library, and open
it at the one that was tapped.

```tsx
import { MediaViewer, type MediaViewerItem } from "@mrmeg/expo-ui/components/MediaViewer";

const items: MediaViewerItem[] = media.map((m) =>
  m.kind === "video"
    ? { type: "video", key: m.id, source: m.url, poster: m.thumbnail, title: m.name }
    : { type: "image", key: m.id, source: { uri: m.url, cacheKey: m.id }, alt: m.description, title: m.name },
);
const [open, setOpen] = useState<number | null>(null);

<MediaViewer items={items} visible={open !== null} initialIndex={open ?? 0} onClose={() => setOpen(null)} />
<MediaViewer items={items} visible index={index} onIndexChange={setIndex} onClose={close} videoControls="native" maxZoom={6} />
```

- Items. `type: "image"` takes `source` (a URL, a `require()`d asset or an
  `expo-image` source with `cacheKey`), a required `alt` (`""` for a
  decorative picture), an optional `title` and a `placeholder` (blurhash,
  thumbhash or low-resolution URL). `type: "video"` takes `source` (an
  `expo-video` source), an optional `title` and a `poster`. `key` must be
  unique and stable (an object key or id): it is how the viewer follows an
  item. An empty list renders nothing.
- Position. Uncontrolled by default: `initialIndex` is read once per open
  (the viewer remounts each time `visible` turns true). Pass `index` and
  `onIndexChange` to control it. An index past the list is clamped, and
  `onIndexChange` reports the clamp. If `items` changes while the viewer is
  open (an item deleted elsewhere), it stays on the same `key` if it is still
  there, otherwise it clamps, and `onIndexChange` reports the move. A video
  whose `source` changes restarts (`Video` replaces a source in place), so
  with signed URLs that a refetch re-signs, snapshot `items` when you open the
  viewer and pass the snapshot while it is open, as the template's media tab
  does.
- Paging is a horizontal swipe, the arrow keys, or the edge buttons. The
  buttons show on web always (hidden on the first and last item) and on native
  only while a screen reader is on, since swipe is the touch affordance. The
  counter ("3 of 5", `media.counter`) is hidden for a single item. Only the
  shown page and its two neighbors are mounted, so a list of hundreds stays
  light. Only the shown page mounts a `Video`; the other video pages show their
  `poster` (or black) and a play glyph, so paging away stops playback and a
  long list never holds many decoders.
- Zoom is for images (`zoom={false}` turns it off): pinch, double-tap
  (`doubleTapZoom`, default 2.5) or double-click, `Ctrl`/`Cmd` + wheel around
  the cursor (a trackpad pinch on Chrome, Edge and Firefox arrives that way;
  Safari's own pinch event is not handled), and `+` `-` `0`, up to `maxZoom`
  (default 4). One finger or the mouse pans a zoomed image, never past its
  edge. Paging is off while zoomed, and a page change resets zoom. A tap on an
  image toggles the chrome. On a video page the top bar follows the video's own
  controls (`videoControls`: `"custom"` by default): both fade 3 s into
  playback, a tap hides or shows both, and a pause or the end brings them
  back. With the platform's controls (`"native"`) the top bar stays.
  `autoPlay` starts each video page as it is shown (the one opened on and each
  one paged to), as a photo library does; it is off by default. Set it when
  the user opens the viewer by tapping a video. A browser that blocks unmuted
  autoplay leaves the page paused with its play button showing.
- Closing: the close button, Esc, Android back, and on a touch screen a swipe
  down (or up) past 120 pt or faster than 1 pt/ms, which fades the backdrop
  with the drag (`swipeToDismiss={false}` turns it off). Esc leaves zoom first
  and closes on the second press. There is no swipe-to-dismiss with a mouse.
- Web keys, on the viewer's root: ←/→ page, `+` `=` `-` `0` zoom, `F` toggles
  browser fullscreen of the viewer. A custom video that has focus keeps its own
  ←/→ for seeking. `Video` is told `allowsFullscreen={false}` inside the
  viewer, since the viewer is already full-window.
- Accessibility: focus lands on the close button when it opens, each page
  change is announced ("Title, 2 of 5"), the root is a modal view, and an image
  page is one element named by its `alt`. On native an image page offers
  `increment` and `decrement` (next and previous) and `escape` (close, iOS
  two-finger Z); a video page leaves increment and decrement to the video's
  own controls, so a screen reader pages with the edge buttons there. Copy goes
  through `translateText`: `media.close`, `media.counter` (with `n` and
  `total`), `media.previous`, `media.next` and `media.imageError`.
- It is a transparent `Modal` that fades (no animation under reduced motion),
  black in both themes, with a light status bar, and it supports every
  orientation. It reads the safe area with the `initialWindowMetrics` fallback
  a `Modal` outside `SafeAreaProvider` needs. Gestures are RN `PanResponder`
  plus `Animated`; the kit does not use reanimated or gesture-handler.
- In an app, keep it out of the first download. `MediaViewer` imports `Video`
  and `Image`, so a static import from two lazy chunks hoists `expo-video`
  into the shared bundle. The template loads it through
  `client/components/LazyMediaViewer.tsx` (one `import()` of
  `client/components/mediaChunk.ts`, shared with `LazyVideo`), and a test
  fails on any other import. The Media Lab's Viewer section (`/media-lab`) opens
  the viewer on a mixed set (extreme aspects, a 48 MP picture, EXIF
  orientation, alpha PNG, animated GIF, a rotation-flagged video, HLS with
  captions, broken files), the 60-thumbnail scale set, and one item; check it,
  not memory, on each surface.

---

<!-- Source: docs/components/Notification.md -->

# Notification

- Components: `Notification`
- Use for: Global toast surface
- Instead of: Screen-local toast state

Trigger through `notify` (or `globalUIStore` for subscriptions/tests) with root `UIProvider`; actions dismiss after press.

- Bottom toasts must clear the tab bar: the layout that owns a bar calls `useNotificationOffset({ bottom })` (`@mrmeg/expo-ui/hooks`) with the bar's distance from the window edge, inset included — `useBottomTabBarHeight()` for a JS `<Tabs>` layout, platform bar height + `useWindowInsets().bottom` for `NativeTabs` — and `null` while the bar is hidden. Never position a toast yourself.
- Use `notify` plus a root `UIProvider` for transient global feedback. (`globalUIStore` stays available for reactive subscriptions and tests. In a component, read it with zustand's `useStore(globalUIStore, selector)`, never `globalUIStore()`: the React Compiler only treats `use*` calls as hooks, caches the bare call, and the next render crashes with React error #311.)

## Notifications

`notify` (from `@mrmeg/expo-ui/state`, also on the root barrel) is the imperative
API for the `Notification` component.

Notifications auto-dismiss after 4s (`DEFAULT_NOTIFICATION_DURATION`) unless a
`duration` is passed; `duration: 0` keeps one up until dismissed. `position` is
`"top"` (default) or `"bottom"`.
`notify.loading` never auto-dismisses.

`globalUIStore` (the underlying zustand store) stays available for reactive
selectors and tests. Use `notify` for imperative triggers in app code.

## Anatomy

One compact row on the overlay surface (`popover` on a `border` hairline, the
app's card radius, `shadow-elevated`): a status icon, the title (`label`), an
optional message under it (`caption`, muted), an optional action (a `secondary`
`sm` Button).

- Write the title as the whole message: "Profile updated", not "Success". A
  notification with only `messages` shows the first one as its title; the
  generic "Success" / "Error" title appears only when there is neither.
- Status colors mark `error`, `success` and `warning` only; `info` and loading
  stay neutral.
- A notification that dismisses itself has no close button on iOS and Android:
  swipe it toward its edge (up for `top`, down for `bottom`). A persistent one
  (`duration: 0`, `notify.loading`) and every notification on web has one.
- An `error` is announced at once (`role="alert"`); the rest wait their turn
  (`role="status"`). VoiceOver reads each one as it appears.

## Minimal Examples

```tsx
import { notify } from "@mrmeg/expo-ui/state";

notify.success("Saved", { messages: ["Your changes were saved."] });
notify.error("Upload failed");
notify.warning("Connection slow");
notify.info("Copied to clipboard");

// Loading spinner: no auto-dismiss; stays until replaced or hidden
notify.loading("Uploading…");
notify.hide();

// Full control (same payload as globalUIStore show())
notify({ type: "success", title: "Saved", action: { label: "View", onPress: openSavedItem } });
notify({ type: "success", title: "Saved", duration: 3000, position: "bottom" });

// Loading → success/error around a promise
// (rethrows on rejection)
await notify.promise(saveProfile(), {
  loading: "Saving…",
  success: "Profile saved",          // or (value) => `Saved ${value.name}`
  error: "Could not save profile",   // or (err) => err.message
});
```

---

<!-- Source: docs/components/Popover.md -->

# Popover

- Components: `Popover`, `PopoverTrigger`, `PopoverContent`, `PopoverHeader`, `PopoverBody`, `PopoverFooter`
- Use for: Anchored contextual content
- Instead of: Custom anchored views

Requires root `UIProvider` portal host.

`PopoverContent` treats `side` as a preference: on iOS and Android it opens on
the other side when the content does not fit and there is more room there,
caps its height to the room and scrolls the children (pass `scrollable={false}`
for content with its own `FlatList`; it then stays on `side`). `insets` default
to the safe area, and a `style` merges over the themed surface rather than
replacing it. A `PopoverTrigger` ref (`PopoverTriggerRef`) has `open()` / `close()`.

It fades in and out and the card scales from 0.98, on iOS, Android and web:
enter over `durations.normal` with `easings.enter`, exit over `durations.fast`
with `easings.exit`, and at once under reduce motion. The content stays mounted
until its fade has ended and takes no touches while it closes, so the screen
underneath does. On native the kit closes a tap away through `onOpenChange`, so
that close and a trigger press animate; Android back, accessibility escape and
the trigger ref's `close()` go through the primitive, which clears the trigger
position, and close at once. A caller's `asChild` on `PopoverContent` makes its
own child the card, which then does not scale; the fade still runs.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).

---

<!-- Source: docs/components/Progress.md -->

# Progress

- Components: `Progress`
- Use for: Determinate or indeterminate progress
- Instead of: Layout-shifting spinners

Omit `value` for indeterminate. Prefer over layout-shifting spinners.

---

<!-- Source: docs/components/RadioGroup.md -->

# RadioGroup

- Components: `RadioGroup`, `RadioGroupItem`
- Use for: Mutually exclusive choices
- Instead of: Custom radio rows

Use `Select` for longer option sets.

---

<!-- Source: docs/components/Screen.md -->

# Screen

- Components: `Screen`
- Use for: Page container with required safe-area `edges`, one horizontal inset, optional scroll
- Instead of: Hand-rolled `useSafeAreaInsets` padding, `SafeAreaView` per screen

The `Screen` rules (explicit `edges`, `scroll`, `padded`, the one 16 pt horizontal inset) are in [`LLM_USAGE.md`](../../LLM_USAGE.md#screen-layout), Screen Layout. A complete screen is the Minimal Example in [`Item.md`](Item.md#minimal-examples).

`scrollComponent` swaps the `ScrollView` for another scroller with the same props (`KeyboardAwareScrollView`, `Animated.ScrollView`). Under `<UIProvider webDocumentScroll>`, `scroll` on web renders a page the browser scrolls instead of a scroll view, so mobile toolbars collapse; `scrollProps` and `scrollComponent` then apply on native only. Inside `WebDocumentScrollOff` (every kit overlay's content) it stays a `ScrollView` ([README](../../README.md#web-document-scrolling)).

`backdrop` renders an optional full-bleed layer behind the screen's content (inheriting `<UIProvider screenBackdrop={...}>` when omitted; pass `backdrop={null}` to opt out). Under web document scrolling, the backdrop sits in the outer frame so `maxWidth` content columns never clip it.

`ScreenChromeContext` (`useScreenChrome`, `useScreenScrollHandler` in `@mrmeg/expo-ui/state`) lets a navigator with an overlaying transparent/auto-hiding header supply `headerInset` and an `onScroll` listener. `Screen` adds `headerInset` to top padding automatically when `"top"` is not in `edges` (pass `headerInset="none"` when an inner `FlatList` pads itself instead) and forwards vertical scroll metrics from `Screen scroll`.

---

<!-- Source: docs/components/SectionHeader.md -->

# SectionHeader

- Components: `SectionHeader`
- Use for: Title and description that introduce a section
- Instead of: Stacked ad hoc heading text

Introduces a section of an app screen: `title` is required, `description` is optional. It is leading-aligned by default; `align="center"` is for a single-message screen, not for every section.

There is no label slot above the title. A small label above a heading (a kicker) repeats or decorates the title, and it is the first thing that makes a screen read as generated. Put a small label on the data it names instead: `StatCard`'s `label`, `ItemGroup`'s `title`, or a form `Label`.

## Minimal Examples

```tsx
import { SectionHeader } from "@mrmeg/expo-ui/components";

<SectionHeader title="Recent orders" description="Orders from the last 30 days." />
```

---

<!-- Source: docs/components/SegmentedControl.md -->

# SegmentedControl

- Components: `SegmentedControl`
- Use for: Native segmented picker (`@expo/ui`); `size="lg"` = 44 pt drawn control; a value not in `values` selects none
- Instead of: Custom segmented views

`md` (default) is the native `@expo/ui` control on iOS/Android (about 32 pt on iOS, the 40 dp Material 3 segmented button on Android). iOS leaves the native control untinted so UIKit pairs its own pill and label colors cleanly in light and dark (`appearance` forces light/dark); Android pairs `tintColor` (`activeContainerColor`) with a contrasting `activeContentColor`. Web, and `size="lg"` on every platform, draw the kit control from theme tokens (`lg` is 44 pt; `appearance` is ignored). A `value` (or `defaultValue`) not in `values` selects no segment. The drawn control marks the selection with a raised surface segment (`background` in light, `borderStrong` in dark) on the `muted` track; the `segmentedSelection: "accent"` treatment (`useThemeStore.getState().setTreatments`) restores the accent fill with a contrasting label.

---

<!-- Source: docs/components/Select.md -->

# Select

- Components: `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`, `SelectGroup`, `SelectLabel`, `SelectSeparator`
- Use for: Option menus
- Instead of: Custom dropdowns

`SelectContent` requires root `UIProvider` portal host; `label` drives default item text.

`SelectContent` fades in and the card scales from 0.98 (`durations.normal`,
`easings.enter`). On native it also fades out (`durations.fast`,
`easings.exit`), staying mounted until the fade has ended and taking no touches
while it closes; on web it closes at once, because Radix Select cannot keep
closed content mounted. Under reduce motion both are immediate. On native the
kit closes item and overlay presses through `onOpenChange`, so the exit
animates; Android back, accessibility escape and a trigger ref's `close()` go
through the primitive, which clears the trigger position, and close at once. A
caller's `asChild` on `SelectContent` makes its own child the card, which then
does not scale.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).

---

<!-- Source: docs/components/Separator.md -->

# Separator

- Components: `Separator`
- Use for: Horizontal or vertical dividers
- Instead of: Border-only spacer views

Prefer over border-only spacer views.

---

<!-- Source: docs/components/Skeleton.md -->

# Skeleton

- Components: `Skeleton`, `SkeletonText`, `SkeletonAvatar`, `SkeletonCard`
- Use for: Loading placeholders
- Instead of: Blank space or generic spinners

Use stable dimensions to avoid layout shift.

---

<!-- Source: docs/components/Slider.md -->

# Slider

- Components: `Slider`
- Use for: Numeric value selection (`@expo/ui`)
- Instead of: Custom pan gesture track

Backed by `@expo/ui`; prefer over custom pan gesture tracks.

---

<!-- Source: docs/components/StatCard.md -->

# StatCard

- Components: `StatCard`
- Use for: Metric tile in a collection (a scrolling KPI rail) or one tappable metric
- Instead of: Hand-rolled dashboard tiles

Props: `label`, `value`, `unit`, `change` (`{ value, direction }`), `icon`, `onPress`. A Card, so the same rule applies.

- `change` only for a real, measured comparison; never invent a delta to fill the tile. Without one, a tile is just a label and a value.
- `icon` only when it encodes a category (a currency, a channel). Not decoration on every tile.
- The label follows the `eyebrow` treatment: sentence case by default, uppercase under `eyebrow: "uppercase"`.
- When `unit` is set, it sits on the value's baseline with a word space (`spacing.sm`) and wraps cleanly below the value on narrow cards.

## Minimal Examples

```tsx
import { StatCard } from "@mrmeg/expo-ui/components";

<StatCard label="Open orders" value="14" unit="to ship" onPress={openOrders} />
```

---

<!-- Source: docs/components/StatusBar.md -->

# StatusBar

- Components: `StatusBar`
- Use for: Theme-aware native status bar
- Instead of: Per-screen status-bar duplication

Usually mounted through `UIProvider`.

A screen whose top sits on a fixed color (a photo, a brand block) passes
`barStyle` and mounts it only while that surface is under the status bar:

```tsx
{!pastHero && <StatusBar barStyle="light-content" />}
```

The theme's ink returns when it unmounts.

---

<!-- Source: docs/components/StyledText.md -->

# StyledText

- Components: `StyledText`, `SerifText`, `SansSerifText`, `MonoText`, `SerifBoldText`, `SansSerifBoldText`, `DisplayText`, `TitleText`, `HeadingText`, `SubheadingText`, `BodyText`, `CaptionText`, `LabelText`, `EyebrowText`
- Use for: Theme-aware typography
- Instead of: Raw `Text` with hardcoded styles

`StyledText` props: `semantic` (`title`, `heading`, `subheading`, `body`,
`caption`, `label`, `eyebrow`), `size` (`xs`, `sm`, `base`, `body`, `lg`, `xl`,
`xxl`, `display`), `fontWeight` (`light`–`bold`), `variant` (`sansSerif`,
`serif`, `mono`), `align`, `text`, `tx`, `txOptions`, `selectable` (default
`true` on iOS and web, `false` on Android since 0.27.0). Aliases: `DisplayText`, `TitleText`, `HeadingText`, `SubheadingText`,
`BodyText`, `CaptionText`, `LabelText`, `EyebrowText`, `MonoText`, `SerifText`,
`SansSerifText`, `SerifBoldText`, `SansSerifBoldText`.

Set `selectable={false}` on text labels inside app-owned `Pressable`s on every
platform (control chrome shows no selection cursor). On Android `StyledText` is
non-selectable by default because a selectable `Text` takes input focus and hides
the keyboard; pass `selectable` to opt copyable content in. Package controls
already scope label selectability; ordinary iOS/web text stays selectable.

Prefer semantic aliases over raw `Text`.

The sans face is Allo Sharp. Roundness is a preset: `useResources({ sans:
"allo-round", sansFonts: alloRoundFonts })` with `alloRoundFonts` from
`@mrmeg/expo-ui/fonts/allo-round` (or `allo-friendly` / `alloFriendlyFonts`),
or `sans` on a `Look`. Inter and Geist are opt-in presets too. `eyebrow`
is 13 medium, sentence case, untracked; the `eyebrow` treatment
(`useThemeStore.getState().setTreatments({ eyebrow: "uppercase" })`) switches it to 12 semibold uppercase.
The Allo cuts have no italic, so `italic` on the default sans is synthesized.
Allo's contextual alternates turn a typed `->` into an arrow, and text widths
differ slightly from Geist's, so re-check tight single-line layouts.

---

<!-- Source: docs/components/Switch.md -->

# Switch

- Components: `Switch`
- Use for: Binary settings
- Instead of: Custom toggle switches

Prefer over custom toggles for on/off state. The on-track is `primary` on every platform, iOS included; the `switchTrack: "accent"` treatment (`useThemeStore.getState().setTreatments`) makes it `accent` (iOS keeps the system green).

---

<!-- Source: docs/components/Tabs.md -->

# Tabs

- Components: `Tabs`, `TabsList`, `TabsTrigger`, `TabsTriggerText`, `TabsContent`
- Use for: In-page tabbed views
- Instead of: Custom segmented/tab controls

Sizes are `sm`/`md` only.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).

---

<!-- Source: docs/components/TextInput.md -->

# TextInput

- Components: `TextInput`
- Use for: Text entry with label, helper/error text, clear, password reveal
- Instead of: Raw `TextInput` plus repeated label/error code

Owns label, helper/error text, clear button, password reveal, numeric filtering, left/right elements.

- `TextInput` renders `leftElement`, `rightElement`, `clearable`, and `showSecureEntryToggle` inside the field's surface as siblings of the native host on iOS and Android, as well as on web; only the automatic error icon remains web-only.
- Native `TextInput` honours the mappable subset of `style` and `focusedStyle`: typography (`color`, `fontSize`, `fontFamily`, `fontWeight`, `lineHeight`, `letterSpacing`, `textAlign`), sizing/layout (`minHeight`, `height`, `maxHeight`, `width`, `minWidth`, `maxWidth`, `margin*`, `alignSelf`, `flex*`), numeric padding (`padding*`), and surface properties (`backgroundColor`, `border*`, `opacity`, with error `borderColor` and disabled `opacity` still winning). Positive `rows` / `numberOfLines` win over `style.minHeight` and `style.height` on multiline fields, and the `textAlign` prop wins over `style.textAlign`. Unsupported keys (`fontStyle`, `textTransform`, `textDecoration*`, `fontVariant`, `textShadow*`, `textAlignVertical`, `writingDirection`, `includeFontPadding`, `transform`, shadows, non-numeric padding, and `textAlign: "justify"` on iOS) are ignored on native.
- On iOS, SwiftUI's `Font.custom` resolves `fontFamily` by OpenType PostScript name (nameID 6, such as `"AlloSharp-Regular"` or `"RunsaSans-Regular"`), not an `expo-font` alias. The bundled Allo presets supply their PostScript names automatically; custom-font apps supply them once in `setFonts`, e.g. `setFonts({ families: { sansSerif: { regular: "RunsaSans_400Regular", postScript: { regular: "RunsaSans-Regular" } } } })` (Android, web, and `StyledText` ignore `postScript`, and an explicit `style={{ fontFamily }}` on a field is used as given). Find a font's PostScript name in macOS Font Book (`⌘I` → PostScript name) or with `fc-scan --format '%{postscriptname}\n' path/to/font.ttf`. On Android, both typed text and the placeholder inherit `textStyle` typography while keeping `placeholderTextColor`.
- `TextInput` on iOS/Android hides its visible label and `helperText` from assistive tech (the native field's name and hint carry them), keeps `errorText` as its own element and announces it when it appears or changes, and speaks `required` as `requiredHint` in the hint: pass a translated `requiredHint` (default `"required"`) on required fields. Native tests that `getByText` a hidden `helperText` or label need `{ includeHiddenElements: true }`; `errorText` queries are unchanged. Web uses `aria-label`, `aria-describedby` and `aria-required`.
- `TextInput` `onBlur` fires only after a real focus on Android (the native field's first-composition blur is dropped in the package); validate on blur directly and do not add a touched-fields guard in app code.

## Minimal Examples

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

<Button preset="default" size="lg" fullWidth loading={isSubmitting}>
  Continue
</Button>
```

---

<!-- Source: docs/components/ThemeSelector.md -->

# ThemeSelector

- Components: `ThemeSelector`
- Use for: System / Light / Dark switch wired to the theme store; icon-only fits an `ItemActions` slot, `showLabels` stretches
- Instead of: Three radio rows or a hand-rolled theme picker

A settings screen picks the theme with one row: `ThemeSelector` in the row's
`ItemActions`, with translated `labels`. It reads and writes `useThemeStore`, so
it needs no state of its own. Describe the resolved scheme under the title only
while the preference is `system`.

Contrast is a second level (`standard` / `more`) beside it: `useTheme()` returns
`contrast` (resolved), `currentContrast` and `setContrast`; the preference is
`system` (follows the OS) unless set. Show it as a `Switch` in its own row
reading `contrast === "more"`, and on toggle call
`setContrast(desired === systemContrast ? "system" : desired)`. Tokens the app
overrides keep the app's value.

---

<!-- Source: docs/components/Toggle.md -->

# Toggle

- Components: `Toggle`, `ToggleIcon`
- Use for: Pressed/unpressed control; an `iconOnly` toggle needs `accessibilityLabel` (dev warns once)
- Instead of: Button with local selected styling

Sizes are `sm`/`default`/`lg`. Use `Button` for commands, `Switch` for settings.

---

<!-- Source: docs/components/ToggleGroup.md -->

# ToggleGroup

- Components: `ToggleGroup`, `ToggleGroupIcon`, `ToggleGroupItem`
- Use for: Single or multi toggle groups
- Instead of: Custom segmented controls

Use for segmented controls, formatting, and filter chips.

- `variant="chip"` is a row of separate chips that wraps onto more lines, `spacing.sm` apart, each with the look's control radius (the `button` shape slot, so a pill under `setShape({ button: { borderRadius: 9999 } })`). Selected chips fill with `primary`.
- `type="single"` gives radio semantics (`radiogroup` / `radio`); `type="multiple"` gives toggles (checkboxes on native). Pass `value` / `onValueChange` as for any group.
- `ToggleGroupItem` takes `count`, a number drawn after the label in tabular figures and in the label's color. Give the label as `StyledText` (an item cannot take a bare string), so it takes the selected ink too.

```tsx
<ToggleGroup type="multiple" variant="chip" value={filters} onValueChange={setFilters}>
  <ToggleGroupItem value="ready" count={3}><StyledText>Ready</StyledText></ToggleGroupItem>
  <ToggleGroupItem value="waiting" count={12}><StyledText>Waiting</StyledText></ToggleGroupItem>
</ToggleGroup>
```

---

<!-- Source: docs/components/Tooltip.md -->

# Tooltip

- Components: `Tooltip`, `TooltipTrigger`, `TooltipContent`, `TooltipBody`
- Use for: Short hover/focus help
- Instead of: Persistent helper text or custom hover cards

Requires root `UIProvider` portal host.

`TooltipContent` fades only: in over `durations.fast` with `easings.enter`, out
over `durations.instant` with `easings.exit`, and at once under reduce motion.
It stays mounted until the fade has ended and takes no touches while it closes.
On native a trigger press closes it with the fade; a tap away, Android back,
accessibility escape and a trigger ref's `close()` close it at once, because
the primitive clears the trigger position its native portal needs.

---

<!-- Source: docs/components/Video.md -->

# Video

- Components: `Video`
- Use for: Inline video

`Video` (`components/Video`, needs `expo-video`): a video that sizes itself
from its own aspect ratio, with the platform's controls, themed controls that
look the same everywhere, or none. The frame is black and sized like `Image`.

```tsx
import { Video } from "@mrmeg/expo-ui/components/Video";

<Video source={clip.url} controls="custom" aspectRatio={{ width: clip.width, height: clip.height }} poster={clip.poster} />
<Video source={{ uri }} aspectRatio="9:16" maxHeight={480} />
<Video source={clip.url} controls="none" aspectRatio="16:9" autoPlay muted loop />
<Video player={player} controls="custom" aspectRatio="16:9" />
```

- Choose `controls`. `"native"` (the default) is the platform's own (AVKit,
  the Media3 player UI, the browser's): the one mode that lets people pick
  among several subtitle tracks or audio tracks, and the one with Picture in
  Picture buttons. `"custom"` draws a center play button and a bottom bar
  (play, scrubber with buffered fill, time, mute, captions, fullscreen) that
  fades 3 s after the last interaction while playing. A tap on the video hides
  or shows it; hover, focus, a pause and the end bring it back
  (`onControlsVisibilityChange` reports each change). On web it answers Space/K (play), ←/→ (±5 s), ↑/↓ (volume),
  M, F and Esc while the frame is focused, and only then. `"none"` is bare
  playback: no chrome and no tap handling, for a muted loop or controls of
  your own (pass a `player`).
- Sizing is `Image`'s: `aspectRatio` (`16 / 9`, `"16:9"`, `{ width, height }`)
  fills the parent's width at that ratio, capped by `maxWidth` / `maxHeight`
  and centered; `fill` fills a positioned parent. `"auto"` (the default) draws
  at 16:9 until the video reports its size, then moves once. Prefer an
  explicit `aspectRatio` whenever you know it (upload metadata): the box is
  pure style, so a server-rendered page carries the final layout and nothing
  shifts. On native `"auto"` uses the size expo-video reports for the video
  track, which is the coded size: AVFoundation's `naturalSize` and Media3's
  `Format` both ignore a display-rotation flag, so a file that is landscape
  with a "rotate 90" flag (how some phones record portrait) can draw a
  landscape frame with the picture letterboxed inside it. On web it uses the
  `<video>`'s own `videoWidth` and `videoHeight`, which the browser reports
  after rotation. An explicit ratio avoids the question.
- `fit` is `contain` by default; `cover` and `fill` follow CSS `object-fit`
  (expo-video has no `none` or `scale-down`, so `VideoFit` is narrower than
  `ImageFit`). `radius` takes the `spacing.radius*` names.
- Fullscreen, per mode. `"native"`: the platform's control, which always shows
  the platform's controls, as expo-video does in fullscreen. `"custom"`: on web
  the frame itself goes fullscreen (the Fullscreen API), so the custom chrome
  stays and Esc leaves; iPhone Safari cannot fullscreen an element, so there
  the `<video>` goes fullscreen with the browser's controls. On iOS and Android
  a full-screen `Modal` takes the same player with the same chrome, and the
  inline view is unmounted while it is open so the player is attached to one
  view at a time; close it with the minimize button or Android back.
  `"none"`: none. `allowsFullscreen={false}` removes the control in every mode.
- Picture in Picture follows `allowsPictureInPicture` (default `true`) and
  shows in the platform's controls. It needs the expo-video config plugin in
  the app's config, `["expo-video", { supportsPictureInPicture: true }]`, then a
  new native build; without it the prop does nothing. Firefox has no web PiP.
- `autoPlay` asks for playback on mount. Browsers only allow it when the video
  is `muted`, so pass both for an inline loop. `loop` and `muted` are initial
  values read when `Video` creates its player; with your own `player`, set
  them on it. Changing `source` replaces it in place; on web a reload, Retry
  included, starts playing.
- HLS: expo-video on web puts the URL in `<video src>` and ships no hls.js, so
  an `.m3u8` plays natively in Safari only, though iOS and Android play HLS
  natively. `Video` does not add a loader; serve an MP4 or WebM for the other
  browsers.
- Captions: `"custom"` shows a captions button only when the player reports
  subtitle tracks, and it toggles one track (the device's language, else the
  first). To choose among tracks, or to choose an audio track, use `"native"`.
  expo-video's web player reports no subtitle tracks, so the button never
  appears in a browser: use `"native"` there. An audio-only file keeps the fallback ratio
  and its poster (or black) and the controls keep working.
- A live stream (`isLive`, or an infinite duration) reads "Live" and the
  scrubber is disabled; the readout of a long clip is `h:mm:ss` for both
  numbers.
- States are part of the frame: a white spinner over the poster or black while
  loading, and on failure a muted message with a retry button (`rotate-ccw`)
  that reloads `source`, plus `onError(message)`. Retry needs `source`: give it
  alongside your own `player` to get one. `poster` shows until playback first
  starts (under `"native"` it carries a play glyph, since a poster would hide
  the platform's own button), and is dropped if it fails to load.
- Lifecycle: it pauses on unmount, and releases the player it created; a
  `player` you pass is only paused. Pausing when the screen loses focus is the
  app's job, because the kit has no router: pause your own player from
  expo-router's `useIsFocused()`.
- Accessibility under `"custom"` on iOS and Android: the frame is one element
  named by `title`, else `accessibilityLabel`, else "Video", whose value is
  the position in words. Play or pause is the double tap (VoiceOver's
  `onAccessibilityTap`, TalkBack's `activate` action) and, on iOS, the
  two-finger magic tap (`onMagicTap`). The labeled actions are increment and
  decrement (seek 10 s) and custom ones for mute, captions and fullscreen,
  because the children of an accessible element are not separate stops on iOS. The chrome never
  auto-hides while a screen reader is on. On web the frame is a focusable
  group and its buttons are ordinary tab stops; focusing one brings the chrome
  back. react-native-web cannot detect a screen reader, so web relies on focus
  and hover instead.
- It server-renders: the first HTML carries the black sized frame, the
  `<video>` and the controls, and every timer starts after mount. Many players
  on one screen are heavy (one decoder each): mount a `Video` when the user taps
  a thumbnail, as the Media Lab does.
- Codec, container and stream support is the platform decoder's, not the
  component's. The Media Lab's Video section (`/media-lab`) runs every
  fixture (H.264, HEVC and 10-bit HEVC, VP9, AV1, `.mov`, 60 fps, 4K,
  non-faststart and fragmented MP4, audio-only, a 1 h 05 m clip, rotation
  flags, HLS, DASH, live streams, broken files) through `Video` under each
  controls mode and lists, per fixture, what each surface did; check it, not
  memory, before promising a format. Observed on 2026-10-23 (Chrome 156,
  Playwright WebKit 26.6, iOS 27 simulator):

  | Case | Chrome | WebKit | iOS |
  |---|---|---|---|
  | H.264, HEVC (+10-bit), `.mov`, 60 fps, 4K, fragmented, moov-at-end | plays | plays | plays |
  | VP9 / AV1 in WebM | plays | VP9 plays; AV1 hangs, no error | "Cannot Open" |
  | AV1 in MP4 | plays | error | plays |
  | HLS VOD | some streams | plays | plays |
  | DASH | error | error | error |
  | Rotation flag, `aspectRatio="auto"` | portrait frame | portrait frame | landscape frame (pre-rotation size) |
  | Captions toggle (`"custom"`) | never shown | never shown | not checked |

  For rotated phone video, pass an explicit `aspectRatio`. For captions on
  web, use `controls="native"`.
