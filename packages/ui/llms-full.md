<!-- GENERATED FILE - do not edit. Rebuild with `bun run docs:ui`. -->

<!-- Sources: LLM_USAGE.md, then docs/components/*.md (frontmatter restated as three lines under each heading) -->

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

---

<!-- Source: docs/components/Accordion.md -->

# Accordion

- Components: `Accordion`, `AccordionContent`, `AccordionItem`, `AccordionTrigger`
- Use for: Multi-section disclosure
- Instead of: Custom FAQ/settings expanders

- On native the content is measured out of flow and adds nothing to the accordion's width, so give `Accordion` its width from the parent (stretch); left to shrink-wrap, it collapses to its triggers.
- Closed content unmounts once the close has run, which drops its state. Pass `forceMount` to keep it mounted, clipped and hidden from assistive tech.
- On web each trigger and its panel carry one pair of ids in server-rendered HTML, after hydration and when another item opens: an `id` on each, and `aria-labelledby` on the panel naming its trigger. The trigger's `aria-controls` is written once its panel is in the document, so server-rendered HTML has none and it never names an element that is not there. An `id`, `aria-controls` or `aria-labelledby` you pass to `AccordionTrigger` or `AccordionContent` wins, and the other half's link names the id you gave. It can be server-rendered as it is. React still logs a `useId` attribute mismatch in development for the hidden button the web primitive renders beside each trigger; wrap the accordion in [`Hydrated`](Hydrated.md) to silence it where the content need not be in the server HTML.

---

<!-- Source: docs/components/Alert.md -->

# Alert

- Components: `Alert`
- Use for: Cross-platform imperative alerts
- Instead of: `window.alert` or duplicated RN/web branching

On web `Alert.show` falls back to the browser's `confirm` or `alert`: your button labels are not shown, and only one confirm and one cancel button act. Use `AlertDialog` when the labels matter or there are more than two choices.

Without `buttons` the native alert has one button, "OK", which goes through `configureExpoUiI18n` (`alert.ok`).

---

<!-- Source: docs/components/AnimatedView.md -->

# AnimatedView

- Components: `AnimatedView`
- Use for: Entrance and visibility animation
- Instead of: Hand-rolled one-off Animated wrappers

A screen is static by default. Use `AnimatedView` for the one moment per screen that earns an entrance, such as a result arriving or a first-run reveal. Motion on every row or section, or a staggered list, delays content and reads as decoration. `delay` orders the pieces of that one reveal.

A view that was server-rendered or present during hydration starts at its final state, so server markup never ships hidden. Views that mount later, and every native view, animate in; nothing animates under reduce motion.

---

<!-- Source: docs/components/AudioPlayer.md -->

# AudioPlayer

- Components: `AudioPlayer`
- Use for: Audio with themed controls

`@mrmeg/expo-ui/components/AudioPlayer`, needs `expo-audio` and `expo-image`. It draws no container: put it in an `Item` row, or a `Card` when it is one item in a collection. `variant="compact"` (default) is one row for voice notes and attachments; `variant="full"` adds artwork, title, subtitle and a speed button, for episodes and tracks.

```tsx
import { AudioPlayer } from "@mrmeg/expo-ui/components/AudioPlayer";

<AudioPlayer source={note.url} title="Voice note" />
```

- Server rendering: `expo-audio`'s web player builds an `HTMLAudioElement`, which a server does not have. `AudioPlayer` renders a disabled shell on the server and creates its player once hydrated. If you create your own player with `useAudioPlayer` (to pass as `player`), do not call it during a server render.
- The audio session is the app's. `AudioPlayer` never calls `setAudioModeAsync`, which is process-wide, so set it once at app start:
  - iOS plays nothing with the silent switch on unless `playsInSilentMode: true`.
  - Background playback needs the `expo-audio` config plugin's `enableBackgroundPlayback` and `shouldPlayInBackground: true`; on Android, sustained background playback also needs `lockScreen`.
  - `lockScreen` (title, subtitle as artist, artwork on the lock screen) requires `interruptionMode: "doNotMix"`.
- Web, remote files: an `<audio>` element plays a file from another origin without CORS. The server must send `Access-Control-Allow-Origin` only when you pass `headers` in the source or create the player with `downloadFirst` or `crossOrigin`.
- `expo-audio`'s web player never reports buffering, so the loading spinner never shows on web.
- Embedded ID3 cover art is not read; `artwork` is the only picture.

---

<!-- Source: docs/components/Avatar.md -->

# Avatar

- Components: `Avatar`, `AvatarGroup`
- Use for: Profile images with initials/icon fallback
- Instead of: Circles with a nested `Image` plus initials `Text`

Pass both `source` and `name` when you have both: `name` gives the initials shown while the image loads or after it fails, and the default accessibility label. `SkeletonAvatar` is the loading placeholder. In an `AvatarGroup`, set `size` and `shape` on the group; members inherit them. The group announces its count as a hidden summary (`avatar.groupSummary`) and each member stays its own screen-reader stop, so the group needs no `accessible` wrapper.

---

<!-- Source: docs/components/Badge.md -->

# Badge

- Components: `Badge`
- Use for: Short status labels
- Instead of: Custom pill `View` + `Text`

Use `variant="tinted"` with a `tone` (`success`, `warning`, `info`, `destructive`, `neutral`) for status that sits in content, such as an order's state in a row. It is a soft fill with text darkened or lightened to 4.5:1 on that fill in every look, scheme and contrast level, brand colors from `setColors` included when they are hex or `rgb()`. Keep the solid variants for the loud cases.

```tsx
<Badge variant="tinted" tone="success">Paid</Badge>
<Badge variant="tinted" tone="warning">Due soon</Badge>
```

- A badge is as wide as its content and follows its parent's `alignItems`: under `center` or `flex-end` it is centered or end-aligned, and in a default (stretch) column or row it sits at the start rather than stretching. Pass `style={{ alignSelf }}` to place it whatever the parent says. When `style` is measured against the parent (`flex`, `flexGrow`, `flexShrink`, `flexBasis`, `aspectRatio`, a percentage width, height or margin, or `position: "absolute"`), the badge is laid out as a direct child of the parent and sits at the start unless you also pass `alignSelf`.

---

<!-- Source: docs/components/BottomSheet.md -->

# BottomSheet

- Components: `BottomSheet`, `BottomSheetTrigger`, `BottomSheetContent`, `BottomSheetHandle`, `BottomSheetHeader`, `BottomSheetBody`, `BottomSheetFooter`, `BottomSheetClose`
- Use for: Mobile-first modal sheets
- Instead of: Custom absolute-position sheets

The platform's own sheet through `@expo/ui` (SwiftUI `.sheet()` on iOS, Material 3 `ModalBottomSheet` on Android, HTML `<dialog>` on web). The platform owns gestures and keyboard avoidance, so `swipeEnabled`, `avoidKeyboard` and `dismissKeyboardOnDrag` are accepted and ignored.

- Keyboard: the sheet lifts or shrinks its content so `Footer` ends at the keyboard. Do not nest a `KeyboardAvoidingView` inside. On Android this needs the app built against `expo-modules-core` 57.0.4 or later (expo/expo#47778); below that `Footer` sits under the keyboard and the sheet warns once in dev. The fix is `npx expo install --fix` and a rebuild, not padding in app code, which would be wrong once the app is rebuilt.
- Taps: `BottomSheet.Content` owns tap-away dismissal and `Body` sets `keyboardShouldPersistTaps="always"` for it, so do not pass `"never"`. Sheet content stays in the screen's React tree although it draws in another window, so a `ScrollView` around the `BottomSheet` with the default `"never"` takes the first tap on any sheet control while a sheet field is focused and blurs the field. With `"handled"` the control fires, but the first tap on the screen is lost after a Back swipe hid the keyboard and the sheet closed. Give such scroll views `"always"`, or use `Screen scroll` or `DismissKeyboard`. On Android the sheet warns once in dev when it sees such a swallowed tap.
- Opening the next modal: do it from `onDismissed`, which fires once the sheet is fully gone on every platform. On iOS the sheet is still dismissing when `onOpenChange(false)` fires, and a `Modal` presented then is rejected; a timer only guesses.
- Custom chrome: `BottomSheet.Content`'s `backgroundStyle` merges over the card-colored native surface (the web panel, Android `containerColor`, iOS `presentationBackground`). That surface is the sheet's only fill, since the content column paints none, so `backgroundStyle={{ backgroundColor: "transparent" }}` alone lets a glass backdrop or other chrome show through.
- Snap points: Android has two states (partial, expanded) and maps extra snap points to the nearest. Material ignores percentage snap points, so the Android body fills the sheet's height instead of a percentage cap.
- Close & Handle: `BottomSheet.Close` gives its default `Pressable` `accessibilityRole="button"` and a translated `"Close"` label (`sheet.close`), so an icon-only close is announced by screen readers without extra props; pass `accessibilityLabel` to name it yourself. With `asChild`, the child keeps any role or label it sets itself (and a `Button` keeps its visible `text`/`tx` label) and gets the button role and label only when it has none. `BottomSheet.Handle` uses `sheet.changeHeight` and `sheet.changeHeightHint` and accepts `accessibilityLabel` / `accessibilityHint` overrides. The X the sheet adds itself (when the body scrolls or `closeOnBackdropPress` is `false`) is named by `sheet.close` too; pass `closeLabel` to `BottomSheet` to name it yourself.
- Stacked sheets on web: with a sheet open over another sheet, `@expo/ui` before 58.0.30 closes both on one Escape or one drag down; 58.0.30 and later close only the top one. The fix is `npx expo install --fix`.

---

<!-- Source: docs/components/Button.md -->

# Button

- Components: `Button`, `ButtonText`, `ButtonIcon`, `ButtonRow`
- Use for: Commands and CTAs
- Instead of: Pressable plus custom text styling

- Emphasis is `preset`, not `variant`: `default` is the neutral primary action, `secondary` a neutral secondary surface, `outline` lower emphasis, `ghost` compact toolbars, `link` text-like commands, `destructive` dangerous actions. Nested `StyledText` inherits the button's `size`, so use `size="sm"` for popover, tooltip and toolbar triggers.
- `disabled` removes the press entirely, including from the web tab order. When a press should still explain why it cannot proceed, use `aria-disabled` (or `accessibilityState={{ disabled: true }}`): the button is announced and dimmed as disabled but stays focusable and pressable. An opacity style of your own announces nothing.
- A loading button is disabled and keeps its resting width, and its spinner is drawn in the label's color. Give a `disabledStyle` fill its ink with `disabledTextStyle={{ color }}` and both follow it, a composed (`Button.Text`) button's spinner included.
- Short buttons reach 44 pt (48 dp on Android) through vertical-only `hitSlop` on native, so neighbors in a row never overlap sideways, and through a transparent hit extender inside the drawn box on web; a `hitSlop` you pass replaces both. Under the New Architecture (Fabric), touches outside a parent's bounds never reach its children, so in a row shorter than 44 pt the slop is clipped and the button is hard to hit. Either pass `minTouchTarget`, which reserves a real 44 pt box with the drawn button centered in it and turns off the default slop and extender so they do not stack (`asChild` popovers and menus then anchor to that box), or give the row `minHeight: spacing.touchTarget`, which keeps the slop inside the row and anchors to the drawn edge.
- A button is as wide as its content and follows its parent's `alignItems`: under `center` or `flex-end` it is centered or end-aligned, and in a default (stretch) column or row it sits at the start rather than stretching. Pass `fullWidth` to stretch it, or `style={{ alignSelf }}` to place it whatever the parent says.
- A button whose `style` is measured against its parent (`flex`, `flexGrow`, `flexShrink`, `flexBasis`, `aspectRatio`, a percentage width, height or margin, or `position: "absolute"`) does not follow the parent's `alignItems`; it sits at the start unless you also pass `alignSelf`. `style` lands on the drawn surface, so `flex: 1` does not share a row between two buttons: each stays as wide as its label. For equal halves, put each `fullWidth` button in a `View` with `flex: 1`.
- Put buttons that stand beside each other in a `ButtonRow`. In a plain `View` row they run off the screen at a large text size; `ButtonRow` puts them under each other at full width when they do not fit, in the order you wrote them. It takes a `View`'s props: `style={{ justifyContent: "flex-end" }}` places the row at the end. A row with a `flexWrap` or `flexDirection` of its own is left alone. Children with `flex: 1` shrink to the row and so never count as too wide. It measures again when the window, the text size or a label written in it changes; a label that changes inside a component of your own is not seen. Server HTML has the row, which stacks once the page is interactive. `Dialog.Footer` and `AlertDialog.Footer` do this by themselves.

---

<!-- Source: docs/components/Card.md -->

# Card

- Components: `Card`, `CardHeader`, `CardContent`, `CardFooter`, `CardTitle`, `CardDescription`
- Use for: One item in a collection (feed entry, grid tile, carousel slide) or a single tappable object
- Instead of: Hand-rolled bordered tiles; never a box around a section, form, or row group

Not a layout box. It takes `testID` and the accessibility props, pressable or not. Around a section, a form or a row group, and nested in another card, it spends the screen's width on borders and insets; see Screen layout in `LLM_USAGE.md`.

The `surface: "lit"` treatment (`useThemeStore.getState().setTreatments`) lights the `default` variant with a soft `accent` wash from its top, plus a 1px top highlight in dark. An app's own tile matches it with `useLitSurface("card")` from `hooks`; never put an `AmbientGlow` behind a card.

`CardHeader` pads its top and sides by `spacing.cardPadding` and its bottom by `spacing.xs`. A `padding`, `paddingVertical` or `paddingHorizontal` in its `style` sets the top and sides it covers. Set the gap under the header with `paddingBottom`: a `padding` or `paddingVertical` leaves it at `spacing.xs` on iOS and Android, and on web when the style comes from `StyleSheet.create`, but sets it too on web when the style is a plain object, because that becomes the element's `style` attribute.

---

<!-- Source: docs/components/Carousel.md -->

# Carousel

- Components: `Carousel`
- Use for: Horizontally snapping slide row with pressable dots
- Instead of: Snap `ScrollView` plus manual offset math

For a small, known set of slides. It renders every child (no virtualization), so slides are in the server HTML and the first frame; use a `FlatList` for large or unbounded data. A fractional `itemWidth` (default `0.85`) is a share of the window until the first layout, so pass pixels (`> 1`) when the parent is narrower than the window and the first frame matters.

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

- On native the content is measured out of flow and adds nothing to the collapsible's width, so give `Collapsible` its width from the parent (stretch) rather than letting it shrink-wrap.
- Closed content unmounts once the close has run, which drops its state. Pass `forceMount` to keep it mounted, clipped and hidden from assistive tech.
- `CollapsibleContent` throws outside this package's `Collapsible`, including another library's.
- On web the trigger's `aria-controls` names the content's `id` once the content is in the document: after hydration and whenever it opens later, never in server-rendered HTML, and never while there is no content to name. An `aria-controls` you pass to `CollapsibleTrigger` or an `id` you pass to `CollapsibleContent` wins, and the trigger then names the id you gave. It can be server-rendered as it is.

---

<!-- Source: docs/components/Dialog.md -->

# Dialog

- Components: `Dialog`, `AlertDialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription`, `DialogClose`, `AlertDialogTrigger`, `AlertDialogContent`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogAction`, `AlertDialogCancel`
- Use for: Modal decisions and custom modal content
- Instead of: Custom modal overlays

- On iOS both dialogs present through React Native's `Modal`, so they stack above any screen, native modal or sheet that contains them; `portalHost` applies on Android and web only. The `Modal` stays presented, and blocks touches to the screen, until the exit fade ends.
- On iOS, `Drawer`, `Popover`, `Select`, `DropdownMenu` and `Tooltip` draw in react-native-screens' `FullWindowOverlay`, which has no view controller. There, `@expo/ui` controls (`TextInput`, `Slider`, `SegmentedControl`) render as empty, unfocusable boxes, and a `Dialog` has nothing to present from. Keep those controls out of the overlays, and render the `Dialog` at screen level, opened from the item's `onPress`.
- The dialog owns keyboard avoidance and tap-away dismissal on iOS and Android: its content sits outside the root avoidance, so it brings its own. Another `KeyboardAvoidingView` inside pads twice, and `DismissKeyboard` inside adds nothing. `useKeyboardAvoidance()` is `true` inside dialog content (`false` on web, which has no software keyboard). A tap on the card's dead space hides the keyboard on release, a `Dialog` backdrop tap closes the dialog and the keyboard, and buttons and fields still fire on the first tap.
- A dialog is at most 85% of the safe area, less the keyboard. When its content is taller, `Dialog.Header` and `Dialog.Footer` (the first and last direct child) stay and what is between them scrolls; in an alert the description scrolls. When those two leave it no room, the whole card scrolls. So add no `ScrollView` of your own.
- The kit adds no scroller of its own when it sees a vertical `ScrollView` or list in the JSX you give `Content`, also inside a `View`: that one scrolls and needs `flexShrink: 1`, and keeping the header and footer short is then up to you. It decides once, when the dialog opens, so a list that appears later ends up inside the kit's scroller. A card with a `height` or `minHeight` of its own always scrolls as a whole, its buttons too, and so does one with a `maxHeight` in `%` or `vh`.
- The kit cannot see into a component of yours. Pass `scrollable={false}` on `Content` for one that scrolls by itself, for a list that comes later, and for one that places itself against the card (a close button with `position: "absolute"` inside your `<CloseButton />`, or with a `style` function): otherwise its place is counted from the part that scrolls, 12 px or more off. Or put the `position` in a plain `style` on a direct child. `scrollable` (true) has the kit scroll a form that holds a small scroller of its own. With `asChild` the card is yours, its height too.
- Put the buttons in `Dialog.Footer` one by one. It cannot stack two that share a `View` or a component of yours.
- Buttons in `Dialog.Footer` that do not fit in a row stack at full width, the last one first (in an alert `Action` first, `Cancel` last). Write them in row order, the confirming one last, and do not build a column of your own: a footer with its own `flexDirection` or `flexWrap` is left alone.
- A dialog opened by `open` alone, without a `Trigger`, needs `returnFocusRef` on `Dialog` or `AlertDialog`: the ref of the button that opened it. iOS and Android do not say which view had the screen reader's focus, so without it the system chooses where it lands. The web goes back to the element that had the focus (for a menu item, the menu's trigger; for a button in a dialog that has closed, what opened that dialog), but Safari does not focus a button that is clicked. The ref must still be on screen when the dialog closes. Do not pass it beside a `Trigger`, which gets the focus back by itself.
- Hardware back (and the TV menu key) calls the root's `onOpenChange(false)`. On Android and web the content renders inline into the portal host.
- On web, `Dialog`, `AlertDialog`, `Popover`, `DropdownMenu`, `Select` and `Tooltip` load their shared engine in one chunk, once the page is idle or sooner when a visitor hovers, focuses or presses a trigger or `open` turns true (with Save-Data, only then). A failed fetch logs once to `console.error`, keeps the trigger and page intact, and retries on the next press or state open; call `preloadOverlays()` from `@mrmeg/expo-ui/lib` when idle to fetch the chunk early; it never leaves an unhandled rejection, and resolves at once on native.
- An open dialog stays open when the screen changes, unless the app calls `closeFloatingOverlays({ dialogs: true })` on a pathname change (`@mrmeg/expo-ui/lib/floatingOverlays`). It then closes as if the user had, so one whose app keeps `open` true stays.
- A `Dialog` with nothing to add under its title takes `aria-describedby={undefined}` on `Dialog.Content`. Without that or a `Dialog.Description` it warns on web in development. An `AlertDialog` always needs its description.

---

<!-- Source: docs/components/DismissKeyboard.md -->

# DismissKeyboard

- Components: `DismissKeyboard`
- Use for: Tap-away keyboard dismissal
- Instead of: Screen-level keyboard handling

It owns tap-away dismissal: a tap on dead space hides the keyboard on release, and a drag past 10 points or a second finger cancels. A `ScrollView` of your own inside it (with `scrollable={false}`), or inside an app-level `useKeyboardDismissResponder` boundary, needs `keyboardShouldPersistTaps="always"`, or React Native blurs a focused field on its own after a drag that does not scroll. Scrolling keeps the platform's dismissal (interactive on iOS, on scroll begin on Android), and a submit handler calls `dismissKeyboard()` itself.

Its scroll view centres the content and scrolls when the content is taller than the screen. On a full-screen form, leave the bottom safe-area edge off the frame around it and pass the inset as `contentContainerStyle={{ paddingBottom: insets.bottom }}` (`useWindowInsets()`), so a tall form scrolls under the home indicator. A bottom edge on the frame cuts it off above the indicator.

---

<!-- Source: docs/components/Drawer.md -->

# Drawer

- Components: `Drawer`, `DrawerTrigger`, `DrawerContent`, `DrawerHeader`, `DrawerBody`, `DrawerFooter`, `DrawerClose`, `DrawerToggleCollapse`
- Use for: Side panels and drawer navigation
- Instead of: Custom sliding panels

`Drawer.Content` owns the safe-area padding at the top and bottom; padding the children for it too doubles the gap.

`Drawer.Header` takes `icon`, `title` (a string gets the kit's type) and `action` slots for a compact app-brand row; `Drawer.ToggleCollapse` in `action` is the rail's trailing control:

```tsx
<Drawer.Header
  icon={<Image source={appLogo} alt="" style={{ width: 24, height: 24 }} />}
  title={appName}
  action={<Drawer.ToggleCollapse><Icon name="panel-left" decorative /></Drawer.ToggleCollapse>}
/>
```

An open overlay drawer closes on the backdrop, a swipe, Android Back and (on web) Escape, each through `onOpenChange(false)`. A modal opened over it (a `BottomSheet`, a `MediaViewer`, a React Native `Modal` or another drawer) takes Escape first. On web, opening an overlay drawer moves keyboard focus inside the panel, traps `Tab` and `Shift+Tab` inside it, hides the page behind it from screen readers (`aria-hidden="true"`), and restores focus to the element that opened it on close if it is still on the page. The `rail` variant is docked, not modal, so none of these apply to it.

On iOS and Android an open overlay drawer takes the screen reader's focus, and the page behind it is out of its reach. On close the focus goes back to `Drawer.Trigger`. A drawer opened by `open` alone has no trigger, so the system chooses where the focus lands: use `Drawer.Trigger` where a button opens it, or pass that button's ref as `returnFocusRef` on `Drawer`.

`Drawer.Close` and `Drawer.ToggleCollapse` default their accessible names through `configureExpoUiI18n` (`drawer.close`, `drawer.collapseSidebar`, `drawer.expandSidebar`), and the backdrop uses `drawer.closeDrawer`; pass `accessibilityLabel` to override a control's name, and `backdropLabel` to `Drawer.Content` for the backdrop's.

Under the `surface: "lit"` treatment both variants get a band of `accent` light behind the header, short enough that a selected row lower down keeps its contrast. `useLitSurface("panel")` gives an app's own side panel the same band.

---

<!-- Source: docs/components/DropdownMenu.md -->

# DropdownMenu

- Components: `DropdownMenu`, `DropdownMenuCheckboxItem`, `DropdownMenuContent`, `DropdownMenuGroup`, `DropdownMenuItem`, `DropdownMenuLabel`, `DropdownMenuPortal`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuSub`, `DropdownMenuSubContent`, `DropdownMenuSubTrigger`, `DropdownMenuTrigger`
- Use for: Menus and command lists
- Instead of: Homemade popover menus

- Item and overlay presses close it with an exit animation. Android back, accessibility escape and a trigger ref's `close()` close it at once, because they go through the primitive, which clears the position the native portal needs. This is expected.
- On web, `DropdownMenuSubContent` renders through the primitive's own portal and appears and leaves without a transition.
- `@expo/ui` controls inside it render empty on iOS, and a `Dialog` cannot open from inside it; see [Dialog](Dialog.md).
- `variant="destructive"` on an item colours its text. `Icon` does not read that colour, so pass `color="destructive"` to an icon inside it.
- On a server-rendered web route, wrap it in [`Hydrated`](Hydrated.md).

---

<!-- Source: docs/components/EmptyState.md -->

# EmptyState

- Components: `EmptyState`
- Use for: No-data or recoverable error regions
- Instead of: One-off empty placeholders

- In place of a list, pass `align="leading"`: the words start on the 16 pt gutter, where the rows would. In a container that already has that inset, pass `style={{ paddingHorizontal: 0 }}`. The default is `center`, which is for a screen with nothing else on it.
- Add an icon only when it tells the states apart (a failed load reads differently from no results). `tile` sets it on a muted square, for a state that needs a stronger focal point.
- `bordered` draws a dashed empty-slot frame for a page's content region. Inside a `Card` or `ItemGroup` it is a box in a box.
- Copy: a sentence-case title with no period, and a description that says what will be here, in the app's words ("A tool you borrow shows here with the day it is due back"), not "Nothing to see yet".

```tsx
import { EmptyState } from "@mrmeg/expo-ui/components";

<EmptyState
  align="leading"
  title="No loans yet"
  description="A tool you borrow shows here with the day it is due back."
  actionLabel="Browse tools"
  onAction={openTools}
/>
```

---

<!-- Source: docs/components/ErrorBoundary.md -->

# ErrorBoundary

- Components: `ErrorBoundary`
- Use for: React render error fallback
- Instead of: Unhandled screen crashes

Wrap a route or a feature, so one failing subtree does not blank the whole app.

- Without a `FallbackComponent` it draws "Something went wrong" with a "Try again" button that calls `resetError`. Its three strings go through `configureExpoUiI18n` (`errorBoundary.title`, `errorBoundary.description`, `errorBoundary.retry`), and a translator that throws leaves them in English. Pass your own (`ErrorFallbackProps`: `error`, `errorInfo`, `resetError`) when the way out is something else, such as going back or signing out.
- `resetError` renders the children again, so it only helps when the cause can change. If the same state would throw again, clear or refetch it before calling it.

---

<!-- Source: docs/components/Glass.md -->

# Glass

- Components: `Glass`
- Use for: Chrome floating over content: back button, chip, buy bar
- Instead of: Panels around content

`Glass`, `GlassScene`, `GlassBackdrop` and `AmbientGlow` from `@mrmeg/expo-ui/components/Glass`. Glass is for what floats over the page; content stays flat on the ground.

```tsx
import { Glass, GlassBackdrop, GlassScene } from "@mrmeg/expo-ui/components/Glass";

<GlassScene style={{ flex: 1 }}>
  <GlassBackdrop style={{ flex: 1 }}>
    <ScrollView>{/* photos, titles, rows */}</ScrollView>
  </GlassBackdrop>
  <Glass variant="control" interactive style={{ position: "absolute", top, left: spacing.screenPadding, width: 44, height: 44 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Icon name="chevron-left" decorative />
    </Pressable>
  </Glass>
</GlassScene>
```

The back button is a `Pressable` inside `Glass`, not an `IconButton`, which would draw its own fill over the glass.

- Content goes straight inside `Glass`, with no wrapper needed: on web the tint and the edge sit behind whatever it holds, an `Icon` included (before 0.48.0 a bare `Icon` was painted under the tint there).
- Android 12+ can blur only a target view: the `GlassBackdrop` of the enclosing `GlassScene`, which is why the scene exists. A `Glass` inside its own backdrop (a chip on a photo in the scroll) draws solid there.
- Glass often draws without blur: Android 11 and older, Reduce Transparency, `blur={false}`, and an app without the optional peers `expo-blur` and `expo-glass-effect` (they load only when a `Glass` draws, so imports work without them). It then uses a more opaque tint with the same edge and shadow. Design text for that solid fill first, so it reads either way.
- `variant="control"` is Liquid Glass on iOS 26 (`interactive` reacts to touch) and the regular material elsewhere.
- `AmbientGlow` paints soft radial glows that floating glass picks color up from. Two uses fit: behind real media (a cover photo, an artwork), and behind each screen's top under a glass-chrome look such as `lumenLook`, where the glass bars float over it. Position it absolutely behind that content, with theme colors or colors sampled from the media. On a solid-chrome screen with no media behind it, it has nothing to color and is decoration. A card or drawer that should catch light takes the `surface: "lit"` treatment (`useLitSurface`), not a glow behind it.

---

<!-- Source: docs/components/Hydrated.md -->

# Hydrated

- Components: `Hydrated`
- Use for: Holding a Radix-backed overlay (Select, DropdownMenu, Popover) until hydration on a server-rendered web route
- Instead of: Branching on `typeof window`

The Radix-backed overlays (`Select`, `DropdownMenu`, `Popover`) log a `useId` hydration mismatch on a server-rendered web route, because Expo Router hydrates `#root` while the server rendered `+html.tsx`, so the generated ids differ. Wrap that subtree, not the page, in `<Hydrated fallback={…}>` with a fallback that holds its height, so nothing shifts when it swaps. Branching on `typeof window` causes the mismatch it is meant to avoid. Content that must be in the server HTML stays outside the gate.

`Tabs`, `Collapsible` and `Accordion` write their own trigger and panel ids, which hold through hydration, so they need no gate; `Accordion` alone still logs the mismatch in development (its docs say why).

---

<!-- Source: docs/components/Icon.md -->

# Icon

- Components: `Icon`
- Use for: Registered Lucide glyphs or custom art with theme tokens
- Instead of: Raw vector icons with hardcoded colors

- `name` is typed to the package's built-in names plus the ones the app registers. A missing name is a type error: run `bunx expo-ui-icons add <name>`, which writes it to `client/icons.json`, maps an alias such as `home` to `house`, and regenerates the glyph module (`client/icons.generated.ts`). The app imports that module and calls `registerIcons(appIcons)` once, at module scope, in its root layout. Importing an icon library instead ships a second icon set and skips the theme colors.
- Check a name that arrives at runtime with `isIconName`.
- For art that is not a Lucide icon, pass `component` (an `IconComponent` taking `size` and `color`).

---

<!-- Source: docs/components/IconButton.md -->

# IconButton

- Components: `IconButton`
- Use for: Icon-only command
- Instead of: `Button` with only an `Icon` child, or a raw `Pressable` + `Icon`

`accessibilityLabel` is required. It takes `Button`'s presets and states, `shape="square"` (default) or `"circle"`, and a `spacing.touchTarget` hit area on every platform; `minTouchTarget` works as on [Button](Button.md).

Its hit area reaches past every edge, so adjacent buttons need a gap of twice the slop or their targets overlap: 16 pt for `sm`, 12 for `md`.

---

<!-- Source: docs/components/Image.md -->

# Image

- Components: `Image`
- Use for: Any picture

`@mrmeg/expo-ui/components/Image`, needs `expo-image`. It sizes itself from an aspect ratio instead of fixed pixels, and shows a muted frame while loading and on failure.

```tsx
import { Image } from "@mrmeg/expo-ui/components/Image";

<Image source={photo.url} alt={photo.title} aspectRatio={{ width: photo.width, height: photo.height }} radius="md" />
<Image source={{ uri, cacheKey: item.id }} alt="" style={{ width: 96, height: 96 }} recyclingKey={item.id} />
```

- Pass `aspectRatio` whenever the size is known, for example from upload metadata. The box is then pure style, so a server-rendered page already has the final layout. `aspectRatio="auto"` starts at `fallbackAspectRatio` and moves once the picture loads: one layout shift per mount.
- In a recycled list (FlashList, FlatList cells), set `recyclingKey={item.id}`, or a reused cell flashes the previous picture.
- When the URL changes but the picture does not, as with re-signed URLs, pass `source={{ uri, cacheKey }}` so the cache still hits.
- HEIC shows the error state in Chrome, which has no HEIC decoder, while iOS and Safari decode it. Convert to JPEG or WebP before serving to the web; `@mrmeg/expo-media`'s processing does.
- On web, `expo-image` adds its `<img>` after mount, so server HTML has the sized, muted frame but no `<img>`, unless `placeholder` is a low-resolution URL.

---

<!-- Source: docs/components/InputOTP.md -->

# InputOTP

- Components: `InputOTP`
- Use for: Verification code entry
- Instead of: Several manually managed text inputs

One component for the whole code, in place of a row of separate inputs.

The hidden input and digit cells read their accessible names through `configureExpoUiI18n` (`otp.input` and `otp.digit`); pass `accessibilityLabel` to name the input yourself, and `cellLabel={(position, total) => …}` to name the cells.

Cells draw their edge in `input`, like `TextInput`. `cellStyle` styles every cell (`borderColor`, `borderWidth`, `borderRadius`, `backgroundColor`) and `focusedStyle`, the name `TextInput` uses, is merged over it on the cell that takes the next digit while the code is focused; the error color still wins over a `borderColor` you set.

In a form, pass `fullWidth`: the cells share the container's width at touch-target height, so eight fit a 320 pt phone and six line up with the form's fields and button. The real text field then lies over the cells, so a long press offers Paste, "1234 5678" pastes whole, and a screen reader meets one field in place of a row of buttons (`cellLabel` is not used). `label` draws a label above the cells and names the input; `testID`, `onSubmitEditing` and `returnKeyType` go to the text field.

```tsx
<InputOTP fullWidth label="Sign-in code" length={8} value={code} onChangeText={setCode} onComplete={signIn} />
```

---

<!-- Source: docs/components/Item.md -->

# Item

- Components: `Item`, `ItemGroup`, `ItemMedia`, `ItemContent`, `ItemTitle`, `ItemDescription`, `ItemActions`
- Use for: List and settings rows; `ItemGroup` groups them under a title
- Instead of: Hand-rolled row `View`s; `ItemGroup`: Bordered or shadowed boxes around rows, a `Card` per row, hand-drawn dividers

- Rows carry the screen's 16 pt inset themselves, and `ItemGroup` draws only inset hairlines, with no border, fill or horizontal padding. So the screen holding them takes `padded={false}`; padding it too indents every row twice.
- Give a row an icon (`ItemMedia`) only when it adds information, such as a file type, a status or a brand. Rows that differ by their text need none, and an icon on every row is noise.
- A `Switch`, `Checkbox` or `Toggle` in `ItemActions` takes the row's `ItemTitle` as its name; `useItemControlLabel` does the same for a custom control.
- A pressable row (`onPress`) is one button. `accessibilityHint` and `accessibilityActions` work on native only; a static row ignores the accessibility props.

## Minimal Examples

A flat settings screen: groups of full-width rows, a capped column on wide screens, no boxes.

```tsx
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Button,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Screen,
  Switch,
} from "@mrmeg/expo-ui/components";
import { spacing } from "@mrmeg/expo-ui/constants";

export function SettingsScreen({ onEditProfile, onSignOut }: { onEditProfile: () => void; onSignOut: () => void }) {
  const [push, setPush] = useState(true);

  return (
    // Under a Stack header, which owns the top inset. The rows carry the 16 pt inset.
    <Screen edges={["bottom"]} scroll padded={false} contentContainerStyle={styles.content}>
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

      {/* Not a row, so it pads its own wrapper to the same 16 pt. */}
      <View style={styles.gutter}>
        <Button preset="destructive" fullWidth text="Sign out" onPress={onSignOut} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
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

`UIProvider` already mounts one at the root, and `Dialog` and `BottomSheet` own their own avoidance. Add one only for a subtree none of those reach; a second one inside them pads twice.

---

<!-- Source: docs/components/Label.md -->

# Label

- Components: `Label`
- Use for: Accessible form labels
- Instead of: Plain styled text labels

`TextInput`'s own `label` prop covers most fields. A standalone `Label` takes two different ids: `nativeID` is its own, `htmlFor` is the input's (`<Label nativeID="email-label" htmlFor="email-input">` with `<TextInput nativeID="email-input" />`). One id on both duplicates it on web and links nothing.

---

<!-- Source: docs/components/MaxWidthContainer.md -->

# MaxWidthContainer

- Components: `MaxWidthContainer`
- Use for: Centered responsive width
- Instead of: Per-screen max-width wrappers

Caps and centers content on web. On iOS and Android, tablets included, it does not cap the width.

---

<!-- Source: docs/components/Media.md -->

# Media

- Components: `MediaControlButton`, `MediaScrubber`
- Use for: Icon control over video or images; seek bar

The media components (`Image`, `Video`, `AudioPlayer`, `MediaViewer`, and these primitives) import from subpaths such as `@mrmeg/expo-ui/components/Video`, so an app pays only for what it uses. None knows about storage; `@mrmeg/expo-media` supplies the data.

- Peers are optional and per component: `expo-image` for `Image`, `expo-video` plus `expo-image` for `Video`, `expo-audio` plus `expo-image` for `AudioPlayer`, and `MediaViewer` needs the peers of what it shows. Install with `npx expo install <name>` for the SDK's version. `expo-audio` adds native code, so a dev client built before it was installed needs a rebuild.
- On iOS 26 the native stack backs out on a horizontal swipe anywhere on the screen, and a JS gesture cannot stop it, so dragging a seek bar (`Video` custom controls, `AudioPlayer`, any `MediaScrubber`) pops the screen. Set `fullScreenGestureEnabled: false` in those screens' stack options; the edge swipe still goes back.
- `MediaControlButton` is for chrome over video or images (a white glyph on a translucent black circle that reads over any frame). On a themed surface use `IconButton`.
- `MediaScrubber`, not `Slider`, for seeking: `Slider` reports no drag start or end, which a seek bar needs to pause and resume playback.
- For custom media UI, the kit's own players are built on `useMediaKeyboard` (`hooks`, web keys on a focused container) and `formatMediaTime`, `mediaTimeA11y` and `useMediaAspectRatio` (`lib`).

---

<!-- Source: docs/components/MediaLibrary.md -->

# MediaLibrary

- Components: `MediaTile`, `MediaGrid`, `MediaSelectionBar`, `UploadQueue`
- Use for: One square tile of a media library; a grid of square tiles; select-all, count, Clear, Delete (N) over a grid; uploads in progress

Presentational pieces of a media library screen, each from its own subpath (`@mrmeg/expo-ui/components/MediaGrid`). `MediaTile` and `UploadQueue` draw with `Image`, so they need `expo-image`. They know nothing about storage: you pass primitives in and get the tile `id` back in every callback. Compose `MediaSelectionBar` over a `MediaGrid` of `MediaTile`s, with `useKeySelection` (`hooks`) holding the selection and `UploadQueue` beside it.

```tsx
const selection = useKeySelection(files.map((file) => file.key));

<MediaGrid
  data={files}
  keyExtractor={(file) => file.key}
  extraData={selection.selected}
  renderTile={({ item, size }) => (
    <MediaTile
      id={item.key}
      kind="image"
      source={{ uri: item.url, cacheKey: item.key }}
      size={size}
      title={item.name}
      selected={selection.isSelected(item.key)}
      onPress={openViewer}
      onToggleSelect={selection.toggle}
      onDelete={confirmDelete}
    />
  )}
/>
```

- `MediaTile` is memoized, so pass callbacks with a stable identity; an inline arrow redraws every tile on every render. `useKeySelection`'s functions are already stable.
- `mediaGridLayout(width, options)` and `useMediaGridLayout` give the same columns and tile size to a grid of your own.
- `MediaGrid` is a `FlatList`, so it redraws tiles only when `extraData` changes: pass the selection there. It remounts when the column count changes, because `numColumns` cannot change on a mounted list, so scroll position resets on a resize across a column boundary.
- The delete chip and `MediaSelectionBar`'s Delete only report the press. Confirm in your own dialog before deleting.
- Call `useKeySelection`'s `remove(keys)` once a delete succeeds. It prunes keys only when they leave the visible list, and the list may still show the deleted items until it refetches.

---

<!-- Source: docs/components/MediaViewer.md -->

# MediaViewer

- Components: `MediaViewer`
- Use for: Full-screen lightbox over images and videos

`@mrmeg/expo-ui/components/MediaViewer`, needs `expo-image` and `expo-video`. Build `items` from the whole list so swiping spans the library, and open it at the one that was tapped.

```tsx
import { MediaViewer, type MediaViewerItem } from "@mrmeg/expo-ui/components/MediaViewer";

const items: MediaViewerItem[] = media.map((m) =>
  m.kind === "video"
    ? { type: "video", key: m.id, source: m.url, poster: m.thumbnail, title: m.name }
    : { type: "image", key: m.id, source: { uri: m.url, cacheKey: m.id }, alt: m.description, title: m.name },
);
const [open, setOpen] = useState<number | null>(null);

<MediaViewer items={items} visible={open !== null} initialIndex={open ?? 0} onClose={() => setOpen(null)} />
```

- `key` must be unique and stable (an id, a storage key): the viewer follows an item by it when `items` changes while open.
- A video whose `source` changes restarts. With signed URLs that a refetch re-signs, snapshot `items` when the viewer opens and pass the snapshot while it is open.
- Keep it out of the first download: load it lazily, through the same `import()` as any lazy `Video`. It imports `Video` and `Image`, and when two lazy chunks each import them, the bundler hoists `expo-video` into the shared bundle that every screen downloads.
- Only the shown page and its two neighbors are mounted, and only the shown page mounts a `Video`, so a list of hundreds stays light and paging away stops playback.
- `autoPlay` starts each video page as it is shown. Set it when the user opened the viewer by tapping a video; a browser that blocks unmuted autoplay leaves the page paused with its play button showing.

---

<!-- Source: docs/components/Notification.md -->

# Notification

- Components: `Notification`
- Use for: Global toast surface
- Instead of: Screen-local toast state

Show one with `notify` from `@mrmeg/expo-ui/state` (`success`, `error`, `warning`, `info`, `loading`, `hide`, `promise`); the root `UIProvider` draws it. A toast dismisses after 4 s (`DEFAULT_NOTIFICATION_DURATION`) unless given a `duration`, and `duration: 0` keeps it up until dismissed. `position` is `"top"` (default) or `"bottom"`.

- Placement is the global stack's job, so do not position a toast yourself. Bottom toasts still need to clear a tab bar: the layout that owns the bar calls `useNotificationOffset({ bottom })` (`@mrmeg/expo-ui/hooks`) with the bar's distance from the window edge, inset included (`useBottomTabBarHeight()` for a JS `<Tabs>` layout, the bar height plus `useWindowInsets().bottom` for `NativeTabs`), and `null` while the bar is hidden. The toast then sits 8 pt past the larger of the safe-area inset and the offset. Call the hook inside the navigator (a descendant of `<Tabs>` for `useBottomTabBarHeight()`).
- The status glyph takes `destructive`, `success` or `warning`, darkened (lightened in dark) only as far as it needs to read at 3:1 on the toast, so a bright amber `warning` works there as it is.
- To read the store in a component, use zustand's `useStore(globalUIStore, selector)`, not `globalUIStore()`. The React Compiler treats only `use*` calls as hooks, caches the bare call, and the next render crashes with React error #311.
- `notify.loading` never dismisses itself: it stays until another toast replaces it or `notify.hide()` runs, so pair it with one of those on every path, failure included (`notify.promise` does this for you).
- Write the title as the whole message ("Profile updated", not "Success"); `messages` are for a detail line under it.

```tsx
import { notify } from "@mrmeg/expo-ui/state";

notify.success("Profile updated", { messages: ["Your changes were saved."], action: { label: "View", onPress: openProfile } });
notify({ type: "error", title: "Upload failed", action: { label: "Try again", onPress: retryUpload } });

await notify.promise(saveProfile(), {
  loading: "Saving…",
  success: "Profile saved",
  error: "Couldn't save your profile",
});
```

---

<!-- Source: docs/components/Popover.md -->

# Popover

- Components: `Popover`, `PopoverTrigger`, `PopoverContent`, `PopoverHeader`, `PopoverBody`, `PopoverFooter`
- Use for: Anchored contextual content
- Instead of: Custom anchored views

- On iOS and Android, `side` is a preference: when the content does not fit and the other side has more room, it opens there. Either way its height is capped to the room and the children scroll. Content with its own `FlatList` takes `scrollable={false}`, since a `FlatList` inside a vertical `ScrollView` warns; it then stays on `side`. `insets` default to the safe area, and a `style` merges over the themed surface instead of replacing it.
- On web Radix flips and caps it but gets no collision padding, so a card wider than the room beside its trigger can sit flush against the viewport edge. It takes focus as it opens unless the user is typing in a field inside its trigger (Tab then moves into the popover); for a field outside the trigger, call `event.preventDefault()` in `onOpenAutoFocus`.
- A `PopoverTrigger` ref (`PopoverTriggerRef`) has `open()` and `close()`.
- A tap away and a trigger press close it with an exit animation. Android back, accessibility escape and a trigger ref's `close()` close it at once, because they go through the primitive, which clears the position the native portal needs.
- `@expo/ui` controls inside it render empty on iOS, and a `Dialog` cannot open from inside it; see [Dialog](Dialog.md).
- On a server-rendered web route, wrap it in [`Hydrated`](Hydrated.md).

---

<!-- Source: docs/components/Progress.md -->

# Progress

- Components: `Progress`
- Use for: Determinate or indeterminate progress
- Instead of: Layout-shifting spinners

Omit `value` for indeterminate. Pass a `value` only when it measures real work, such as bytes uploaded.

---

<!-- Source: docs/components/RadioGroup.md -->

# RadioGroup

- Components: `RadioGroup`, `RadioGroupItem`
- Use for: Mutually exclusive choices
- Instead of: Custom radio rows

For a long option list, `Select` takes less room.

---

<!-- Source: docs/components/Screen.md -->

# Screen

- Components: `Screen`
- Use for: Page container with required safe-area `edges`, one horizontal inset, optional scroll
- Instead of: Hand-rolled `useSafeAreaInsets` padding, `SafeAreaView` per screen

Every screen root is a `Screen`; the rules for `edges`, `scroll`, `padded` and the one 16 pt inset are under Screen layout in `LLM_USAGE.md`, and a complete screen is the example in [`Item.md`](Item.md#minimal-examples).

- Under `<UIProvider webDocumentScroll>`, `scroll` on web renders a page the browser scrolls instead of a scroll view, so mobile toolbars collapse. `scrollProps` and `scrollComponent` then apply on native only; listen on `window` for web scroll. Inside `WebDocumentScrollOff` (every kit overlay's content) it stays a `ScrollView`.
- With `scroll`, a button works on the first tap while the keyboard is up, and a tap beside one closes the keyboard (`keyboardShouldPersistTaps="handled"`). Pass another value in `scrollProps` to change it.
- A screen with its own scroller (a `FlatList`, a scroll view inside a keyboard-avoiding view) leaves `"bottom"` out of `edges` and adds `useWindowInsets().bottom` to the scroller's `contentContainerStyle`. With `"bottom"` on the non-scrolling frame the list stops 34 pt above the screen edge and its rows are cut off there instead of passing under the home indicator.
- Under a navigator with a transparent header (through `ScreenChromeContext`), `Screen` adds the header's height to its top padding when `"top"` is not in `edges`. Pass `headerInset="none"` when an inner `FlatList` applies that inset to its own content, so rows scroll under the header instead of starting below it.

---

<!-- Source: docs/components/SectionHeader.md -->

# SectionHeader

- Components: `SectionHeader`
- Use for: The title of a section
- Instead of: Stacked ad hoc heading text

The title of a section. The plain title is the normal use. Pass a `description` only when it says something the title and the content do not, such as a rule or a deadline; a gray sentence under every heading is filler ("Your recent activity" over a list of recent activity). It is leading-aligned by default; `align="center"` is for a single-message screen, not for every section.

There is no label slot above the title. A small label above a heading (a kicker) repeats or decorates the title, and it is the first thing that makes a screen read as generated. Put a small label on the data it names instead: `StatCard`'s `label`, `ItemGroup`'s `title`, or a form `Label`.

A header takes no line above or below it. Space separates sections; a line belongs only between the rows of one list, where `ItemGroup` draws it.

## Minimal Examples

```tsx
import { SectionHeader } from "@mrmeg/expo-ui/components";

<SectionHeader title="Due this week" />
```

---

<!-- Source: docs/components/SegmentedControl.md -->

# SegmentedControl

- Components: `SegmentedControl`
- Use for: Native segmented picker (`@expo/ui`)
- Instead of: Custom segmented views

- `md` (default) is the native control on iOS and Android, about 32 pt on iOS, and a kit-drawn 32 pt control on web. `size="lg"` is kit-drawn at `spacing.touchTarget` (44 pt; 48 dp on Android) on every platform, for a screen that needs a full touch target; `appearance` is ignored on drawn controls.
- The drawn control (web, and `lg`) marks the selection with a raised segment on a muted track. The `segmentedSelection: "accent"` treatment (`useThemeStore.getState().setTreatments`) gives it an accent fill instead; it does not reach the native `md` control.
- iOS leaves the native control untinted on purpose: UIKit pairs its own pill and label colors in light and dark, and a tint breaks that pairing.
- A `value` (or `defaultValue`) not in `values` selects no segment.

---

<!-- Source: docs/components/Select.md -->

# Select

- Components: `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`, `SelectGroup`, `SelectLabel`, `SelectSeparator`
- Use for: Option menus
- Instead of: Custom dropdowns

- Name the field with `accessibilityLabel` on `SelectTrigger`, for example `accessibilityLabel="Language"`. A screen reader then reads the name and the chosen value, and on web says it is a combobox. Without a label it reads only the value, on web as a button, and the kit warns in development. Leave the value out of the label.
- `disabled` works on `Select` and on `SelectTrigger`.
- On web it closes without an exit animation, because Radix Select cannot keep closed content mounted. On native, Android back, accessibility escape and a trigger ref's `close()` also close it at once.
- A `Dialog` cannot open from inside its content on iOS; see [Dialog](Dialog.md).
- On a server-rendered web route, wrap it in [`Hydrated`](Hydrated.md).

---

<!-- Source: docs/components/Separator.md -->

# Separator

- Components: `Separator`
- Use for: Horizontal or vertical dividers
- Instead of: Border-only spacer views

A themed hairline, horizontal or vertical.

---

<!-- Source: docs/components/Skeleton.md -->

# Skeleton

- Components: `Skeleton`, `SkeletonText`, `SkeletonAvatar`, `SkeletonCard`
- Use for: Loading placeholders
- Instead of: Blank space or generic spinners

Size each placeholder like the content it stands for, so nothing shifts when that content arrives.

---

<!-- Source: docs/components/Slider.md -->

# Slider

- Components: `Slider`
- Use for: Numeric value selection (`@expo/ui`)
- Instead of: Custom pan gesture track

The platform's own control through `@expo/ui`. A media seek bar is `MediaScrubber`, because `Slider` reports no drag start or end.

Give every slider an `accessibilityLabel` ("Volume"). It names the control itself; a text label beside it, or a label on a `View` around it, is not read with it. `accessibilityHint` is read on iOS only. Both need `@expo/ui` 58.0.19 or later: on SDK 56 and 57, Expo's slider takes no label on iOS and web, and the prop does nothing there.

On Android, Material draws a dot per step. The kit shows them on a slider with ten stops or fewer between its ends (`step={25}` over 0 to 100) and hides them on a finer one, where they would run together.

---

<!-- Source: docs/components/StatCard.md -->

# StatCard

- Components: `StatCard`
- Use for: Metric tile in a collection (a scrolling KPI rail) or one tappable metric
- Instead of: Hand-rolled dashboard tiles

A `Card`, so the same rule applies: one tile in a collection, not a box for layout.

- `change` only for a real, measured comparison. An invented delta tells the reader something false; without one, a tile is a label and a value.
- `icon` only when it encodes a category (a currency, a channel). On every tile it is decoration.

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

`UIProvider` mounts one by default (its `statusBar` prop), so a screen rarely needs its own. On Android that is all it takes: the icons follow the theme.

## iOS inside a native stack

On iOS a native stack (Expo Router's `Stack`) decides the clock and icons itself, and neither this component nor `barStyle` reaches it. A screen without a `statusBarStyle` option gets the **phone's** light or dark setting, so a Dark choice on a light phone leaves black icons on a dark page. Give the root stack the ink of the app's theme once; every screen below it follows:

```tsx
const { scheme } = useTheme();

<Stack
  screenOptions={
    Platform.OS === "ios"
      ? { statusBarStyle: scheme === "dark" ? "light" : "dark" }
      : undefined
  }
/>
```

Keep it to iOS: on Android it would compete with this component. Screens drawn outside a native stack follow this component on iOS too.

## A screen with a photo or brand block at its top

There the theme's ink may not read. Change it only while that surface is under the status bar:

- **Android:** pass `barStyle`; the theme's ink returns when it unmounts. A React Native `Modal` copies the ink once, as it opens, so for a full-screen modal mount the override on the page about 50 ms before you open it. Inside the modal it comes too late.
- **iOS:** set the screen's option, and `undefined` afterwards to return to the stack's.

```tsx
// Android
{!pastHero && <StatusBar barStyle="light-content" />}

// iOS
useEffect(() => {
  if (Platform.OS !== "ios") return;
  navigation.setOptions({ statusBarStyle: pastHero ? undefined : "light" });
}, [navigation, pastHero]);
```

---

<!-- Source: docs/components/StyledText.md -->

# StyledText

- Components: `StyledText`, `SerifText`, `SansSerifText`, `MonoText`, `SerifBoldText`, `SansSerifBoldText`, `DisplayText`, `TitleText`, `HeadingText`, `SubheadingText`, `BodyText`, `CaptionText`, `LabelText`, `EyebrowText`
- Use for: Theme-aware typography
- Instead of: Raw `Text` with hardcoded styles

- Selection: inside an app-owned `Pressable`, pass `selectable={false}` on every platform, since control chrome shows no selection cursor (kit controls already do this). On Android text is not selectable by default, because a selectable `Text` takes input focus and hides the keyboard; pass `selectable` to opt copyable content in, such as a code or an address.
- `EyebrowText` (`semantic="eyebrow"`) labels the data it names, such as a stat's label or a field's caption. Above a heading it repeats or decorates the title, and that kicker is one of the first things that makes a screen read as generated.
- The default sans, Allo, has no italic, so `italic` on it is synthesized. Its contextual alternates turn a typed `->` into an arrow.
- Custom fonts set through `setFonts` also need their PostScript names (`postScript`), because iOS text fields resolve fonts by that name; see [TextInput](TextInput.md).

---

<!-- Source: docs/components/Switch.md -->

# Switch

- Components: `Switch`
- Use for: Binary settings
- Instead of: Custom toggle switches

The on-track is `primary` on every platform, iOS included, so it matches the app's other controls. The `switchTrack: "accent"` treatment (`useThemeStore.getState().setTreatments`) makes it `accent`, and iOS then keeps the system green.

---

<!-- Source: docs/components/Tabs.md -->

# Tabs

- Components: `Tabs`, `TabsList`, `TabsTrigger`, `TabsTriggerText`, `TabsContent`
- Use for: In-page tabbed views
- Instead of: Custom segmented/tab controls

On web each trigger and the selected tab's panel carry one pair of ids in server-rendered HTML, after hydration and when another tab is selected: an `id` on each, and `aria-labelledby` on the panel naming its trigger. A trigger's `aria-controls` is written once its panel is in the document, so server-rendered HTML has none, and a selected tab whose `TabsContent` is not rendered yet names nothing. An `id`, `aria-controls` or `aria-labelledby` you pass to `TabsTrigger` or `TabsContent` wins, and the other half's link names the id you gave. So it can be server-rendered as it is. Only the selected tab's panel is in the document.

A `disabled` `TabsTrigger` cannot be opened. On web the arrow keys still stop on it, with the focus ring and without selecting it, so a keyboard or screen reader user can find it.

---

<!-- Source: docs/components/TextInput.md -->

# TextInput

- Components: `TextInput`
- Use for: Text entry with label, helper/error text, clear, password reveal, dictation
- Instead of: Raw `TextInput` plus repeated label/error code

Inline slots (`leftElement`, `rightElement`, `clearable`, `showSecureEntryToggle`) sit beside the text inside the field on every platform, so text never runs under them; the automatic error icon is web-only. On web, `inputMode="numeric"` drops any change that is not all digits.

On web the focus ring follows the field's corners: a `borderRadius` or a single corner in `style` or `focusedStyle` shapes both.

On iOS and Android the field is a native host (`@expo/ui`), which shapes what reaches it:

- `style` and `focusedStyle`: only keys that map to the native field apply: `color`, `fontSize`, `fontFamily`, `fontWeight`, `lineHeight`, `letterSpacing`, `textAlign`; width, height, margin, `alignSelf` and flex keys; numeric padding; background, border and `opacity`. The rest are ignored without a warning, such as `fontStyle`, `textTransform`, `textDecoration*`, `fontVariant`, `textShadow*`, `textAlignVertical`, `writingDirection`, `includeFontPadding`, `transform` and shadows. Error border color and disabled opacity win over yours. On a multiline field `rows` / `numberOfLines` win over `style.minHeight` and `style.height`, and the `textAlign` prop over `style.textAlign`; iOS ignores `textAlign: "justify"`. The field's edge moves to `ring` while it has focus, as on web, with no change of width; your `style` or `focusedStyle` `borderColor` replaces it, so an app that passed one for focus keeps its look and can drop it.
- Fonts: iOS resolves `fontFamily` by the font's PostScript name (such as `"AlloSharp-Regular"`), not the `expo-font` alias. The bundled Allo presets supply theirs; an app with its own font adds them once in `setFonts`, for example `setFonts({ families: { sansSerif: { regular: "BrandSans_400Regular", postScript: { regular: "BrandSans-Regular" } } } })`. Font Book's info panel or `fc-scan --format '%{postscriptname}\n' font.ttf` shows the name.
- Accessibility: the visible label and `helperText` are hidden from assistive tech, because the native field's name and hint carry them; `errorText` stays its own element and is announced when it changes. Native tests that query the label or helper text by text need `{ includeHiddenElements: true }`. Built-in control names (clear button, password toggle, web error icon, and native `requiredHint`) go through `configureExpoUiI18n` (`input.*`). A field's own `clearLabel`, `showPasswordLabel`, `hidePasswordLabel`, `errorLabel` (the web error icon) or `requiredHint` wins over the key, for a name that fits the field, such as `clearLabel="Clear search"`.
- Announcements: a `required` field adds `requiredHint` (default `input.required`, read as ", required") to the hint. When a submit fails several fields, their errors are read one after another; `InputOTP` announces its `errorText` the same way. Web names the field with `aria-label`, describes it with `aria-describedby` and marks it `aria-required`; `editable={false}` is `aria-disabled` and `readonly`, so the field keeps its Tab stop and its text can be copied.
- Passwords: iOS uses SwiftUI's `SecureField`. On Android (a package field on `@expo/ui/jetpack-compose`'s `BasicTextField`) `secureTextEntry` declares a password keyboard (`textPassword`, or `numberPassword` for numeric keyboards) masked and revealed, with autocorrect off by default; the placeholder takes the field's font but keeps `placeholderTextColor`.
- `onBlur` on Android fires only after a real focus (the package drops the native field's first-composition blur), so validate on blur directly; a touched-fields guard is unnecessary.

```tsx
<TextInput
  label="Email"
  placeholder="you@example.com"
  autoCapitalize="none"
  keyboardType="email-address"
  errorText={emailError}
/>
```

## Dictation

`dictation` adds a microphone button that types what is said, at the caret. Words still being worked out show in a line under the text; only final ones reach `onChangeText`. Press again to stop.

```tsx
<TextInput label="Note" multiline dictation value={note} onChangeText={setNote} />
```

The button appears only where it can work, and never on a secure, disabled or numeric field:

| Where | Needs |
|---|---|
| iOS, Android | `expo-speech-recognition` 58 (Expo SDK 58) in the build |
| Web | A browser with the Web Speech API (Chrome, Edge, Safari), on HTTPS |
| Anywhere else | `transcribe`, and something to record with: `MediaRecorder` on web, `expo-audio` and `expo-file-system` on native |

On web, a server that sends `Permissions-Policy: microphone=()` forbids it for everyone: send `microphone=(self)`. The template's server does.

Without these the field is the plain one, so it is safe to set everywhere. Add the package and its two permission sentences, then build again:

```sh
npx expo install expo-speech-recognition
```

```json
["expo-speech-recognition", {
  "microphonePermission": "Lets you speak instead of typing.",
  "speechRecognitionPermission": "Turns what you say into text with Apple's service when your iPhone can't do it by itself."
}]
```

### Where a voice goes

It stays on the device wherever the device can recognise it, and one dictation never changes from there to a service. Before it goes anywhere else, the person is asked:

| Where | On the device | Otherwise |
|---|---|---|
| iOS | The phone's own language, on phones that support it. Only the microphone is asked for | Apple's service, after iOS's own question |
| Android | Android 13 and later, with the language on the phone. The first time it is missing, the phone is asked to fetch it | The phone's speech service (usually Google), after a sheet that names it |
| Web | Browsers with on-device recognition (`processLocally`) | The browser maker's service, after a sheet that names it |
| `transcribe` | | Your server, after a sheet that names `service` |

A yes is remembered per service, on this device. A no to `transcribe` is too, and takes the button away; a no to the system's service is for that time only. `resetDictationConsent()` from `@mrmeg/expo-ui/lib/dictationConsent` forgets them, for a privacy setting or a shared device. Say in your privacy policy, and in the stores' data forms, which of these your app uses.

It listens until the person stops, the field goes or is disabled, or the app leaves the screen. A screen that opens over the field does not take the field away, so turn it off there, or it goes on with its button out of sight:

```tsx
const focused = useIsFocused(); // expo-router
<TextInput label="Note" dictation={focused} value={note} onChangeText={setNote} />
```

A second press while it is still opening calls it off. The kit keeps no sound: a recording for `transcribe` is a minute at most, and its file is deleted as soon as it has been read or dropped.

### `transcribe`

For a device with no recogniser. The kit records, and your function returns the text:

```tsx
<TextInput
  label="Note"
  dictation
  transcribe={{ service: "OpenAI", transcribe: ({ audio, mimeType, language }) => sendToMyServer(audio, mimeType, language) }}
/>
```

`audio` is base64. `service` is who receives the voice in the end, as the question names them. If your server keeps the text (`@mrmeg/ops` does, 30 days), set `textKeptDays`: the sheet says so. Keep the key on your server, and leave `transcribe` out while the server has none, so nobody is offered what would fail. A recogniser that fails does not fall back to this.

- `locale` is what the person speaks, a BCP 47 tag; the device's language by default.
- `onDictationError` gets a `DictationError` with a `code`. The field already says it in words, so use it for logs, not for a second message.
- The button's names, the question and the errors are `dictation.*` in `configureExpoUiI18n`.
- A test that renders a field with `dictation` shows no button under Jest, where no native module exists.

---

<!-- Source: docs/components/ThemeSelector.md -->

# ThemeSelector

- Components: `ThemeSelector`
- Use for: System, light or dark switch wired to the theme store
- Instead of: Three radio rows or a hand-rolled theme picker

A settings screen picks the theme in one row: `ThemeSelector` in the row's `ItemActions`, with default labels translated through `configureExpoUiI18n` (`theme.system`, `theme.light`, `theme.dark`) or overridden with `labels`. It reads and writes `useThemeStore`, so it needs no state of its own.

The selected segment is the kit's raised pill, the same as `SegmentedControl`'s default, and the labels (with `showLabels`) are the `base` text step, so they grow with the system text size and shrink before they are cut in a fixed-width segment.

Contrast (`standard` or `more`) is a separate preference. Show it as a `Switch` in its own row reading `useTheme().contrast === "more"`. On toggle, store `"system"` when the choice equals the device's level, so a later OS change still applies:

```tsx
const { contrast, setContrast } = useTheme();
const systemContrast = useThemeStore((s) => s.systemContrast);
const onContrastChange = (checked: boolean) => {
  const desired = checked ? "more" : "standard";
  setContrast(desired === systemContrast ? "system" : desired);
};
```

The compact (icon-only) track is as wide as its segments and follows its parent's `alignItems`: under `center` or `flex-end` it is centered or end-aligned, and in a default (stretch) column or row it sits at the start rather than stretching. Pass `showLabels` to stretch the track to the parent's width, or `style={{ alignSelf }}` to place it whatever the parent says. When `style` is measured against the parent (`flex`, `flexGrow`, `flexShrink`, `flexBasis`, `aspectRatio`, a percentage width, height or margin, or `position: "absolute"`), the track is laid out as a direct child of the parent and sits at the start unless you also pass `alignSelf`.

---

<!-- Source: docs/components/Toggle.md -->

# Toggle

- Components: `Toggle`, `ToggleIcon`
- Use for: Pressed/unpressed control
- Instead of: Button with local selected styling

`Button` is for commands and `Switch` for a setting.

The label and `ToggleIcon` take their color from the toggle. A `primary` too light or too dark for a label is drawn as the nearest shade that reads at 4.5:1; the edge and the fill keep the app's color.

---

<!-- Source: docs/components/ToggleGroup.md -->

# ToggleGroup

- Components: `ToggleGroup`, `ToggleGroupIcon`, `ToggleGroupItem`
- Use for: Single or multi toggle groups
- Instead of: Custom segmented controls

- Give an item's label as `StyledText`, never a bare string: a bare string is not inside a text component on native, and it would not take the selected text color.
- `variant="chip"` is a wrapping row of separate chips with the look's control radius (the `button` shape slot), for filters.
- A selected `chip` or `outline` item's label is the theme color that reads better on `primary`, or black or white when neither reaches 4.5:1.
- `count` draws a number after the label in tabular figures, so a changing count does not shift the label.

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

On native a trigger press closes it with a fade, but a tap away, Android back, accessibility escape and a trigger ref's `close()` close it at once. Those go through the primitive, which clears the position its portal needs, so there is nothing left to animate. This is expected, not a bug to work around.

---

<!-- Source: docs/components/Video.md -->

# Video

- Components: `Video`
- Use for: Inline video

`@mrmeg/expo-ui/components/Video`, needs `expo-video` and `expo-image` (which draws the poster). A black frame sized like `Image`, with the platform's controls (`controls="native"`, the default), themed controls that look the same everywhere (`"custom"`), or none (`"none"`).

```tsx
import { Video } from "@mrmeg/expo-ui/components/Video";

<Video source={clip.url} controls="custom" aspectRatio={{ width: clip.width, height: clip.height }} poster={clip.poster} />
<Video source={clip.url} controls="none" aspectRatio="16:9" autoPlay muted loop />
```

- Pass an explicit `aspectRatio` whenever you know it, for two reasons. The box is pure style, so a server-rendered page has the final layout and nothing shifts. And on native, `"auto"` uses the coded size, which ignores a display-rotation flag: a phone video recorded in portrait can draw a landscape frame with the picture letterboxed inside. Web reports the rotated size.
- Choose `"native"` when people need to pick among subtitle or audio tracks, or want Picture in Picture buttons; `"custom"` toggles one captions track only. expo-video's web player reports no subtitle tracks, so the custom captions button never appears in a browser: use `"native"` there.
- Picture in Picture needs `["expo-video", { supportsPictureInPicture: true }]` in the app config and a new native build; without it `allowsPictureInPicture` does nothing.
- `autoPlay` works in browsers only with `muted`, so pass both for an inline loop. `loop` and `muted` are read once, when `Video` creates its player; to change them later, or with your own `player`, set them on the player.
- Formats are the platform decoder's. H.264 in MP4 is the safe choice; HEVC played in Chrome, Safari and on iOS when tested. HLS (`.m3u8`) plays on iOS, Android and Safari only, because expo-video ships no hls.js on web, so serve MP4 or WebM to other browsers. DASH failed on every surface tested.
- Lifecycle: it pauses on unmount and releases a player it created; a `player` you pass is only paused. Pausing when the screen loses focus is the app's job, since the kit has no router: pause from expo-router's `useIsFocused()`.
- Each player holds a decoder, so a screen of many videos is heavy. Show posters and mount a `Video` when the user taps one.
