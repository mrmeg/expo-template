# @mrmeg/expo-ui LLM Usage Guide

The rules that cross components: app setup, theme, screen layout, and the
component index. Each family's own gotchas are in
`docs/components/<Family>.md`; open only the ones you use.

## Make The Decisions

The neutral Refined defaults are a placeholder. An app that ships them
untouched, with title-case labels, hype words and rows that fade in one by one,
reads as generated, and no lint rule catches any of that. Each app decides:

- Color: a brand `accent` and `primary` through `setColors`, on the neutral ground.
- Shape: a radius per slot through `setShape`. One radius on everything is the untouched look.
- One distinctive move (a typeface, an accent surface, an illustration), spent once.
- Copy: sentence case for every button, title and row; no em dashes in UI strings; no hype words (seamless, powerful, unlock).
- Motion: static by default, at most one reveal per screen. Staggered rows and sections are the most recognizable generated tell.
- Icons: on a row or an empty state only when they add information. `ItemMedia` and `EmptyState` draw a bare glyph unless given `tile`.

## Required App Setup

Call `useResources()` once near the root; it resolves `{ loaded, error }` and
loads the Allo weights. Mount `UIProvider` once near the root, inside
react-native-keyboard-controller's `KeyboardProvider`, because UIProvider's
native keyboard avoidance runs on that library. UIProvider also owns the toast
surface, the status bar, and the portal host that every overlay renders into,
so Dialog, AlertDialog, BottomSheet, Drawer, DropdownMenu, Popover,
SelectContent, Tooltip and `notify` do not work without it.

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
  const theme = colors[scheme ?? "light"];

  return (
    <ThemeProvider value={{ dark: theme.dark, colors: theme.navigation, fonts: theme.fonts }}>
      <KeyboardProvider>
        <UIProvider>{/* App navigation goes here. */}</UIProvider>
      </KeyboardProvider>
    </ThemeProvider>
  );
}
```

Menus, popovers, selects, tooltips and dialogs are drawn above the whole app, so
close them when the screen changes: in a component of its own in the root layout,
before the navigator, `useEffect(() => closeFloatingOverlays({ dialogs: true }), [pathname])`
(`lib/floatingOverlays`, with `usePathname()` from the router). Without `dialogs`,
dialogs stay open.

UIProvider already mounts a `KeyboardAvoidingView` at the root; use one directly
only for a subtree that needs different behavior. Haptics are one app setting,
`<UIProvider haptics>`, so the user's choice reaches every control; calling
`expo-haptics` per control bypasses it.

On web every theme color is a CSS variable (`var(--c-*)`), and the theme store
boots at `"system"`/light so the first client render matches the server HTML.
Two pieces follow, and both are needed:

- `app/+html.tsx` puts `getThemeCssVariables()` (`constants`, with the same
  overrides passed to `setColors`) in the global `<style>`. Without it every
  color is unset. A blocking inline script that sets
  `documentElement.dataset.theme` and `.contrast` from
  `localStorage[THEME_STORAGE_KEY]` / `[CONTRAST_STORAGE_KEY]` (`state`) or the
  OS media queries makes the first frame paint right.
- The root layout runs `useEffect(() => syncThemeFromEnvironment(), [])`
  (`state`). It reads the saved preference, subscribes to the OS scheme, and
  returns the cleanup, so it belongs in an effect: the server has no window.
  UIProvider does not call it, and without it a web app stays on the boot
  default until the user picks a theme. Calling it more than once is safe.
  Native loads the preference at startup and does not need it.

A server-rendered web route paints the visitor's scheme when the root is wrapped
in `<InitialSchemeProvider scheme>` (`state`), with `"light"`/`"dark"` read from
a cookie on both server and client; `useTheme()` uses it until the store has
loaded. `<UIProvider initialScheme>` sets it for the tree below, and without the
prop keeps the scheme of the provider around it. `localStorage` is not available to the server, so a first render that
reads it fails hydration.

On web, animate with `useNativeDriver: shouldUseNativeDriver` (`lib`) and put
`pointerEvents` in `style`, not in a prop. react-native-web warns on both, and
its lazily loaded warning module has overflowed the first server render of deep
routes.

Import `react-native-reanimated` only in `.native` files: the kit's web motion
is plain CSS and the web bundle carries no animation library. Jest needs
`setupFiles: ["@mrmeg/expo-ui/jest-setup"]`.

## Theme

- Hex-suffix alpha (`theme.colors.x + "15"`) is an invalid color on web, where
  the value is a `var()`; use `withAlpha(color, alpha)` (`hooks`, or from
  `useTheme()`). A sink that cannot take `var()`, such as
  `<meta name="theme-color">`, takes `rawThemeColors.light/.dark` or
  `resolveRawColor(color, scheme)` (`constants`).
- Both web schemes share one object (`colors.light.colors ===
  colors.dark.colors`), so mutating it changes both. Re-brand with `setColors`.
- Colors resolve in three layers, last wins: package defaults, the global brand
  (`useThemeStore.getState().setColors({ light?, dark? })`), and
  `<ThemeColorScope colors>` for a subtree whose colors must not leak (previews,
  embeds). Only the keys passed are replaced, and nested scopes merge with the
  inner one winning. `<LookScope look>` renders a subtree in one look whatever
  the app applied.
- The theme store owns the OS color-scheme and contrast subscription, web
  included. An app-level `Appearance` or `matchMedia` listener races it.
- Two tokens whose names undersell them: `borderStrong` is the hairline for an
  element on a filled surface, where `border` disappears; `surfaceSunken` is
  app chrome one tier below `background`. Elevation is that ladder
  (`surfaceSunken` < `background` < `card`/`popover` < `muted`) plus a hairline.
  A floating surface draws one edge, a shadow in light and the hairline in
  dark: `useOverlayEdge()` returns it for a custom overlay.
- `getShadowStyle(type)` returns a cross-platform `boxShadow`, since React
  Native deprecates the `shadow*` props. `glow` is not for CTAs or primary
  buttons.
- `spacing.cardPadding` is a tile's inner padding, not a layout inset.
- Button and field heights differ at the same size name: Button `md` is 32,
  TextInput and Select `md` is 36. Match a row by height (Button `lg` and field
  `lg` are both 40). Tabs triggers are 32/36 on web and `spacing.touchTarget`
  (44; 48 on Android) on native.
- Text follows Dynamic Type and the Android font scale, and kit controls grow
  with it. Size your own rows and controls with `minHeight`, not `height`, let
  titles wrap, and look at the largest text size before calling a screen done.
  `maxFontSizeMultiplier` is for a layout that cannot grow (a tab bar label, a
  value inside a fixed track).
- Call `setFonts` before mount: an overridden `sansSerif` is what tells
  `useResources` to skip the Allo download. `setShape` slots reach several
  components: `button` is Button and a chip ToggleGroup; `input` is TextInput,
  Select and InputOTP; `card` is Card, StatCard, a bordered EmptyState,
  SkeletonCard and the toasts; `sheet` is the BottomSheet's top corners; `dialog` is Dialog and AlertDialog. Per-instance props and
  `style` still win.
- An extra color token is declared by augmenting `ThemeColorExtensions`, with
  every key in both schemes ([README](README.md#extending-the-palette)).
- The defaults are the Refined look; `applyLook(classicLook)` restores the older one.

## Screen Layout

Build screens flat. On a 390 pt phone every nested inset comes out of the
content: a settings group boxed inside a padded screen puts its rows 33 pt from
each edge (16 screen + 1 border + 16 row) and leaves 324 pt for them; the same
rows in an `ItemGroup` sit 16 pt in and get 358 pt.

- The screen root is `Screen` with explicit `edges`, because the right edges
  depend on the navigator: `["bottom"]` under a Stack header, `["top"]` above a
  tab bar, `["top", "bottom"]` for a headerless screen or a modal, `[]` when the
  navigator insets both. Padding `insets.top` under a header or `insets.bottom`
  above a tab bar doubles the inset; a headerless screen without `"top"` puts
  content under the Dynamic Island. `scroll` puts the insets on the content
  container, and `contentContainerStyle` padding adds to them. Read insets with
  `useWindowInsets()`: inside an iOS `Modal` or a native sheet
  `useSafeAreaInsets()` reads zeros.
- The bottom inset belongs to whatever scrolls. When the screen has its own
  scroller (a `FlatList`, or a scroll view inside a keyboard-avoiding view),
  leave `"bottom"` off the frame and add `insets.bottom` to the scroller's
  content padding, so rows pass under the home indicator. `DismissKeyboard`
  takes that padding as `contentContainerStyle`. `"bottom"` on a
  non-scrolling `Screen`, or a `SafeAreaView` around the scroller, cuts the page
  off 34 pt above the screen edge. A footer pinned to the bottom (a composer,
  Back and Next) is the exception: it sits above the inset.
- One horizontal inset per screen, `spacing.screenPadding` (16), on the
  container or on its children. `Item` rows and `ItemGroup` titles and footers
  carry the 16 themselves, so a screen of `ItemGroup`s sets `padded={false}`,
  and text, forms and buttons between the groups pad their own wrapper.
- Separate sections with a plain title (an `ItemGroup` title, `SectionHeader`)
  and `spacing.sectionSpacing`, not a bordered, shadowed or tinted panel or a
  `Card`. A line belongs only between the rows of one list. No gray sentence
  under a title unless it says something the title and the content do not. A box around a section costs the inset above and
  adds a second edge to every row in it. A small label belongs on the data it
  names (`StatCard`'s `label`, `ItemGroup`'s `title`, a form `Label`), not
  above a section title: a label stacked over a heading repeats it, and it is
  one of the first things that makes a screen read as generated.
- Lists and settings are `ItemGroup` + `Item`: full-width rows and touch
  targets, inset hairlines, no card per row, no border around the group. Pass
  rows as direct children (a mapped array works; a Fragment counts as one row)
  and leave `separator` off, since the group already draws a line under every
  row but the last. A `Switch`, `Checkbox` or `Toggle` in `ItemActions` takes
  the row's `ItemTitle` as its accessible name; pass `accessibilityLabel` only
  when the title is the wrong name.
- Forms: fields span the column, grouped under section headers.
- `TextInput dictation` is for fields where people write sentences (a note, a
  message, a task), not names, codes, emails or search. It needs the optional
  peer `expo-speech-recognition` on native, and may send a voice to a service
  after asking: read [where a voice goes](docs/components/TextInput.md#where-a-voice-goes)
  before you turn it on, and never skip or reword away the question.
- Primary content (photos, QR codes, maps, media, charts) sizes to the column
  (`width: "100%"` with `aspectRatio`, or a size computed from the column)
  rather than floating at a fixed size in whitespace. A photo library is a grid
  of width-sized tiles.
- On wide screens, cap and center the column instead of boxing it:
  `width: "100%", maxWidth: 640, alignSelf: "center"` on the
  `contentContainerStyle` (960 for dense grids and dashboards).
- `Card` is right for one item in a collection (a feed entry, a grid tile, a
  carousel slide) or a single tappable object, padded by `spacing.cardPadding`.
  A Card inside a Card or a padded panel stacks the insets again. `StatCard`
  follows the same rule; a summary of numbers is flat text on the gutter.
- Where a list would be, an empty state starts from the left:
  `<EmptyState align="leading" … />`, in the app's words, with an icon only if
  it tells two states apart. Centered is for a screen with nothing else on it.
- Dialog, sheet and popover chrome keep their own surfaces; these rules are for
  screen content.

```tsx
<Screen edges={["bottom"]} scroll padded={false} contentContainerStyle={styles.column}>
  <ItemGroup title="Notifications">
    <Item>
      <ItemContent>
        <ItemTitle>Push notifications</ItemTitle>
      </ItemContent>
      <ItemActions>
        <Switch checked={push} onCheckedChange={setPush} />
      </ItemActions>
    </Item>
  </ItemGroup>
  <View style={styles.gutter}>
    <Button preset="destructive" fullWidth text="Sign out" onPress={onSignOut} />
  </View>
</Screen>

// styles: column = { width: "100%", maxWidth: 640, alignSelf: "center", gap: spacing.sectionSpacing },
//         gutter = { paddingHorizontal: spacing.screenPadding }
```

## Tabs And The First Screen

- Two to four tabs, each a noun for what the app holds (Tools, Loans, Members),
  not a part any app has (Home, Dashboard, Activity, More). Try a label in
  another app: if it fits there just as well, find the real word.
- No house icon. The first tab shows something real (the date, a count, the
  shop's logo) or only a word. A word alone is a complete tab. An icon has to be
  the thing itself, and if only some tabs have one that fits, use none.
- Settings and the account are rarely a tab: link them from a screen.
- The first screen opens on the app's content, not a greeting, a row of numbers
  or shortcuts to the other tabs.
- A first run and a sign-in screen show one real piece of the product (today's
  list, a photo of the place) or nothing. No icon over a heading and a gray
  sentence, and no page that has nothing to show.

## Before You Call A Screen Done

Put a picture of it next to the same screen in two other apps, one of them
built with this kit. Cover the names. If you cannot tell which app is which, or
cannot name one thing on the screen that could only be in this app, put in
something the app really has before changing any styling.

## Component Use-Case Index

Check this before writing an app-local primitive. Everything comes from
`@mrmeg/expo-ui/components` or `@mrmeg/expo-ui/components/<Name>`, except
`Glass` and the media components below (subpath-only).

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
| [Hydrated](docs/components/Hydrated.md) | Holding a Radix-backed overlay (Select, DropdownMenu, Popover) until hydration on a server-rendered web route |
| [Icon](docs/components/Icon.md) | Registered Lucide glyphs or custom art with theme tokens |
| [IconButton](docs/components/IconButton.md) | Icon-only command |
| [Image](docs/components/Image.md) | Any picture |
| [InputOTP](docs/components/InputOTP.md) | Verification code entry |
| [Item](docs/components/Item.md), `ItemGroup` | List and settings rows; `ItemGroup` groups them under a title |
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
| [SectionHeader](docs/components/SectionHeader.md) | The title of a section |
| [SegmentedControl](docs/components/SegmentedControl.md) | Native segmented picker (`@expo/ui`) |
| [Select](docs/components/Select.md) | Option menus |
| [Separator](docs/components/Separator.md) | Horizontal or vertical dividers |
| [Skeleton](docs/components/Skeleton.md), `SkeletonText`, `SkeletonAvatar`, `SkeletonCard` | Loading placeholders |
| [Slider](docs/components/Slider.md) | Numeric value selection (`@expo/ui`) |
| [StatCard](docs/components/StatCard.md) | Metric tile in a collection (a scrolling KPI rail) or one tappable metric |
| [StatusBar](docs/components/StatusBar.md) | Theme-aware native status bar |
| [StyledText](docs/components/StyledText.md) | Theme-aware typography |
| [Switch](docs/components/Switch.md) | Binary settings |
| [Tabs](docs/components/Tabs.md) | In-page tabbed views |
| [TextInput](docs/components/TextInput.md) | Text entry with label, helper/error text, clear, password reveal, dictation |
| [ThemeSelector](docs/components/ThemeSelector.md) | System, light or dark switch wired to the theme store |
| [Toggle](docs/components/Toggle.md), `ToggleIcon` | Pressed/unpressed control |
| [ToggleGroup](docs/components/ToggleGroup.md) | Single or multi toggle groups |
| [Tooltip](docs/components/Tooltip.md) | Short hover/focus help |
| [Video](docs/components/Video.md) | Inline video |
<!-- component-index:end -->

## Across Components

- On Android, a plain `View` whose `opacity` or `pointerEvents` follows state
  needs `collapsable={false}`: Fabric re-parents its children on the flip, and
  a flip that races a navigation pop crashes (`addViewAt: … View already has a parent`). Spread `stateSurfaceProps()`
  (`lib`) on app-owned surfaces; the kit's own surfaces and `Pressable` are
  already pinned.
- `Glass` and the media components (`Image`, `Video`, `AudioPlayer`,
  `MediaViewer`, `MediaTile`, `MediaGrid`, `MediaSelectionBar`, `UploadQueue`,
  `MediaControlButton`, `MediaScrubber`) import only from their own subpaths
  (`@mrmeg/expo-ui/components/Image` and so on). The barrel leaves them out so
  an app that never renders one installs none of their optional peers. Peers
  and the iOS 26 swipe-back trap: [`docs/components/Media.md`](docs/components/Media.md).
