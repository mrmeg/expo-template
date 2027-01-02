# Changelog

All notable changes to `@mrmeg/expo-ui` are documented here. This project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.52.0]

No app code has to change. Nothing asks for the microphone until a field sets `dictation`.

### Added

- **`TextInput` takes `dictation`: a microphone button that types what is said.** On iOS and
  Android with `expo-speech-recognition` in the build, and in browsers with the Web Speech
  API. Speech is recognised on the device where the device can; before a voice goes anywhere
  else, the person is asked, by the name of who receives it. Without a recogniser there is no
  button, unless the field also has `transcribe`, which gets a recording of up to a minute
  after its own question. That question also says for how many days the app keeps the text,
  when `transcribe` has `textKeptDays`. `locale` and `onDictationError` go with it. See
  [TextInput](docs/components/TextInput.md#dictation).
- **`resetDictationConsent()`** (`@mrmeg/expo-ui/lib/dictationConsent`) makes dictation ask
  again.
- New optional peers: `expo-speech-recognition` and `expo-file-system`.

## [0.51.0]

No app code has to change. An app whose own component inside a `Dialog.Content` holds a
list or `ScrollView` should look at that dialog once: pass `scrollable={false}` on
`Content`, or two scrollers are nested and the component's own buttons scroll too. The same
goes for a component that places itself in the card's corner with `position: "absolute"`,
which would sit a little lower.

### Added

- **`Dialog`, `AlertDialog` and `Drawer` take `returnFocusRef`.** Pass the ref of the button
  that opens one without a `Trigger`, and the focus (a screen reader's on phones, the
  keyboard's on web) goes back to it when the overlay closes or is unmounted open. It wins
  over the trigger.
- **`Dialog.Content` and `AlertDialog.Content` take `scrollable`.** The kit scrolls a card
  that is too tall unless it sees a scroller of yours; `false` leaves the card as you wrote
  it, `true` scrolls it regardless.
- **`ButtonRow`** puts buttons beside each other, and under each other at full width when they
  do not fit, in the order they are written. Two buttons in a plain `View` row still run off
  the screen at a large text size: put them in this, or give the row `flexWrap: "wrap"`.
- **`InputOTP` takes `fullWidth`, `label`, `testID`, `onSubmitEditing` and `returnKeyType`.**
  With `fullWidth` the cells share the form's width at touch-target height, so an
  eight-digit code fits a 320 pt phone, where the fixed cells ran off it. The text field
  lies over the cells: a long press offers Paste, a code pasted with a space in it goes in
  whole, and a screen reader meets one field. The field's own text stays clear on Android,
  which draws `transparent` text black. Without the prop nothing changes.

### Fixed

- **A `Dialog` or `AlertDialog` taller than the screen can be used.** It ran off the bottom,
  buttons included: an alert at a large text size, or a form of six fields on a small phone
  at the normal one. The title and the buttons now stay and what is between them scrolls (in
  an alert, its description); when those two leave it no room, the whole card scrolls. This
  holds with the keyboard open, in landscape and at 200% zoom on web. A dialog that brings
  its own scroller keeps it, and that scroller is now held to the card's height; whether its
  title and buttons fit around it stays up to the app. A dialog that fits looks as before.
- **A dialog's buttons that do not fit beside each other go under each other**, at full
  width, the confirming one first, as a system alert has them. A screen reader meets them in
  that order. They ran off the card. A footer with a `flexDirection` or `flexWrap` of its own
  keeps it.
- **Web: a `Dialog` or `AlertDialog` opened without a `Trigger` gives the keyboard focus back
  to the element that had it**, or to a menu's trigger for an item of it. It was left on the
  page's `body`.
- **At the largest text sizes** a `Drawer.Header` title takes two lines, `Tabs` labels are no
  longer cut to a letter (they stop growing at 1.2 times their size), the joined
  items of a `ToggleGroup` go on to the next line in place of off the screen, and a toast's
  action stands under its words. The titles of `EmptyState`, `Dialog`, `AlertDialog` and
  `Drawer.Header` stop growing at 2.4 times their size, about as large as the text under them
  gets, so a word such as "messages" is no longer broken in two; your `maxFontSizeMultiplier`
  wins on a dialog's title. The icon of an `IconButton` or `Button.Icon`, the box of a `Checkbox`
  and `RadioGroup.Item` and the arrow of a `Select` grow with the text, up to 1.5 times,
  once it is past the largest standard text size; up to there icons and boxes are as before.
- **An `Item` row keeps its one-line layout at iOS's largest standard text size**, which
  reports 1.353. It wrapped there already, one step too early.
- **Web: a `Tabs` row of size `md` has less padding in a window narrower than 360 px**, where
  three tabs cut a label such as "Overview".
- **No ring around a whole `Dialog` on web.** When the focused control inside it went away,
  such as at the next step of a form, the browser moved the focus to the dialog and drew its
  own ring around it.
- **Android: TalkBack no longer reads the page behind an open overlay.** With a `Drawer`,
  `Dialog`, `AlertDialog`, `Select`, `DropdownMenu` or `Popover` open, a swipe went on to the
  buttons of the page, and a double tap pressed them. The page is now out of reach until the
  overlay closes, and so is an overlay that another one covers. Toasts stay in reach. It
  needs `UIProvider` around the app with its own portal host, which is the default. On
  Android `UIProvider` now puts its children in a `View` with `flex: 1`, with
  `keyboardAvoiding={false}` too.
- **iOS and Android: a `Drawer` takes the screen reader's focus when it opens and gives it
  back to its `Drawer.Trigger` when it closes.** TalkBack said nothing when one opened. A
  drawer opened by `open` alone has no trigger to go back to: give it `returnFocusRef`.

## [0.50.1]

No app code has to change.

### Fixed

- **A malformed `rgb()` color no longer overflows the stack.** `getContrastRatio`,
  `getContrastingColor`, `getTextColorForBackground` and `withAlpha` crashed on a color
  such as `"rgb( 1,2,3)"` or `"rgb(1 2 3)"`. It now counts as an invalid color, as any
  other color they cannot read.

### Changed

- **Smaller, with less repeated code.** `Dialog` and `AlertDialog`; `DropdownMenu`,
  `Select` and `Popover`; `Video` and `MediaViewer`; and the web and native `TextInput`
  each share what they used to repeat. Importing the whole package costs about 6 kB less
  before compression, under 1 kB after. Props, exports and what is drawn are the same.
- **`TextInput` builds three sets of styles per theme, not nine.** They never differed by
  size.
- **Docs: the README is a quarter shorter and starts with a table of contents.** Rules
  for one component are in `docs/components/<Family>.md`, and a few that only the README
  had moved there.

## [0.50.0]

No app code has to change. In an app with its own `primary`, a toggle's or chip's
label can come out a shade darker or lighter, where it was hard to read before (the
first entry under Fixed). On a `Screen` with `scroll`, a button answers the first tap
while the keyboard is up. A `Drawer` or `BottomSheet` without `open` now calls the
`onOpenChange` it was given. Nothing else changes until an app asks for it. Run
`bunx expo-ui-agents` again: its section has one new line.

### Added

- **`closeFloatingOverlays({ dialogs: true })` also closes `Dialog` and `AlertDialog`.**
  Without it they stay open when the screen changes, as before, and float over the next
  one. It drops a dialog still waiting for its code too. Leave it out if a dialog holds
  text that must survive a change of screen. `Drawer` and `BottomSheet` are not affected.
- **`@mrmeg/expo-ui/lib/floatingOverlays` can be imported on its own**, without the rest
  of `@mrmeg/expo-ui/lib`. The exports map refused it.
- **`EmptyState` takes `align="leading"`.** The icon, title, description and button
  start on the 16 pt gutter, in line with the rows the state stands in for. The
  default stays `center`. In a container that already has the inset, pass
  `style={{ paddingHorizontal: 0 }}`.

### Changed

- **Docs: the examples show the plain form.** `SectionHeader` is shown as a title
  without a sentence under it, and `EmptyState` from the left without an icon. Both
  components render as before.
- **iOS and Android: on a `Screen` with `scroll`, a button works on the first tap while
  the keyboard is up.** The first tap only closed the keyboard, React Native's default.
  A tap beside a control still closes the keyboard. An app that sets
  `keyboardShouldPersistTaps` in `scrollProps` keeps its own.
- **`LLM_USAGE.md` says how to choose tabs, what a first screen shows, and to compare a
  screen side by side** with the same screen in two other apps before calling it done.

### Fixed

- **Toggle and chip labels hold 4.5:1 with any opaque hex or `rgb()` `primary`.** The label of an `outline`
  `Toggle` that is off, and of a default `Toggle` that is on, was `primary` whatever its
  contrast: an orange brand gave 2.8:1 on white. It is now the nearest shade that reads
  on the page, a card and a popover. On a selected `outline` or `chip` item of a
  `ToggleGroup`, a mid-tone `primary` left the better theme color just under (4.2:1 at
  worst), and the label is then black or white. A color that already read is unchanged,
  and so are edges and fills. A theme with a near-white page and a near-black card gets
  the grey that reads best on both.
- **Menus, select lists, popovers and tooltips keep 8 pt from the window's edge.** One
  opened near the side of a phone was moved inward to fit and ended up touching the
  edge, where the safe area is 0. On web this applies to `DropdownMenu`; the others
  place themselves there. Pass `insets` to `PopoverContent` to set your own.
- **Android: the first tap after a `BottomSheet` is no longer lost on a `Screen` with
  `scroll`.** It was when a Back swipe had hidden the keyboard inside the sheet. A
  `ScrollView` of the app's own around a sheet needs `keyboardShouldPersistTaps="always"`
  for this; `"handled"` is not enough, in `scrollProps` either.
- **Android: Back closes a dialog that opened as another one closed.** It did nothing: Back
  still went to the dialog that had gone. This includes a dialog on the next screen, and
  an `AlertDialog` that follows a `Dialog`.
- **A `BottomSheet` with `open` asks to close once.** `onOpenChange(false)` was called twice
  for one swipe, tap outside or Back.
- **`Drawer` and `BottomSheet` call `onOpenChange` without `open`.** One that keeps its own
  state (`defaultOpen`, or neither prop) never called it, and neither did a rail
  `Drawer` its `onExpandedChange`. Each opening and closing is now reported once.
- **Web: `aria-describedby` on `Dialog.Content` reaches the dialog.** It landed on a view
  inside, so `aria-describedby={undefined}`, which says a dialog has no description, still
  logged a warning in development, and an id of the app's own described nothing.
- **`expo-ui-agents` says the app's own rules win.** The section it writes gave the
  packages' defaults for layout, copy and components as rules, next to an app's own that
  said otherwise.

## [0.49.1]

No app code has to change.

### Fixed

- **Web: a dialog the app opens with `open` shows once its code can be loaded.** If the
  overlay chunk failed to load, it never asked again: `open` stayed `true`, so pressing
  the app's button once more did nothing until a reload. It now asks again when the
  network returns and on each click, until it shows or the app closes it. An app that
  calls `preloadOverlays()` on `online` or on a press for this can drop that.
- **Web: a text field keeps the focus and the caret when the overlay chunk arrives.**
  The arrival replaces what is inside a `Popover` or another overlay, and only the
  trigger itself got its focus back. Someone typing in a search field in or beside a
  `PopoverTrigger` on a slow connection lost the rest of the word. An app that focuses
  the new field itself for this can drop that.

## [0.49.0]

No app code has to change to upgrade from 0.48.0. Give each `SelectTrigger` an
`accessibilityLabel` that names its field: without one it now warns in
development. A test that finds a labeled `Select` on web as a `button` finds a
`combobox`.

Add one line to the root layout to have open menus close when the screen changes
(`closeFloatingOverlays`, under Added). On iOS and Android a bottom padding in
the `style` of a `KeyboardAvoidingView` that sets no `behavior`, or in
`keyboardAvoidingProps`, belongs on a child: the keyboard's padding replaces it.
iOS already worked that way.

### Added

- **`closeFloatingOverlays()`** in `@mrmeg/expo-ui/lib` closes every open
  `DropdownMenu`, `Popover`, `Select` and `Tooltip`. They are drawn above the whole
  app, so one left open when a link, a notification or browser Back changed the
  screen floated over the new one. The kit knows no router, so call it when the
  pathname changes:

  ```tsx
  function CloseOverlaysOnNavigate() {
    const pathname = usePathname();
    useEffect(() => closeFloatingOverlays(), [pathname]);
    return null;
  }
  ```

  Render it before the navigator. A menu that an app closed by giving it a new `key` can drop that. `Dialog`,
  `AlertDialog`, `Drawer` and `BottomSheet` stay open: they can hold input the
  user has not saved.

### Changed

- **Web: the overlay chunk (about 36 kB brotli) loads once the page is idle.** A
  closed `Select`, `Dialog`, `AlertDialog`, `DropdownMenu`, `Popover` or `Tooltip`
  fetched it as it rendered, in competition with the page. Hovering, focusing or
  pressing a trigger, or an `open` of `true`, still loads it sooner, and an overlay
  around a text field loads it at once. For a visitor who saves data it loads only
  then. A page that wants it earlier can call `preloadOverlays()`.
- **Android: `KeyboardAvoidingView` pads by default, as on iOS**, and so do
  `UIProvider`'s root and `DismissKeyboard`. The old default, `height`, sets no
  style once the keyboard is closed, so when the last frames of the closing
  animation were lost the app kept its short height and showed a blank strip at
  the foot until it was restarted. An app that passes `behavior: "padding"` for
  this can drop it.
- **Web: a labeled `Select` is a combobox to a screen reader.** It was a button
  with the name of the field, and the chosen value was never read. A trigger
  with no label stays a button, which its value names, so nothing loses its
  name. `accessibilityLabel`, `aria-label` and `aria-labelledby` all count.
- **`SelectTrigger` warns in development when it has no label**, as
  `IconButton` does.

### Fixed

- **Web: a click or key press on an overlay's trigger is no longer lost** when the
  chunk arrives between press and release. The trigger was replaced in the middle of
  it, so nothing opened.
- **Web: the first `Tooltip` shows for a pointer that rests on its trigger** while the
  chunk loads. It waited for the pointer to move again.
- **Web: typing in a field inside a `PopoverTrigger` keeps the focus.** A search
  field over its results lost it to the first control in the panel as the panel
  opened, so only the first letter typed was kept, and lost it again to the
  trigger as the panel closed. Tab goes from the field into the panel and
  Shift+Tab back, unless a control handles the key and calls
  `preventDefault()`. An app that calls `event.preventDefault()` in
  `onOpenAutoFocus` for this can drop it. With the field outside the trigger that
  is still the way.
- **Web: a closing `DropdownMenu`, `Popover` or `Select` leaves the focus where it
  has moved.** It gave the focus back to its trigger even when a menu item had
  opened a screen or a dialog that had already taken it.
- **Web: scrolling a phone page from a `Select` no longer opens it.** The list
  opened as soon as a finger landed on the trigger, and the page did not scroll.
  It now opens on a tap.
- **`disabled` on `Select` disables it.** The trigger still opened, on every
  platform, and did not look disabled. On web a finger could also open a
  `SelectTrigger` that was itself disabled.
- **iOS and Android: a labeled `Select` says its value.** The label replaced the
  text inside the trigger, so a screen reader read "Language" and not "English".
- **A `Select` that is cleared shows its placeholder.** Setting `value` back to
  `undefined`, as a form reset does, showed the first option ever chosen while the
  form held nothing.
- **`Select` uses the kit's font.** Its placeholder was in the browser's
  button font on web, and the text ignored `setFonts` everywhere.
- **Web: `SelectValue` obeys its `size` and `style`.** Radix dropped both, so a
  `sm` trigger had the text of a larger one. They now apply to the placeholder and
  to the choice. Check any style you pass that had no effect before.
- **Web: a `Select` whose options draw their own content shows the choice.** The
  trigger went blank once a value was picked or given, `FormSelect` included, and
  the options had no name for a screen reader. Both now use the item's `label`.
- **Web: `SelectValue` keeps `numberOfLines`, `testID` and the other `Text`
  props.** They worked only until the list's code had loaded.
- **Web: a `Select` that starts with no value no longer logs "changing from
  uncontrolled to controlled"** on its first choice, in production too.
- **Web: Space and the arrow keys open a `Select` whose code is still loading.**
- **Web: a disabled tab no longer opens.** Pressing the label of a disabled
  `TabsTrigger` selected it, and so did reaching it with an arrow key, Space or
  Enter: the primitive disables the pressable but does not tell Radix, which
  selects a tab by itself. `Tabs` no longer calls `onValueChange` for a disabled
  trigger. iOS and Android never did.
- **Web: keyboard focus shows on a disabled tab or radio.** The arrow keys stop
  on a disabled `TabsTrigger` or `RadioGroupItem` without selecting it, so that
  a keyboard or screen reader user can find it. The focus ring was hidden there,
  so focus seemed to vanish until the next arrow press.

## [0.48.0]

No app code has to change to upgrade from 0.47.0, unless it uses one of the 12
icon names Lucide renamed. Every app with a `client/icons.json` runs
`bunx expo-ui-icons` once, or its `expo-ui-icons --check` fails (both under
Changed). An app that translates the kit has four new keys: `alert.ok`,
`errorBoundary.title`, `errorBoundary.description` and `errorBoundary.retry`. An
app that gave a radio or a `ToggleGroupItem` its own Space key on web, in
`onKeyDown`, drops it or calls `preventDefault()` there: the kit now presses on
Space too, and the item would be pressed twice. On a server-rendered web
route `Tabs`, `Accordion` and `Collapsible` now link each trigger to its panel
and can come out of a `Hydrated` gate, and an app that wrapped an `Icon` in a
`View` inside `Glass`, or set a `CardHeader`'s `paddingBottom` to steady the gap
under it, can drop that. An app that worked around one of the contrast faults
below can drop that too: a `border` color changed for a `ToggleGroup` or
`Toggle`, a spinner of its own in a loading `Button`, a focus ring redrawn
around a `TextInput` with its own radius, and `focusRing: "offset"` or a darker
`warning` set only to reach 3:1 on the focus halo or the toast's glyph. A test
that reads `aria-controls` on an `Accordion`, `Collapsible` or `Tabs` trigger
finds it only once the panel it names is in the document: none in
server-rendered HTML, none on a closed item or an unselected tab. A test that
spies on `AccessibilityInfo.announceForAccessibility` for a `TextInput` error or
an `UploadQueue` row must spy on `announceForAccessibilityWithOptions`. A web
test that finds a `MediaViewer`'s counter or a finished `UploadQueue` row by its
text can find two: what is shown and what is announced.

### Fixed

- **A form's errors are heard.** On web a `TextInput`'s `errorText` was linked to
  its field but never announced when it appeared, so after a failed submit a
  screen reader said nothing until the user went back to the field. It is now
  drawn in a live region. On iOS each field announced its own error at once and
  cut off the one before, so only the last was heard; they are now queued.
  `InputOTP` announced its `errorText` on no platform, and on web did not mark
  its input invalid. It does both.
- **Web: `UploadQueue` announces an upload that finishes or fails, and
  `MediaViewer` the item it moves to**, as they did on iOS and Android.
  react-native-web's `announceForAccessibility` is an empty function. On iOS two
  uploads that finish together are now both heard.
- **Web: `error` on a `Checkbox`, `RadioGroup` or `SelectTrigger` sets
  `aria-invalid`.** It only changed a color. React Native has no such state, so
  on iOS and Android the app's own text has to say what is wrong.
- **Web: the state of these controls reaches a screen reader.** react-native-web
  drops `accessibilityState`, which is where they had it. A `SegmentedControl`
  now says which segment is selected (`aria-pressed`). A `Button`, `Toggle` or
  `Switch` that is `loading` is `aria-busy`. A `TextInput` with
  `editable={false}` is `aria-disabled`, and still `readonly`, so it keeps its
  Tab stop and its text can be copied.
- **Web: a `TextInput` keeps the `aria-required` and `aria-invalid` you pass.**
  Its own `required`, `error` and `errorText` overwrote them even when unset.
- **`haptics="off"` turns every control off.** On iOS and Android a `RadioGroup`,
  a `Slider` and a `TextInput`'s clear button vibrated whatever `<UIProvider
  haptics>` or `setHaptics` said. They now follow it like the other controls, and
  still vibrate under `"selection"` (the default) and `"all"`.
- **Web: `UIProvider` keeps the scheme of an `InitialSchemeProvider` around it.**
  Without its own `initialScheme` it reset the hint, so under it a dark-mode
  visitor's server render and first client render had the light theme's values
  (`useTheme().scheme`, `theme.dark`, shadows). Nothing changes for an app that
  passes `initialScheme`, or on iOS and Android.
- **Two open `Drawer`s are both on screen.** They shared one place in the portal,
  so opening a second one, such as a filter drawer over a menu, took the first
  away until something rendered it again.
- **README and component docs: examples and tables that were wrong.** A `Button`
  example with a bare string child, which crashes on iOS and Android, now uses
  `text`. `Video` needs `expo-image` as well as `expo-video`. The tables for
  `UIProvider` props, hooks, components and shape slots list what was missing.
- **Web: Escape with a `Modal` open over a `Drawer` closed both.** The drawer
  left the key alone only for a `<dialog>`, such as a `BottomSheet`. A React
  Native `Modal` is a `div` on web and closes when the key comes up, so the
  drawer had already closed by then, and what was typed in the `Modal` was
  lost. The same went for a `MediaViewer` over a drawer, and with two drawers
  open Escape closed the one underneath. Now the modal on top closes and the
  drawer stays for the next Escape. An app that ignored `onOpenChange(false)`
  while one of its own dialogs was open can drop that.
- **Web: Space selects a radio, a single-select `ToggleGroup` item, a
  `ThemeSelector` option and a `Carousel` dot.** react-native-web presses on
  Space only when the element is a `<button>`, and these are not, so Space
  scrolled the page and selected nothing. In a `RadioGroup` with nothing chosen
  that is the key a keyboard user reaches for first. Enter and the arrow keys
  work as they did. Space on a `Switch` already toggled it, and no longer
  scrolls the page too, nor toggles a switch that a save has just disabled.
- **Web: arrow keys follow the order on screen in `RadioGroup`, `Tabs`,
  `ToggleGroup` and `DropdownMenu`.** After focus left a group and came back, an
  arrow could go to the wrong item: from the second of four, Right went to the
  first. In `RadioGroup` and `Tabs` the arrows also select, so it chose the wrong
  radio or opened the wrong tab. A menu item that appeared while the menu was
  open came last, wherever it was drawn. Radix orders items by a `data-*`
  attribute that react-native-web drops, and fell back to the order they last
  rendered; the kit now sets it. An app that turned `rovingFocus` off on a
  `ToggleGroup` because of this can drop that.
- **Web: `ThemeSelector` is one Tab stop and the arrow keys choose**, like any
  radio group. Each of its three options was a stop and the arrows did nothing.
- **Web: a labeled `RadioGroupItem` or `Checkbox` is one Tab stop.** The row
  around the control was a second one, with no name or role, and so was the
  hidden select target of a `MediaTile`. The kit already marked all three
  `focusable={false}`, but react-native-web gives every `Pressable` a `tabIndex`
  of 0 and lets it win. If your own `Pressable` must not be a Tab stop, set
  `tabIndex={-1}` as well.
- **Web: the gap under a `CardHeader` no longer depends on what the server
  rendered first.** The header set `padding` and then `paddingBottom`. On a
  server-rendered page those are two CSS rules, and they can reach the browser
  in two style sheets (the one in the server's HTML and the one the page
  builds). While the server had not yet rendered a card, only `padding` was in
  its sheet and it won, so the gap under the header was 16 instead of 4 until
  some page with a card had been rendered. On web the header now writes
  `paddingTop`, `paddingHorizontal` and `paddingBottom`. Every `style` you
  pass resolves as it did: a `padding`, `paddingVertical` or
  `paddingHorizontal` still sets the top and sides, and `paddingBottom` the
  gap under the header. iOS and Android keep the header's style as it was,
  where the two never raced.
- **Web: the same pair is gone from `TextInput` and `EmptyState`.** An
  underlined or filled web `TextInput` set `borderWidth: 0` and then
  `borderBottomWidth: 2`, so its bottom edge could be missing in the same
  window; each variant now writes its border width once. A bordered
  `EmptyState` set `padding` under the `paddingVertical` and
  `paddingHorizontal` every `EmptyState` has, so its top and bottom padding
  could be 24 instead of 32; the unused `padding` is removed. A test now loads
  every kit module as iOS, Android and web and fails on a style object that
  sets a shorthand and one of its longhands.
- **Web: `Accordion`, `Collapsible` and `Tabs` link each trigger to its
  panel.** They carried the ids of the Radix engine under them, and on a
  server-rendered route those differ between the server's HTML and the
  hydrated page: every `Accordion` trigger's `aria-controls` and the open
  panel's `aria-labelledby` named ids that were on no element, and each trigger
  id was in the document twice (the web primitive renders a hidden button
  beside the visible one). The same went for a `Collapsible` or a tab opened
  after hydration. Each trigger and its panel now carry the kit's own pair,
  which matches in the server's HTML, after hydration and when a panel opens
  later, and no id is repeated. A trigger's `aria-controls` is written once
  the panel it names has mounted, and removed when that panel goes: the
  server's HTML has none, and a selected tab or an open item whose content is
  not rendered yet names nothing. An `id`, `aria-controls` or `aria-labelledby`
  you pass to a trigger or a panel is kept, and the other half's link names
  the id you gave. A tab `value` with a space in it no longer splits
  `aria-controls` in two. `Tabs` and `Collapsible` no longer log React's
  attribute mismatch in development. `Accordion` still does, for its hidden
  button, whose own id and `aria-controls` the kit removes once the trigger has
  mounted. iOS and Android are unchanged.
- **Web: an `Icon` straight inside `Glass` is painted over the tint.** The tint
  and the edge are positioned layers, which a browser paints over content that
  is not positioned, so an `Icon` (a bare `<svg>`) with no `View` around it was
  drawn under them. Both layers now sit behind whatever the `Glass` holds, and
  the `Glass` keeps a stacking context of its own (`isolation`) whatever
  `position` or `zIndex` your `style` gives it. `View` and text children, and
  native, look the same as before.
- **`Alert.show`'s default "OK" and `ErrorBoundary`'s fallback can be
  translated.** They were the last built-in strings outside
  `configureExpoUiI18n`. `alert.ok`, `errorBoundary.title`,
  `errorBoundary.description` and `errorBoundary.retry` join the key table in
  the README, with today's English as the fallback. A translator that throws
  leaves these in English, so the alert still shows and the fallback still draws.
- **`SegmentedControl`'s `tintColor` note says what dark mode draws.** The
  selected segment under the `"surface"` treatment is `background` in light and
  `borderStrong` in dark (since 0.47.0); the prop's doc, the README and
  `docs/brand.md` still said `background` for both. No behavior changed.

- **An unselected `ToggleGroup` or `Toggle` item has a visible edge.** The
  `default`, `outline` and `chip` items of a group, and the `default` `Toggle`,
  drew it in `border`, 1.26:1 on the light background and 1.31:1 on the dark
  one. They now draw `input`, as `Select`, `InputOTP` and the outline `Button`
  do: 3.28:1 and 3.45:1. A selected item keeps its `primary` edge and fill.
- **`Button`'s spinner is the color of its label.** It took the preset's text
  color and ignored `disabledTextStyle`, so a loading button with a `muted`
  `disabledStyle` had a near-white spinner on near-white. It now takes the color
  the label has in that state, `textStyle` and `disabledTextStyle` included,
  and a button whose label is composed from children takes it from those props
  too. A button that sets neither looks the same.
- **Web: the focus ring of a `TextInput` follows the field's corners.** A field
  with its own `borderRadius`, or a single corner, in `style` or `focusedStyle`
  got a ring at the look's field radius, such as an 8 px ring on a 26 px pill.
- **Web: the soft focus halo reaches 3:1 with a brand-colored `ring`.** It drew
  every `ring` at 50%, which clears 3:1 only when `ring` is near black (near
  white in dark). A lighter one is now drawn just strong enough to reach 3:1 on
  `background`: `#0F766E` on white goes from 2.14:1 to 3.07:1, at 70%. The
  default ring is unchanged. A `ring` under 3:1 when solid is drawn solid, and
  needs a darker value to pass.
- **Web: keyboard focus draws one ring, not two.** `Button`, `IconButton`,
  `Checkbox`, `RadioGroup`, `Switch`, `Toggle`, `ToggleGroup`, `AudioPlayer`,
  `MediaScrubber` and `MediaControlButton` drew the kit's ring and left the
  browser's blue outline on as well. `getFocusRingStyle()` now replaces that
  outline with a transparent one, so your own controls that use it get one ring
  too, and Windows high contrast, which drops the kit's ring, paints the outline
  in a system color. If you draw that ring on a box inside the focused element,
  set `outlineStyle: "none"` on the element while it shows.
- **Web: a `boxShadow` in `style` no longer takes the focus ring away.** On
  these controls and on `Tabs`, `Select`, `Accordion` and `Collapsible` it
  replaced the ring, and the last four then showed nothing on keyboard focus.
- **Web: a click on a small `Button` or `Toggle` focuses it.** The strip that
  brings its target to 44 px took the focus instead, so a drawer or dialog
  opened by a click near the edge gave the focus back to an unnamed box.
- **A toast's status glyph reads at 3:1.** The default light `warning` was
  2.15:1 on the toast. The glyph alone is now moved toward the toast's text
  color until it reaches 3:1 (`#C6800B`, 3.23:1), and so is a look's own status
  color, such as `classicLook`'s light `success`. The tokens keep their values.
  A `warning` changed only in `getThemeCssVariables` is not seen here: give
  `setColors` the same overrides, as the README says.

### Added

- **`Slider` takes an `accessibilityLabel`**, and an `accessibilityHint` on iOS.
  It had no way to be named, so a screen reader read its value and not what it
  sets. Give every slider one; a label on a `View` around it does not reach the
  control on web. It needs `@expo/ui` 58.0.19 or later. On SDK 56 and 57 iOS and
  web ignore it, because Expo's slider there takes no label, and so does Android
  before 57.0.21.
- **Label props for the names 0.47.0 made translatable.** A key translates a
  name everywhere; these name one control in one place, and win over the key:
  `TextInput` takes `clearLabel`, `showPasswordLabel`, `hidePasswordLabel` and
  `errorLabel` (the web error icon); `BottomSheet` takes `closeLabel` for the X
  it adds itself; `Drawer.Content` takes `backdropLabel`; `InputOTP` takes
  `cellLabel={(position, total) => …}`. The defaults are unchanged.
- **`lib/*` modules are importable by subpath**, such as
  `@mrmeg/expo-ui/lib/i18n` or `@mrmeg/expo-ui/lib/mediaTime`, for code that
  should not load the whole `lib` barrel: each module the barrel exports, plus
  `lib/mediaZoom` and `lib/webFullscreen`. `MotionView` and `overlays`
  resolve to their native file on iOS and Android. The package's internal
  modules are blocked under their own names; do not import what the barrel does
  not export.
- **`webSpacePress`** (`@mrmeg/expo-ui/lib`) gives your own `Pressable` with a
  role other than `button` the same Space key on web:
  `<Pressable accessibilityRole="radio" onPress={choose} {...webSpacePress()} />`.

### Changed

- **The Lucide snapshot moves from 1.77.0 to 1.93.0, which renames 12 icons.**
  `expo-ui-icons` rejects an old name in `client/icons.json` and names the new
  one: `accessibility` → `person-wheelchair-mobility`, `bike` →
  `person-cycling`, `link-2` → `link-horizontal`, `link-2-off` →
  `link-horizontal-off`, `navigation-2` → `navigation-vertical`,
  `navigation-2-off` → `navigation-vertical-off`, `person-standing` →
  `person-arms-spread`, `rectangle-landscape-play` →
  `rectangle-horizontal-play`, `square-split-horizontal` →
  `square-axis-vertical`, `square-split-vertical` → `square-axis-horizontal`,
  `unlink` → `link-broken` and `unlink-2` → `link-horizontal-broken`. A name
  your code gets at runtime, such as from a database, is not checked: an old one
  draws nothing and warns in development. Run
  `bunx expo-ui-icons` (and `bunx expo-ui-icons tabs`) after upgrading, even
  with none of them. Of the glyphs the kit itself draws, only `smartphone`
  (`ThemeSelector` on iOS and Android) looks different: it is narrower.

## [0.47.0]

No app code has to change to upgrade from 0.46.0. On web, anything opened from
a `BottomSheet` now shows on top of it, so drop a workaround an app has for
that. Field and control edges are darker, a native text field shows focus on
its own, and a long `Button` label wraps; read the first four items under
Fixed, then drop an app's own field-edge color, `focusedStyle` for focus and
`flexShrink` patch on a button. A `Badge` or compact `ThemeSelector` in a
centered or end-aligned parent moves to the center or the end. Two sheets
stacked on web still close together on Escape or a drag with `@expo/ui` up to
58.0.29; 58.0.30 and later close only the top one.

### Fixed

- **A control's edge reaches 3:1 on the page.** The default `input` color was
  about 1.3 to 1.8:1 against `background` and `card` (light `#E5E5E5`, dark
  `#333333`), so a field, a Select or an OTP cell nearly vanished and several
  apps set their own. It is now `#8E8E8E` in light and `#666666` in dark, 3:1 or
  more on `background`, `card`, `popover` (and light `surfaceSunken`), and
  `classicLook` keeps its zinc hue at `#8D8D90` / `#676769`. `border` is
  unchanged for dividers and panels. `Select`'s trigger and `InputOTP`'s cells
  drew `border` and now draw `input`. An outline `Button` and the unchecked
  `Switch` track already followed `input`, so the button's edge is darker in both
  schemes and the track is darker in light mode. `Checkbox` and `RadioGroup` keep
  their stronger `textDim` outline. A test guards the pairs in both schemes. An
  app that sets `input` itself keeps its value and can drop it if it was only
  reaching 3:1.
- **A native text field shows focus without a `focusedStyle`.** On iOS and
  Android the edge moves to `ring` while the field is focused, as on web, and
  only its color changes, so the field does not jump. A `borderColor` in your
  `style` or `focusedStyle` still wins, and the error color wins over both, so
  an app that passed a `focusedStyle` for this looks the same and can remove it.
- **`InputOTP` takes `cellStyle` and `focusedStyle`.** Its cells followed
  `border` with no way to set the edge. They now follow `input` (above), and
  `cellStyle` styles every cell and `focusedStyle` the cell taking the next digit
  while the code is focused, the same name `TextInput` uses. The error color
  still wins over a `borderColor` you set.
- **A long `Button` label wraps inside the button.** The label and its wrapper
  could not shrink, so on a narrow parent or at a large text size the label ran
  out of the button's edge. Both now shrink, and an accessory keeps its size.
- **Web: a disabled filled `Button` no longer shows a faint darker band behind
  its label.** Chrome drew the label of a half-transparent button through a
  layer of its own, which showed as a band the width of the label's tile, most
  of all on a full-width button. The disabled surface now has its own layer
  (`will-change: opacity`), so the fill and label are drawn together. Native is
  unchanged.
- **`ThemeSelector`'s selected segment is the kit's raised pill.** It was a
  hairline box with no lift, which read as a hole in the track in light mode. It
  now uses the same fill and shadow as `SegmentedControl`, and its labels use the
  `base` text step (14, was a fixed 13) so they grow with the system text size
  and shrink before they are cut in a fixed-width segment.
- **Web: overlays and toasts opened from a `BottomSheet` now show on top of it.**
  `Select`, `DropdownMenu` (including sub-menus), `Popover`, `Tooltip`,
  `Dialog`, `AlertDialog`, and `Notification` toasts previously rendered behind
  the sheet's HTML `<dialog>`, leaving them hidden or non-interactive on both
  modal (`showModal()`) and non-modal (`inert`) versions of `@expo/ui`. Overlays
  opened inside a sheet now portal into a sibling layer container at the end of
  that sheet's `<dialog>`, and active toasts follow the top open sheet without
  vanishing or restarting their timer when a sheet closes. Overlays outside a
  sheet and native platforms are unchanged. `react-dom` is declared as an
  optional peer dependency and imported only in a web-only portal helper.
- **Web: Escape with a sheet open over a `Drawer` closed the drawer and the
  sheet with it. It now closes the sheet first.**
- **`Badge` and `ThemeSelector`'s compact track follow their parent's
  `alignItems`.** Both used to set `alignSelf: "flex-start"` on themselves, so
  in a parent with `alignItems: "center"` or `"flex-end"` they stayed at the
  start (left in a column, top in a row). They are now centered or end-aligned
  there, while staying content-sized at the start in a default stretch column
  or row. `ThemeSelector`'s `showLabels`, an explicit `style.alignSelf`, and a
  `style` measured against the parent (`flex`, `flexGrow`, `flexShrink`,
  `flexBasis`, `aspectRatio`, a percentage width, height or margin, and
  `position: "absolute"`) work as before. Each now sits inside a layout-only
  `View`; tests that read the badge's or track's host parent will see that
  `View`.
- **A disabled `RadioGroup` or `ToggleGroup` disables and dims every item.**
  The group's `disabled` reached only the primitive, which refused a press on
  a radio's circle or on a toggle. A press on a radio's label still changed the
  value, and no item was dimmed; each item read only its own `disabled`. Both
  now follow the group's as well.
- **Web: `keyboardType` on a `TextInput` reaches the browser.** The web field
  always passed `inputMode="text"` unless you set `inputMode`, and
  react-native-web reads `keyboardType` only when `inputMode` is unset, so
  `keyboardType="email-address"` rendered `type="text"` with the plain
  keyboard on a phone. `inputMode` now defaults to `"text"` only when neither
  prop is passed. iOS and Android were not affected.
- **Web: a `TextInput` whose `variant` changes to or from `"underlined"` no
  longer throws.** The web field called a hook for the other variants only, so
  the change altered the hook order and React threw ("Rendered fewer hooks
  than expected"), taking the screen to its error boundary. A fixed `variant`
  was not affected.
- **Android: pressing an `InputOTP` cell brings the keyboard back after Back hid
  it.** Back hides the keyboard but leaves the hidden input focused, and focusing
  a focused input does nothing, so no press on a cell could bring the keyboard
  up again and a code could not be typed. iOS and web are unchanged.
- **`BottomSheet.Close` is announced as a "Close" button.** Without `asChild`
  it used to render a bare `Pressable` with no role or label, so an icon-only
  close was read out by a screen reader as nothing. It now sets
  `accessibilityRole="button"` and `accessibilityLabel="Close"`, and accepts
  an `accessibilityLabel` prop when you want another name. With `asChild`, the
  child keeps any role or label it already sets and receives the button role
  and label only when it has none; a `Button` keeps its visible `text` as its
  name.
- **Built-in screen-reader labels and hints now follow `configureExpoUiI18n`.**
  Fixed English names in `BottomSheet` (handle and close controls), `Drawer`
  (backdrop, close, and sidebar toggle), `TextInput` (clear, show/hide
  password, web error icon, and native required hint), `InputOTP` (input and
  digit cells), `Carousel` (live page status and slide dots), `AvatarGroup`
  (count summary), and `ThemeSelector` (default segment labels) now translate
  through `configureExpoUiI18n`, with today's English as the fallback and
  caller-passed props still winning. `translateText` now treats an empty string
  or a returned key (as `i18next` returns for missing keys) as untranslated and
  falls back to English instead of speaking a raw key name; every key is listed
  in `packages/ui/README.md`.
- **Web: a failed overlay chunk load no longer crashes the page.** When
  `Dialog`, `AlertDialog`, `Popover`, `DropdownMenu`, `Select`, or `Tooltip`
  cannot fetch its web engine (offline, or a stale chunk after a deploy), the
  kit now logs the error once to `console.error`, leaves the page and trigger
  intact with the pop-up closed, and tries again on the next press or
  state-driven open; a pop-up already open in state opens once the chunk
  arrives. Apps can also call `preloadOverlays()` from `@mrmeg/expo-ui/lib`
  when idle to fetch the chunk early.
- **Web: an overlay `Drawer` now manages keyboard focus and hides the page
  behind it.** Opening a modal drawer moves focus into the panel, traps `Tab`
  and `Shift+Tab` inside it, marks the covered page `aria-hidden="true"` for
  screen readers, and returns focus to the element that opened it on close (if
  still on the page), alongside existing `Escape` dismissal. The docked `rail`
  variant and native platforms are unchanged.
- **`classicLook` contrast reaches 4.5:1 on links, teal fills, and destructive
  controls.** Light mode keeps `#14b8a6` as the accent fill and moves `link` to
  `#0F766E`, `accentForeground` to `#09090B`, and `destructive` to `#DC2626`;
  dark mode moves `destructiveForeground` to `#18181B`.

## [0.46.0]

No app code has to change to upgrade from 0.45.0. On an iPhone, an app's own
Dark or Light choice now also reaches the tab bar, the `Slider`, the keyboard
and alerts, which iOS draws itself; after upgrading, set `statusBarStyle` on
your root `Stack` so the clock follows too, and read the four points under
Changed. A `Button` in a centered or end-aligned parent moves to the center
or the end.

### Changed

- **iOS:** a light or dark theme choice now reaches the parts iOS draws itself.
  `setTheme("dark")`, and a saved choice at launch, also call
  `Appearance.setColorScheme`, so the native tab bar, the native `Slider`'s
  track, the keyboard and alerts match the app's theme when the phone is set to
  the other one. `"system"` lets go of the override and follows the phone again.
  Android and web are unchanged. What to check in your app:
  - **The clock and status icons** of a native stack do not follow the window.
    Set `statusBarStyle` on your root `Stack`; the
    [`StatusBar` doc](docs/components/StatusBar.md) has the lines.
  - **React Native's `useColorScheme()`** now returns the app's choice on iOS
    while one is set, not the phone's setting.
  - **An app that copies the phone's scheme into the store**, with
    `setTheme(useColorScheme())`, should pass `"system"` instead. A copied
    value is now a fixed choice, and `useColorScheme()` then repeats it.
  - **An app that calls `Appearance.setColorScheme` itself** can drop that call.
    Keeping it works too: the kit clears only an override of its own.

### Fixed

- **`Button` follows its parent's `alignItems`.** It used to set
  `alignSelf: "flex-start"` on itself, so in a parent with `alignItems:
  "center"` or `"flex-end"` it stayed at the start (left in a column, top in a
  row). It is now centered or end-aligned there. In a default stretch column or
  row it still sits at the start, as wide as its content, so those screens look
  the same. `fullWidth` and an explicit `style.alignSelf` work as before, and
  so does a button whose `style` is measured against its parent: `flex`,
  `flexGrow`, `flexShrink`, `flexBasis`, `aspectRatio`, a percentage width,
  height or margin, and `position: "absolute"` are laid out exactly as in
  0.45.0, at the start whatever the parent's `alignItems`. `IconButton` gets
  the fix too. The `Pressable` now sits inside a layout-only `View`; tests that
  read the button's host parent will see that `View`.
- **Android:** a `Button` that had shown its spinner was called "busy" by
  TalkBack from then on, in place of its text, because React Native does not
  clear the word. `Button`, `Toggle`, `Switch` and an indeterminate `Progress`
  now report `busy` on Android only when they have an `accessibilityLabel` (or
  `aria-label`); without one they keep their own name and are announced as
  disabled while loading. iOS and web are unchanged.
- **iOS:** a `TextInput` with both `helperText` and `errorText` closed the
  keyboard on the key that brought or cleared the error, and the next keys went
  nowhere. The helper text now stays the field's accessibility hint while the
  error is shown, on iOS and Android; the error is announced and read as its own
  element, as before. Fields with `required`, or with your own
  `accessibilityHint`, did not have the fault.

## [0.45.0]

One prop is gone, `SectionHeader`'s `eyebrow`; nothing else needs an app
change. Screens do look different in places, which is why this is a minor
version. 0.44.0 was never published, so coming from 0.43.0, read its section
below too. After upgrading, look at:

- **Android:** rows, tab and segment tracks, and every control that reads
  `spacing.touchTarget` are 4 dp taller (48, not 44).
- **Web:** the focus ring is dark in light mode and light in dark mode, where
  it used to be a mid grey.
- **Light mode:** popovers, menus, dialogs, tooltips, toasts and drawers have
  no hairline border; the shadow is their edge.
- **Dark mode:** text on a `destructive` fill that reads `destructiveForeground`
  is near-black, not white.
- **Largest text sizes:** headings above 18 pt grow less than body text
  (they stop at 58 pt), so screens at accessibility sizes look different.
- **Toasts** with a long title or message are taller, because the text is no
  longer cut off.
- **`ErrorBoundary` without a `FallbackComponent`** now draws a message and a
  "Try again" button where it drew nothing.
- **`DropdownMenuItem variant="destructive"`:** the text turns red; pass
  `color="destructive"` to an `Icon` inside it.

### Breaking

- **`SectionHeader` has no `eyebrow` prop.** A small label above a section
  title (a kicker) repeats or decorates the title, and it is the pattern the
  template and every app copied from it. Delete the prop where you pass it. If
  the label carried information, move it into the `title` or `description`, or
  put it on the data it names: `StatCard`'s `label`, `ItemGroup`'s `title`, a
  form `Label`. `EyebrowText` and the `eyebrow` treatment are unchanged; they
  now serve only those data labels.

### Added

- **`ErrorBoundary` has a default fallback.** Without a `FallbackComponent` a
  crash shows "Something went wrong", one line on what to do, and a "Try
  again" button that calls `resetError`; the error text shows only in
  `__DEV__`. If the kit pieces in that fallback throw too, a plain React
  Native fallback with the same button takes over. `ErrorFallbackProps` is
  exported for your own `FallbackComponent`.
- **A `surface` treatment, with `useLitSurface` and `litSurfaceStyle`
  (`hooks`).** `surface: "lit"` gives `Card` (the `default` variant) and
  `Drawer` panels a soft wash of `accent` light from their top: a card is lit
  from the upper left, a drawer or rail gets a band behind its header only, so
  a selected row lower down keeps its contrast. In dark a card also gets a 1px
  top highlight. The default, `"flat"`, draws no light.
  `useLitSurface("card" | "panel")` returns the style (or `null` when flat)
  for an app's own surface, and `litSurfaceStyle(kind, color, dark)` is its
  pure form. Drawn with `backgroundImage`, like `AmbientGlow`.
- **`useOverlayEdge` (`hooks`).** Returns `edge(shadow, borderColor?)`: the
  edge style of a floating surface. A shadow and a transparent border in
  light, the border in dark, both under more contrast. The border stays in
  layout, so nothing shifts. Use it on a custom overlay in place of
  `getShadowStyle` plus a `borderColor`.
- **`targetSlopFor`, `verticalSlopFor`, `getWebHitInsets` and `WebHitTarget`
  (`lib`).** The helpers the kit's own controls use to reach the touch target:
  slop computed from a drawn size, and the transparent web hit extender
  (react-native-web ignores `hitSlop`). For an app's own small `Pressable`;
  `IconButton` already does this.
- **`useScalePress({ reducedMotionOpacity: true })`.** Under Reduce Motion the
  control dims to `interaction.pressedOpacity` while pressed instead of
  scaling. Off by default, because a control that already dims on press would
  dim twice.
- **`EmptyState` takes a `testID`** for its root view.
- **`StatusBar` takes a `barStyle`** for a screen whose top sits on a fixed
  color, such as a photo or a brand block, where the theme's ink would not
  read. Mount it while that surface is under the status bar; the theme's ink
  returns when it unmounts.
- **`DismissKeyboard` takes a `contentContainerStyle`** for its scroll
  content, added after the centring defaults. It is where a full-screen form
  puts the bottom safe-area inset, so a form taller than the screen scrolls
  under the home indicator instead of being cut off above it.

### Changed

- **`spacing.touchTarget` is 48 on Android** and stays 44 on iOS and web. An
  app that reads the token follows; a hard-coded 44 should switch to it. The
  platform comes from `process.env.EXPO_OS`, which Expo's Babel preset sets
  per bundle, so `constants/spacing` still loads in plain Node, where it
  reads 44.
- **The standard `ring` token is `neutral900` in light and `neutral300` in
  dark,** the values more contrast used. The soft halo (3px at 50%) now clears
  3:1 as drawn on every surface tier (it measured 1.5:1 in light and 1.9:1 in
  dark), and the focused web `TextInput` border is darker. An app that sets
  its own `ring` keeps it.
- **Dark `destructiveForeground` is `neutral900`:** 6.5:1 on `red400`, where
  white was 2.8:1. More contrast no longer overrides `ring` or any dark token;
  `contrastColorOverrides.dark` is empty.
- **A floating surface draws one edge.** `Popover`, `DropdownMenu`, `Select`,
  `Dialog`, `AlertDialog`, `Tooltip`, `Notification` and `Drawer` take their
  edge from `useOverlayEdge`: no hairline under the shadow in light.
- **Menu and select items highlight.** `DropdownMenu` items, sub-triggers,
  checkbox and radio items and `SelectItem` show a `muted` fill under the
  pointer and arrow-key focus on web and while pressed on native. A caller's
  own `onFocus`, `onBlur`, `onPressIn` and `onPressOut` now reach the item; the
  press-scale handlers used to replace them.
- **`DropdownMenuItem variant="destructive"` colours its text** with
  `destructive`. `Icon` does not read that context.
- **`MediaTile`'s delete glyph is white** on its scrim (3.4:1 over a white
  photo, where red was 1.4:1).

### Fixed

- **An open `Drawer` closes on Android Back and, on web, on Escape.** Back
  used to leave the screen with the drawer still open, and a keyboard user had
  no key that closed it. Both call `onOpenChange(false)`. The docked `rail`
  variant is not a modal and ignores them.
- **Small controls reach the touch target on native,** with no negative
  margins and no change to their drawn size: `Select` trigger and items, menu
  items, `Collapsible` and `Accordion` triggers, a standalone `Checkbox` or
  radio, `Switch`, `ThemeSelector`, `InputOTP` cells, and `TextInput`'s clear
  and reveal buttons. `Toggle` and `ToggleGroup` slop is vertical only, so
  neighbours in a row no longer share a hit region. `MediaTile`'s select and
  delete chips have full-size targets inside the tile that never overlap.
- **Controls grow with large text instead of clipping it.** A fixed `height`
  became `minHeight` on the `Select` trigger, `Toggle`, `ToggleGroup` items,
  the `Tabs` trigger, `ThemeSelector` and `InputOTP` cells, and the drawn
  `SegmentedControl` track grows with its labels. `Switch`'s inline
  `labelOn` / `labelOff` are held at the default size, since the track cannot
  grow and the state is announced.
- **Display text grows like the platforms' own titles.** `StyledText` drawn
  above 18 pt stops growing at 58 pt (iOS draws Large Title at 60 pt and Body
  at 53 at the largest accessibility size), where it used to scale with body
  text and a 34 pt heading reached 105 pt and broke mid-word. Body and small
  text still follow the system size all the way. Native only; pass
  `maxFontSizeMultiplier` to choose another limit (`0` removes it).
- **`Avatar` initials stay inside the circle** at large text sizes (the
  circle is a fixed size, so the initials are too), and the drawn
  `SegmentedControl` stops growing its labels at the largest standard size,
  as the native iOS control does, instead of cutting each to a letter. A
  label still wider than its segment shrinks (to 75%) before it is cut to an
  ellipsis.
- **Messages are not cut off.** `Notification`'s title and message,
  `UploadQueue`'s failure line and `AudioPlayer`'s unavailable message wrap at
  any text size. `Notification`'s action and close button sit 16 pt apart, so
  their targets no longer touch.
- **A press shows under Reduce Motion.** `Toggle`, `ToggleGroup` items,
  `Checkbox`, radio, `Switch`, `Tabs`, `Select`, `Accordion`, `Collapsible`
  and `Popover` triggers and the sheet close button dim while pressed when the
  scale does not run. The drawn segment, which had no pressed state, dims too.
- **A `Select` trigger with no width shows its value.** `SelectValue` grew
  from a zero basis (`flex: 1`), so in a content-sized trigger, such as a sort
  menu in a toolbar row, the label collapsed and only the chevron showed. It
  now keeps its own width and still fills a stretched trigger.
- **A labelled `Checkbox` or radio with no width shows its label.** The label
  grew from a zero basis (`flex: 1`) too, so on iOS and Android a checkbox
  centered in its parent, or sitting in a row of other controls, drew the box
  and no text. The label now keeps its own width, still fills a stretched row
  and still wraps when the row is narrow.
- **Android: `Slider` takes every color from the theme.** Material draws a
  dot per step, and those dots (99 of them at the default `step` over 0 to
  100) took Material You colors, which follow the wallpaper; a disabled slider
  ignored the theme colors altogether. Each color is now set, enabled and
  disabled. The dots show on a slider with ten stops or fewer between its ends
  and are hidden on a finer one, whose track reads as continuous.
- **An `Item` row wraps at accessibility text sizes.** Above a 1.35 font
  scale a trailing value, badge or button that cannot sit beside the title
  moves under it, where it used to squeeze the title to a letter per line.
  Native only; rows at standard sizes are unchanged.
- **A narrow `Video` keeps its time on one line.** In a frame under 240 pt
  wide (a portrait clip capped by `maxHeight`) the custom bar drops the time
  label, which had no room beside the buttons and stacked on three lines; the
  scrubber still carries the position. Wider frames keep it, on one line.
- **A control disabled mid-press resets:** press-out always clears the press
  look, so a toggle that starts loading no longer stays scaled or dimmed.

## [0.44.0]

No app code has to change to upgrade from 0.43.0, but phone screens can look
different, which is why this is a minor version and not a patch: props that
iOS and Android used to drop now take effect there. After upgrading, look on
a phone at every `TextInput` that passes `style`, `focusedStyle`,
`leftElement`, `rightElement`, `clearable`, or `variant="underlined"` /
`variant="filled"` (an app that draws its own leading icon beside a `TextInput`
and also passes `leftElement` will now show two, and underlined/filled native
fields now draw their 2 pt bottom border matching web), at iPhone `TextInput`s
in a bundled Allo preset (which now render in Allo rather than falling back to
the iOS system font), at native `Button` rows (default `hitSlop` is now
vertical-only so adjacent buttons no longer overlap sideways), and at every
default-size `SegmentedControl` on iOS, whose selected pill is now the system's
own and no longer the accent. Every new prop and override field below is off by
default and changes nothing in an existing app until it is used.

### Added

- **`FontFamilyOverride.postScript` on `setFonts` and `resolvePostScriptFont` (`constants`).**
  Optional per-weight OpenType PostScript name map (`postScript?: Partial<Record<FontFamilyWeight, string>>`)
  beside `italic` on each `setFonts` family group, read only by iOS native
  `TextInput` (SwiftUI `Font.custom` resolves by PostScript name, not an
  `expo-font` alias). Android, web, `StyledText`, and every other component
  ignore it, and an explicit `style={{ fontFamily }}` on a field is still used
  as given. Optional and off by default: custom-font apps see no change until
  they add `postScript` to their `setFonts` call.
- **`minTouchTarget` prop on `Button` (and `IconButton`).**
  Opt-in boolean prop (default `false`) that reserves a real 44 pt
  (`spacing.touchTarget`) of height on the root `Pressable` — and 44 pt of
  width on icon-only buttons unless `fullWidth` — centring the drawn 28, 32, or
  40 pt surface inside with no negative margins so small buttons stay tappable
  in tight rows under React Native Fabric. Suppresses default native `hitSlop`
  and the default web `WebHitTarget` extender when enabled so the two do not
  stack; `asChild` triggers still forward and anchor to the 44 pt root box.
  Off by default: changes nothing in an existing app until `minTouchTarget` is
  passed.

### Fixed

- **iOS `TextInput` renders bundled Allo presets in Allo instead of the system font.**
  `sansPresetFamilies` now carries the verified OpenType PostScript names
  (`AlloSharp-*`, `AlloFriendly-*`, `AlloRound-*`) for every font the package
  bundles, and iOS `NativeTextInput` resolves through `resolvePostScriptFont`
  so iPhone fields match surrounding Allo text automatically while Android,
  web, and `StyledText` keep their existing font names. Apps with their own
  fonts can add `postScript` to `setFonts` to fix every iOS field in one place;
  without it, nothing changes for custom-font apps.
- **`TextInput` `variant="underlined"` and `variant="filled"` draw their 2 pt bottom border on iOS and Android.**
  `NativeTextInput` previously set `borderWidth: variant === "outline" ? 1 : 0`
  without `borderBottomWidth`, leaving `underlined` and `filled` fields
  borderless on phones while web drew `borderBottomWidth: 2`. Native now sets
  `borderBottomWidth: 2` on both variants (using `borderColor`, with error
  `destructive` colour still winning), matching web. No app code has to change.
- **Native `Button` default `hitSlop` extends vertically only.**
  `Button` previously passed `verticalSlopFor(height)` as a single number to
  the native `Pressable`, expanding the hit zone sideways by 2–8 pt and causing
  adjacent buttons in an 8 pt gap row to overlap (whereas web already extended
  vertically only). Native `Button` now passes `{ top: slop, bottom: slop,
  left: 0, right: 0 }`; `IconButton` keeps its four-sided slop when
  `minTouchTarget` is off, and caller `hitSlop` props still win. No app code
  has to change.
- **`Checkbox` pins its inner surface with `stateSurfaceProps()` on Android.**
  `Checkbox` toggled `opacity` between `1` and `0.5` on its plain rounded box
  `View` when `disabled` changed without `collapsable={false}` on Android,
  risking the Android Fabric view re-parenting crash. It now spreads
  `stateSurfaceProps()` on that `View`, matching `Button`, `TextInput`,
  `InputOTP`, `Slider`, and `Switch`. No app code has to change.
- **`TextInput` renders `leftElement`, `rightElement`, and `clearable` on iOS and Android.**
  Native `TextInput` previously destructured and discarded all three slot props,
  so fields with a leading icon, trailing element, or clear button drew without
  them on phones. They now render as sibling RN views inside the rounded surface
  beside the flexed native host so text never runs under them (controlled and
  uncontrolled `clearable` both work; only the automatic error icon stays
  web-only). No app code has to change; apps that wrapped `TextInput` in a
  local outlined row just to draw `leftElement` or `rightElement` can remove
  that wrapper and pass the prop straight to `@mrmeg/expo-ui`'s `TextInput`.
- **`TextInput` Android placeholder now matches the typed text font.**
  `nativeTextField.android` previously passed only `color` and `textAlign` to
  the Compose placeholder `Text`, so Android placeholders always drew in Roboto
  at the system size regardless of `setFonts` or `textStyle`. The placeholder
  now inherits `textStyle`'s `fontFamily`, `fontSize`, `fontWeight`,
  `lineHeight`, `letterSpacing`, and resolved `textAlign` while keeping
  `placeholderTextColor`. No app code has to change.
- **`TextInput` honours `style` and `focusedStyle` on iOS and Android.**
  Native `TextInput` previously dropped `style` and `focusedStyle`, causing
  `minHeight`-sized multiline fields to collapse to one line and
  `style={{ textAlign: "center" }}` fields to render left-aligned. Native now
  maps typography (`color`, `fontSize`, `fontFamily`, `fontWeight`,
  `lineHeight`, `letterSpacing`, `textAlign`), sizing/layout (`minHeight`,
  `height`, `maxHeight`, `width`, `minWidth`, `maxWidth`, `margin*`,
  `alignSelf`, `flex*`), numeric padding (`padding*`), and surface properties
  (`backgroundColor`, `border*`, `opacity`, with error `borderColor` and
  disabled `opacity` still winning). Positive `rows` / `numberOfLines` still
  win over `style.minHeight` and `style.height` on multiline fields, and the
  `textAlign` prop still wins over `style.textAlign`; the prop JSDoc and README
  list the honoured and ignored keys, along with iOS SwiftUI's PostScript-name
  requirement for `fontFamily`. No app code has to change; apps that passed
  `rows` or the `textAlign` prop solely to work around native dropping `style`
  can keep those props or return to `style`.
- **Native `Collapsible` (`useCollapse.native`) tracks late and dynamic height changes.**
  An initially-open native section previously dropped every `onLayout` event
  after the first while it was still in flow, so an Android Compose `TextInput`
  that measured a frame later left the last field clipped. Open sections now
  keep tracking content height changes both during initial mount and after
  settling (such as a validation error line appearing or clearing) without
  re-running the open animation, while closed `forceMount` sections stay at
  height 0 and a close that starts before the 2-frame settle moves out of flow
  immediately. No app code has to change; apps that bypassed
  `CollapsibleContent` on Android to avoid clipping open forms can render
  `CollapsibleContent` on Android again.
- **iOS default-size `SegmentedControl` no longer draws the system label over a custom tint.**
  `nativeSegmentedControl` previously forwarded `tintColor` to `@expo/ui`'s
  SwiftUI segmented `Picker`, which tinted `UISegmentedControl.selectedSegmentTintColor`
  without setting `titleTextAttributes`. UIKit then drew its fixed system label
  (`#000000` light, `#FFFFFF` dark) over the accent fill — dropping contrast to
  1.86:1 in dark mode (`#FFFFFF` on `#2dd4bf`), 3.84:1 in light more-contrast
  (`#000000` on `#0F766E`), and dark-on-dark on dark brand accents. iOS now
  omits `tintColor` on `size="md"` so UIKit pairs its own system pill and label
  in both appearances (matching the documented iOS behaviour); Android `md`,
  native `size="lg"`, and web remain >= 4.5:1 across every shipped look and
  scheme. No app code has to change; apps that switched to `size="lg"` solely
  to avoid unreadable iOS `size="md"` labels can return to `size="md"` unless
  they also want the 44 pt touch target or themed pill.
- **`StatCard` separates `unit` from `value` on the shared baseline and wraps on narrow cards.**
  `StatCard` previously placed `unit` 2 px from `value` with a hard-coded
  `marginBottom: 2` and no wrapping, producing cramped text like `"14to ship"`
  on both native and web. The value/unit row now uses `alignItems: "baseline"`,
  `columnGap: spacing.sm` (8 px), and `flexWrap: "wrap"`, so the unit sits one
  word space from the value in every look and wraps cleanly underneath on
  narrow cards. No app code has to change.

## [0.43.0]

No app code has to change to upgrade from 0.42. Two defaults changed what an
app shows, and each has a prop to keep the old look: an `ItemMedia` or
`EmptyState` icon loses its muted tile (pass `tile`), and a
`useStaggeredEntrance` call that omits `type` fades without sliding (pass
`type: "fadeSlideUp"`).

### Added

- **`ScreenChromeContext`, `useScreenChrome`, `useScreenScrollHandler`** (`state`)
  and `headerInset` on `Screen`: lets a stack navigator with an overlaying
  transparent or auto-hiding header supply its height and scroll callback to
  every `Screen` and `FlatList` screen. `Screen` clears the header automatically
  when `"top"` is not in `edges` (subtracting `insets.top` on iOS scroll views
  that use `contentInsetAdjustmentBehavior="automatic"`) and reports vertical
  scroll metrics on `Screen scroll`; pass `headerInset="none"` when an inner
  `FlatList` applies the inset on its own content container.

### Changed

- **`ItemMedia` and `EmptyState` draw a bare icon by default.** The muted
  rounded square behind the glyph is now opt-in with a new `tile` prop on
  each; pass `tile` to keep the old look. The slot keeps its size, so a row's
  title and its separator inset do not move, and a `style` background passed to
  `ItemMedia` still wins. `UploadQueue`'s file-kind thumbnail passes `tile`, so
  it is unchanged. Give a row or empty state an icon only when it adds
  information.
- **`useStaggeredEntrance` defaults to `type: "fade"`** (was `"fadeSlideUp"`).
  A call that omits `type` now fades in place; pass `{ type: "fadeSlideUp" }`
  for the old slide. `AnimatedView` already defaulted to `"fade"`. The JSDoc
  example that called the hook inside `.map` (a rules-of-hooks violation) is
  gone: the hook is for one earned moment per screen, not for staggering rows.
- **`StatCard`'s label is one `EyebrowText`** under every `eyebrow` treatment;
  the duplicated inline uppercase branch is removed. Sentence case is
  unchanged. Under `eyebrow: "uppercase"` (the Classic look) the label is now
  semibold like every other eyebrow, where it was regular weight.
- **Docs.** `LLM_USAGE.md`, `llms.txt` and the README gain "Make the
  decisions": the neutral defaults are a placeholder, so an app sets a brand
  `accent`/`primary` (`setColors`), a deliberate radius per slot (`setShape`)
  and one distinctive move, writes sentence-case copy with no em dashes or hype
  words, and keeps motion static apart from one earned moment per screen. The
  `SectionHeader` and `StatCard` examples are real app content (no eyebrow, no
  invented delta); `AmbientGlow` is documented as light behind real media, with
  theme colors; the `glow` shadow is out of the recommended list and not for
  CTAs; the README `setShape`, `Item` and `Drawer` examples drop the pills,
  duplicate badge and placeholder logo; `EmptyState bordered` is never inside a
  `Card` or `ItemGroup`.
- **Dark-mode control contrast.** The unchecked `Switch` under the default
  `switchTrack: "primary"` treatment drew a near-black thumb on a dim track;
  its thumb is now `textDim` and the unchecked track is 16% white with a 24%
  border (both treatments). The selected segment of `ThemeSelector`,
  `SegmentedControl`'s `"surface"` pill and the `pill` `Tabs` trigger used
  `background`, darker than their `muted` track in dark; they now fill with
  `borderStrong`, one step lighter. `Slider`'s dark unfilled track is 16% white
  (was 10%). Light mode is unchanged.

## [0.42.0]

No app code has to change to upgrade from 0.41.

### Added

- **Filter chips: `ToggleGroup variant="chip"`.** A row of separate chips that
  wraps onto more lines, each with the look's control radius (the `button`
  shape slot). `type="single"` is a radio group and `type="multiple"` a set of
  toggles. `ToggleGroupItem` takes `count`, drawn after the label in tabular
  figures.
- **`Badge variant="tinted"` with `tone`** (`success`, `warning`, `info`,
  `destructive`, `neutral`): a soft fill of the tone with text in the tone,
  adjusted until it reads at 4.5:1 or better in every look, scheme and
  contrast level, brand colors included when given as hex or `rgb()`. New
  type: `BadgeTone`.
- **`LookScope` and `useLookScope`** (`state`): render a subtree in one look,
  `refinedLook` unless `look` is passed, whatever the app applied. Outside the
  scope the app's look holds. Put a `ThemeColorScope` inside it for the
  subtree's colors.
- **`@mrmeg/expo-ui/jest-setup`**: list it in Jest's `setupFiles` to load the
  kit under jest-expo. It stubs Reanimated (the stub the README used to give),
  AsyncStorage and `react-native-keyboard-controller`. An app that copied the
  stub into its own setup can replace it with the one line.
- **`testID` and accessibility props on `Card`**, static and pressable, on its
  root (`accessibilityLabel`, `accessibilityHint`, `accessibilityRole`,
  `accessibilityState`, `aria-*`, `accessible`). A pressable card keeps the
  `button` role unless given another and merges `disabled` into
  `accessibilityState`. `SectionHeader`, `Badge` and `Avatar` take `testID`
  too.
- **`screenBackdrop` on `UIProvider` and `backdrop` on `Screen`**: render an
  optional full-bleed backdrop (such as an `AmbientGlow` wrapper) behind every
  `Screen` in the subtree without clipping it to `maxWidth` content columns on
  web document scrolling; individual screens can override or pass `backdrop={null}`.

### Changed

- **`AmbientGlow` uses a larger, subtler ambient blur.** Widened all three
  radial sources (`125%–145% × 76%–94%`, kept inside the box's bottom edge so
  there is no seam), lowered peak alphas, and switched to a four-stop
  Gaussian-like falloff tapering to `0` at `100%` so the backdrop washes softly
  across the upper screen instead of drawing tight, focused orbs.

### Fixed

- **`expo-blur` and `expo-glass-effect` are optional in fact.**
  `components/Glass` imported both at load on iOS and Android, so an app
  without them could not import it. They now load when a `Glass` first draws,
  and without them `Glass` draws its translucent `solid` fill.
- **Importing `hooks` calls nothing in Reanimated.** `useCollapse` built its
  easing curve at import; it builds it on first use, so a test with a
  stricter Reanimated mock can import the kit.

## [0.41.0]

### Added

- **`Glass`, `GlassScene`, `GlassBackdrop` and `AmbientGlow`**
  (`@mrmeg/expo-ui/components/Glass`): translucent material for chrome that
  floats over moving content, and the ambient light behind a screen. Every
  platform draws the same tint, edge, top light and shadow from
  `glassMaterials` / `glassEdges` (`thin`, `regular`, `thick`). Blur comes from
  web `backdrop-filter`, iOS `expo-blur`, and Android 12+ `expo-blur` blurring
  the scene's `GlassBackdrop`. `variant="control"` is Liquid Glass on iOS 26.
  Where nothing can be blurred (Android 11 and older, glass inside its own
  backdrop on Android, Reduce Transparency, `blur={false}`) the tint is drawn
  at the material's higher `solid` alpha. `resolveGlassRender` holds the rules.
  New optional peers: `expo-blur`, `expo-glass-effect`.
- **`lumenLook` and the `chrome` treatment** (`"solid"` default, `"glass"`).
  Lumen is Refined with `chrome: "glass"`; the kit's components ignore the
  treatment, and a host app's navigation reads it (`useTreatment("chrome")`)
  to draw its tab bar, top bar and headers as `Glass` over an `AmbientGlow`.
- **`trash` is a built-in icon**, so `Icon name="trash"` draws without the app
  registering it. An app that registers its own `trash` (from `client/icons.json`)
  keeps drawing that glyph: `registerIcons` overrides a builtin of the same name.
- **Web document scrolling, opt-in: `<UIProvider webDocumentScroll>`.** The
  browser scrolls the page instead of a `ScrollView` per screen, so mobile
  browsers collapse their toolbars. It adds one head stylesheet
  (`getWebDocumentScrollCss()`); `Screen scroll` renders a page the document
  scrolls; `Dialog`, `AlertDialog`, the overlay `Drawer`, `MediaViewer` and
  notifications stay on the viewport (`position: fixed`), and the `Drawer` and
  `MediaViewer` lock the page while open. The overlay `Drawer`'s fixed layer
  is its dim, faded as a whole with the panel, so Safari on iPhone tints
  its bar areas to match, as it does for `Dialog`. The lock writes only `<html>` (and
  keeps body `overflow: visible` under it, so sticky bars stay put under a
  Radix dialog on top), so it stacks with `@expo/ui`'s BottomSheet lock and
  Radix's in any order without either restoring the other's styles; with
  classic scrollbars, closing whichever opened first while the other stays
  open widens the page by the scrollbar's width until the other closes. The
  content of `Dialog`, `AlertDialog`, `Drawer`, `BottomSheet` and `Popover` is
  not the page: a `Screen scroll` inside keeps its own `ScrollView`
  (`WebDocumentScrollOff`, which an app's own overlays can use too). New
  exports: `useWebDocumentScroll`, `useWebDocumentScrollPage`,
  `WebDocumentScrollOff` and `WebDocumentScrollContext` (`state`);
  `webFixedFill`, `lockWebDocumentScroll`, `useWebDocumentScrollLock`,
  `webDocumentScrollPageDataSet` and `WEB_DOCUMENT_SCROLL_PAGE_ATTRIBUTE`
  (`lib`). Off by default: nothing changes until an app opts in, and native
  ignores it. Opted in, the floor is Safari and iOS 16.
- **`Screen` takes `scrollComponent`**, the scroller `scroll` renders when it
  is not `ScrollView` (`KeyboardAwareScrollView`, `Animated.ScrollView`). It
  gets the same props.

### Changed

- **`MediaTile` and `MediaSelectionBar` draw `trash` for delete by default**,
  was `x`. A `deleteIcon` you pass is unchanged; pass `deleteIcon="x"` to keep
  the old glyph.

### Fixed

- **`dist/design-system.json` lists `ErrorBoundary`.** The manifest's
  extractor skipped exported classes, so the one class component in the
  barrel was missing from `components`.
- **`SegmentedControl`'s JSDoc gives the Android height** of the native `md`
  control (the 40 dp Material 3 segmented button) next to iOS's 32 pt.

## [0.40.0]

### Breaking

- **`react-native-reanimated` is a required peer** (`>=4.3.0 <5.0.0`, like
  `react-native-keyboard-controller`, which already requires it, so native
  apps have it installed). The package imports it only from `.native` files:
  native transitions run on Reanimated 4 (CSS transitions for opacity and
  transform, shared values for height, both on the UI thread), and web runs on
  plain CSS through react-native-web, with no animation library in the web
  bundle. `react-native-worklets` is not a peer; Reanimated 4 brings it.
- **Jest suites that import the package need a Reanimated stub.** The
  barrels now reach Reanimated on native, and Reanimated 4.7 throws on import
  under Jest, its own `react-native-reanimated/mock` included. Stub the module
  in the test setup (see the README's Motion section).

### Added

- **`MotionView`** (`@mrmeg/expo-ui/lib`), with `MotionStyle`,
  `MotionViewProps` and `NativeAnimatedStyle`: a `View` whose `transition*`
  styles (`transitionProperty` of `opacity`, `transform`, or `height` on web;
  `"200ms"` durations; CSS keyword timing functions) animate on every
  platform. `onTransitionEnd` fires for the view's own transitions only, not a
  descendant's.
- **`usePresence(present, exitMs)`** (`@mrmeg/expo-ui/hooks`) returns
  `{ mounted, shown, onTransitionEnd }`: style on `shown`, render while
  `mounted`. It unmounts on the view's own transition end, or `exitMs + 100`
  ms after `present` turns false when no end event arrives; `exitMs <= 0`, or
  a close before the enter transition has moved (within two frames of
  `shown` turning true), unmounts at once. A subtree present on the first render
  starts shown, so server markup is in its final state.
- **`useCollapse(open, ms, { keepMounted })`** (`@mrmeg/expo-ui/hooks`, and
  `@mrmeg/expo-ui/hooks/useCollapse`, whose `react-native` export condition
  picks the native file) returns `{ mounted, clipStyle, contentStyle,
  onContentLayout, onClipTransitionEnd }` for an outer clipping `MotionView`
  and an inner content `View`. Web stages a CSS `height` transition; native
  computes the height from Reanimated shared values on the UI thread.
- **`easings`** (`@mrmeg/expo-ui/constants`): `enter: "ease-out"`,
  `exit: "ease-in"`, `move: "ease-in-out"`. An exit runs one `durations` step
  shorter than its enter.

### Changed

- **Overlays animate out instead of vanishing.** `Dialog` and `AlertDialog`
  fade the backdrop and scale the card from 0.96; `Popover`, `DropdownMenu`
  (content and sub-content) and `Select` fade and scale from 0.98; `Tooltip`
  fades. Enter is `durations.normal` with `easings.enter` (`Tooltip`:
  `durations.fast`); exit is `durations.fast` with `easings.exit` (`Tooltip`:
  `durations.instant`). Content stays mounted until its own transition has
  ended and takes no touches while it closes. `Select` keeps an instant exit
  on web, where its primitive cannot keep content mounted; it animates out on
  native.
- **`Accordion` and `Collapsible` content animates its height** open and
  closed (`durations.normal`, `ease-in-out`), and an item swap keeps the total
  height level. Closed content still unmounts once the close has run; an item
  open on the first render does not animate, and server markup has it at full
  height. The first open of an item can join the curve with a step of a few
  px while its content is measured.
- **`forceMount` on `CollapsibleContent` and `AccordionContent`** keeps the
  content mounted while closed, clipped to height 0 and hidden from assistive
  tech. Before, force-mounted content stayed visible.
- **`Collapsible` owns its open state** (controlled with `open`, or
  uncontrolled from `defaultOpen`, as before) and reports changes through
  `onOpenChange`; `CollapsibleContent` must be inside the package's
  `Collapsible`.

### Fixed

- The drawn `SegmentedControl` (web and native `size="lg"`) retargets its
  sliding pill from its current position when another segment is pressed, and
  its intrinsic row sizer leaves rounding slack so Android does not ellipsize
  the widest segment label. The `Switch` thumb also follows its latest value
  with a transform transition. Both honor reduced motion.

- **Reduced motion.** `Drawer` opens, closes and settles a swipe without
  motion, and its rail width does not transition; `Toggle` and `ToggleGroup`
  drop their web `transition`; `Video`'s fullscreen modal does not fade.
  Overlays and collapsible content skip their transitions too.
- **Entrance animations no longer hide server-rendered content**
  ([#224](https://github.com/mrmeg/expo-template/issues/224)).
  `useStaggeredEntrance` starts and stays at its final state when the tree
  was not yet hydrated (the server render and the hydration pass), so server
  markup no longer ships `opacity: 0`. Views that mount after hydration, and
  all native views, animate as before.

### Upgrading

Run `bun add @mrmeg/expo-ui@^0.40.0`, and on native make sure
`react-native-reanimated` is installed at the version your Expo SDK pins
(`npx expo install react-native-reanimated react-native-worklets`: 4.3.1 on
SDK 56, 4.5.1 on SDK 57, 4.7.1 on SDK 58).

- **Babel.** `hooks/useCollapse.native` is the package's one file with
  worklets. babel-preset-expo adds the worklets plugin when
  `react-native-worklets` is installed and runs it on `node_modules`; an app
  with its own Babel config must keep that plugin, or the hook throws when an
  accordion opens.
- **Static feature flags (recommended).** Add to the app's `package.json`,
  then rebuild the native projects (`pod install`, Gradle); nothing changes on
  web:

  ```json
  "reanimated": {
    "staticFeatureFlags": {
      "DISABLE_COMMIT_PAUSING_MECHANISM": true,
      "ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS": true,
      "IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS": true
    }
  }
  ```

  Without them a re-render that lands mid-animation (a tap's own `onPressOut`)
  can freeze a transition for a frame and then jump. They were tested
  together on Reanimated 4.7.1 only: on SDK 56 or 57, check the names exist in
  `node_modules/react-native-reanimated/src/featureFlags/staticFlags.json`
  first.
- **Reanimated before 4.6** (SDK 56 and 57) has no `onCSSTransitionEnd`, so an
  overlay unmounts on the fallback, 100 ms after its exit duration.

## [0.39.0]

### Changed

- **Allo replaces Geist as the default sans.** [Allo](https://github.com/joshpuckett/allo)
  (Josh Puckett, SIL Open Font License 1.1, version 1.0.1) is one variable font
  with weight, roundness and optical-size axes. The package bundles three cuts
  of it, each its own family with optical size pinned at 14: **Allo Sharp**
  (roundness 0, the default, preset `"allo"`), **Allo Friendly** (roundness 50,
  `"allo-friendly"`) and **Allo Round** (roundness 100, `"allo-round"`). Every
  app on the package shares one typeface, and roundness is the dial an app or a
  look turns.
- **Family names.** Web renders `"Allo Sharp"` (one family, numeric weight 400
  to 700); native registers `AlloSharp_400Regular`, `AlloSharp_500Medium`,
  `AlloSharp_600SemiBold` and `AlloSharp_700Bold`. `light` still maps to the
  regular file, and italic is still synthesized (the cuts are upright only).
- **Native files ship inside the package.** `useResources()` registers the four
  Allo Sharp files from `dist/fonts/allo/native/`, as it registered Geist.
- **Web loads the package's own stylesheet.** When the document has no element
  with the preset's id, `useResources()` injects the cut's CSS from jsDelivr
  (`getAlloStylesheetUrl`, `font-display: swap`) instead of a Google Fonts
  stylesheet. A production web app should self-host (see Upgrading).
- **Text measures differently.** Text widths change slightly against Geist, so
  re-check tight single-line layouts. Allo's contextual
  alternates are on by default in browsers and native text, so a typed `->`
  renders as an arrow. It covers Latin scripts, Vietnamese included; Cyrillic,
  Greek and other scripts fall back to the system face.
- The sharp Latin web file is 41 KB (Geist's was 29 KB, Inter's is 48 KB).
- **`MediaViewer` hides its top bar on a video page.** The bar now follows the
  video's custom controls: both fade 3 s into playback, a tap on the video
  hides or shows both, and a pause or the end brings them back. Before, the
  bar stayed for as long as a video page was shown. With
  `videoControls="native"` it still stays.
- **A tap on a `Video` with `controls="custom"` hides the controls** when they
  are up, playing or paused, and shows them when they are not. Before, a tap
  only showed them. Under a mouse pointer they stay up while it hovers.

### Added

- **`SansPreset`** gains `"allo"`, `"allo-friendly"` and `"allo-round"`; it is
  now `"allo" | "allo-friendly" | "allo-round" | "geist" | "inter"`. A `Look`
  picks a cut with `sans: "allo-friendly"`, and `loadSansPreset(preset, fonts)`
  switches at runtime.
- **`@mrmeg/expo-ui/fonts/allo-friendly` and `@mrmeg/expo-ui/fonts/allo-round`**
  export `alloFriendlyFonts` and `alloRoundFonts`, the native files of the
  softer cuts. They are separate entries, so an app on the default never
  bundles them: `useResources({ sans: "allo-round", sansFonts: alloRoundFonts })`.
- **From `@mrmeg/expo-ui/constants`:** `defaultSansPreset`, `sansPresetFamilies`
  (web stack and native names per preset), `sansStylesheetIds` (the element id
  per preset, `mrmeg-expo-ui-allo` and so on), `alloWebFonts`,
  `alloUnicodeRanges`, `getAlloFontFaceCss(preset?, { baseUrl?, display? })`
  (the `@font-face` rules for self-hosting one cut), `getAlloStylesheetUrl` and
  `ALLO_WEB_FONTS_VERSION`. `interFamilies` is unchanged (it equals
  `sansPresetFamilies.inter`).
- **`Video` `onControlsVisibilityChange(visible)`** (`controls="custom"`):
  reports the custom controls fading in and out, starting with the first
  state, so a host can show and hide its own bar with them.
- `dist/fonts/allo/` holds the cuts (`native/*.ttf`, `web/*.woff2`,
  `web/*.css` and `web/ranges.json`) and `OFL.txt`.

### Removed

- **`@expo-google-fonts/geist` is no longer a dependency**, so it no longer
  arrives transitively. `"geist"` stays a preset the app loads itself.
- **`Geist_*` families are no longer registered by default.** A raw
  `fontFamily: "Geist_500Medium"` in app code now names an unloaded font; use
  `StyledText` or `useFontStyle`.

### Upgrading

Run `bun add @mrmeg/expo-ui@^0.39.0`, then re-check screenshots: the default
face changes on every platform.

- **Web, self-hosted fonts.** A `<style id="mrmeg-expo-ui-geist">` block no
  longer stops an injection: the package now looks for `mrmeg-expo-ui-allo`, so
  until the block is swapped the app loads the Allo CSS from jsDelivr on top.
  Copy `allo-sharp-latin.woff2` and `allo-sharp-ext.woff2` from
  `node_modules/@mrmeg/expo-ui/dist/fonts/allo/web/` into `public/fonts/allo/`,
  then in `+html.tsx` preload the Latin file and render the rules under the
  preset's id:

  ```tsx
  import { getAlloFontFaceCss, sansStylesheetIds } from "@mrmeg/expo-ui/constants";

  <link rel="preload" href="/fonts/allo/allo-sharp-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
  <style id={sansStylesheetIds.allo}>{getAlloFontFaceCss("allo")}</style>
  ```

  Delete the old Geist files and block, and drop `@fontsource-variable/geist`
  if it was only there for them.
- **Raw family names.** Replace any `"Geist_…"` or `"Geist"` literal with
  `StyledText` / `useFontStyle`.
- **A softer cut.** Import its native map and pass it with the preset:
  `useResources({ sans: "allo-friendly", sansFonts: alloFriendlyFonts })`, or
  set `sans` on a look. Web loads the cut's stylesheet on demand, or self-host
  it as above with `getAlloFontFaceCss("allo-friendly")` under
  `sansStylesheetIds["allo-friendly"]` (pass `display: "swap"` for a cut
  switched to at runtime). Navigation fonts are fixed when the module loads, so
  they stay on Allo Sharp; build them from `sansPresetFamilies[preset]` if you
  need the cut there.
- **Stay on Geist.** Add `@expo-google-fonts/geist` to the app and pass its
  four weights (per-weight imports, `@expo-google-fonts/geist/400Regular` and
  so on): `useResources({ sans: "geist", sansFonts: { Geist_400Regular,
  Geist_500Medium, Geist_600SemiBold, Geist_700Bold } })`. On web keep the
  `<style id="mrmeg-expo-ui-geist">` block or let the Google Fonts stylesheet
  load. Allo Sharp still loads alongside it (native files, and on web its
  stylesheet unless the document has a `mrmeg-expo-ui-allo` element), and
  navigation fonts stay on Allo Sharp unless you build them from
  `sansPresetFamilies.geist`.

## [0.38.0]

### Changed

- **`Notification` is redrawn from the kit's own parts.** One compact row
  (46 pt for a single line, down from 70) on the overlay surface `Popover` and
  `Dialog` use: `popover` on a `border` hairline in both schemes, at the app's
  card radius (`setShape({ card })`). Dark mode no longer paints the package's
  own zinc greys, so an app's `setColors` re-themes the toast. The tinted icon
  tile is gone: a plain 20 pt status icon sits on the title's line, colored for
  `error`, `success` and `warning` and neutral for `info` and loading. The title
  is the `label` role and wraps to two lines, the message is `caption` and wraps
  to three, and the action is a `secondary` `sm` `Button`. `top` and `bottom`
  share one shape.
- **A notification with only `messages` shows the first as its title.**
  `notify({ type: "success", messages: ["Profile updated"] })` used to read
  "Success" over "Profile updated". The generic title (`notification.success`
  and the rest) now appears only when there is neither a title nor a message.
- **The close button shows only where nothing else dismisses the toast**: on a
  persistent one (`duration: 0`, `notify.loading`) and on web. Its label is
  "Dismiss" (`notification.dismiss`), was "Dismiss notification".

### Added

- **Swipe to dismiss on iOS and Android**: drag a toast toward its own edge (up
  for `top`, down for `bottom`). The auto-dismiss timer pauses during the drag
  and restarts if the toast is let go.
- **Screen readers**: an `error` is `role="alert"` and interrupts; every other
  type is `role="status"` and waits. VoiceOver, which has no live regions, is
  told about each notification as it appears.

### Fixed

- **`AvatarGroup` no longer clips initials.** Stacked avatars overlap by 20% of
  their width, was 30%, which hid the first letter of every avatar after the
  first.

## [0.37.0]

### Breaking

- **Twenty-one icon names changed with the move from Lucide 1.66 to 1.72.** Two are
  builtins the package's own components draw, so they are no longer `IconName`s
  without a manifest entry: `circle-alert` → `circle-exclamation-point` and
  `triangle-alert` → `triangle-exclamation-point`. A manifest listing an old name
  now fails `expo-ui-icons generate` and `--check`, and the error names the
  replacement. Rename them in the manifest and in code; `eslint --fix` with
  `@mrmeg/eslint-plugin-expo-ui` rewrites the `name` / `icon` attributes. The rest:
  `badge-alert` → `badge-exclamation-point`, `battery-warning` →
  `battery-exclamation-point`, `book-alert` → `book-exclamation-point`,
  `clock-alert` → `clock-exclamation-point`, `cloud-alert` →
  `cloud-exclamation-point`, `mail-warning` → `mail-exclamation-point`,
  `message-circle-warning` → `message-circle-exclamation-point`,
  `message-square-warning` → `message-square-exclamation-point`,
  `octagon-alert` → `octagon-exclamation-point`, `search-alert` →
  `search-exclamation-point`, `shield-alert` → `shield-exclamation-point`,
  `circle-arrow-out-<dir>` → `circle-arrow-<dir>-exit` and
  `square-arrow-out-<dir>` → `square-arrow-<dir>-exit` (`<dir>` is `down-left`,
  `down-right`, `up-left`, `up-right`).

### Changed

- Twelve icons are redrawn under the same name: the six question-mark icons
  (`circle-question-mark`, `badge-question-mark`, `file-question-mark`,
  `mail-question-mark`, `message-circle-question-mark`, `shield-question-mark`),
  `chef-hat`, `route`, `circle-letter-j`, `square-letter-j`,
  `square-arrow-right-enter` and `square-arrow-right-exit`. Regenerate
  (`bunx expo-ui-icons`, and `bunx expo-ui-icons tabs` for tab icons) to pick them up.
- The snapshot holds 2052 icons (37 new) and 304 aliases.

## [0.36.0]

### Added

- **Contrast setting: `standard` or `more`, layered on light/dark.** It is not a
  new value of the theme preference. The preference is `ContrastPreference`
  (`"system"` by default, `"standard"`, `"more"`); `ResolvedContrast` is what it
  resolves to. `useThemeStore` gains `userContrast`, `systemContrast`,
  `setContrast(pref)` and `setSystemContrast`, persisted under
  `CONTRAST_STORAGE_KEY` (`"user-contrast-preference"`; `localStorage` on web,
  `AsyncStorage` on native) and restored by `loadTheme()`.
  `resolveContrastPreference(user, system)` resolves it. `useTheme()` and
  `useStyles()` return `contrast` (resolved), `currentContrast` (the preference)
  and `setContrast`.
- **OS following, in the same shared listener as the color scheme** (one hold from
  `startSystemThemeListener` / `syncThemeFromEnvironment` covers both): web reads
  `prefers-contrast: more`; iOS reads Increase Contrast
  (`AccessibilityInfo.isDarkerSystemColorsEnabled`, `darkerSystemColorsChanged`);
  Android reads high text contrast (`isHighTextContrastEnabled`,
  `highTextContrastChanged`). Native reads are async and guarded: a missing function
  or a rejected read leaves the level at `"standard"`. `systemContrast` boots as
  `"standard"` so a web first render matches the server markup.
- **Overrides for `more`.** `contrastColorOverrides` lists them; every other token
  inherits the normal scheme. Light: `accent` `#0F766E` (white on it is 5.5:1),
  `warning` `#B45309` (5.0:1 on white), `ring` `#171717`. Dark:
  `destructiveForeground` `#171717` (4.5:1+ on `destructive`), `ring` `#D4D4D4`.
  The ring values let the default soft halo (3px at 50%) clear 3:1 as drawn:
  3.4:1 in light, 3.9:1 in dark.
  `rawMoreContrastColors` is the literal table (`rawThemeColors` plus the overrides).
  New palette entry `amber700` (`#B45309`).
- **`resolveRawColor(color, scheme, contrast = "standard")`.** The optional third
  argument maps a `var(--c-*)` to the contrast level's literal; existing calls are
  unchanged.
- **Web: `data-contrast`.** The package writes `<html data-contrast="standard|more">`
  next to `data-theme` (only when it changes), and `getThemeCssVariables()` appends
  contrast blocks after the base ones, keyed on `data-theme` + `data-contrast` with
  `prefers-color-scheme` / `prefers-contrast` fallbacks for the paint before any
  script runs. Each block names its scheme, because `html[data-theme="dark"]` and
  `html[data-contrast="more"]` have equal specificity and a bare contrast selector
  would leak light values into dark. A token you override in
  `getThemeCssVariables(overrides)` is left out of the contrast blocks.

### Changed

- **Apps with their own `+html.tsx` boot script** should stamp `data-contrast` too,
  or the first frame paints at standard contrast until the package takes over
  after hydration. Add this to the same `try` as the `data-theme` stamp:

  ```js
  var c = localStorage.getItem("user-contrast-preference");
  root.dataset.contrast =
    c === "more" || (c !== "standard" && matchMedia("(prefers-contrast:more)").matches)
      ? "more"
      : "standard";
  ```

- **App color overrides win.** Tokens the app sets through `setColors`,
  `ThemeColorScope` or a look (`applyLook(classicLook)` sets full palettes) keep the
  app's value under more contrast; the package overrides apply only to tokens the
  app leaves alone.
- On web both contrast levels share the same `theme` objects (CSS does the
  re-theming), so memoized styles do not churn when the level changes.

## [0.35.0]

### Changed

- **The Refined look is the new default.** Every built-in value moved; an app that
  calls nothing new gets the new look on upgrade.
  - **Type:** Geist replaces Inter as the sans face (`@expo-google-fonts/geist`
    replaces `@expo-google-fonts/inter` in `dependencies`; web loads the Geist Google
    Fonts stylesheet). The `eyebrow` role is sentence case, 13 medium, untracked.
  - **Color:** neutral greys replace zinc (light text `#0A0A0A`, primary `#171717`,
    border `#E5E5E5`; dark background `#0A0A0A`, card `#171717`, muted `#262626`,
    primary `#E5E5E5`, dim text `#A4A4A4`). Teal stays as `accent`, now used only for
    the selection dot and fills. Light `destructive` is `#DC2626` and light `success`
    is `#15803D`.
  - **Shape:** Button and inputs (TextInput, the Select trigger, InputOTP cells)
    default to radius 8 (`radiusSm`) instead of 10. Cards and dialogs stay at 14.
  - **Controls:** the drawn SegmentedControl (web, and `size="lg"`) marks the
    selection with a raised `background` segment, not a teal fill. Switch's on-track
    is `primary` on every platform, iOS included. The web focus ring is a soft 3px
    `ring` halo.
  - **Elevation:** the `subtle` shadow (default Button, Card) is a 1px light shadow,
    and there is none in dark, where the 1px `border` carries the edge. Overlay
    shadows are unchanged.

### Added

- **`link` color token** for link text (Button's `link` preset, "See all" actions):
  light `#0F766E` (5.5:1 on white), dark `#5EEAD4`. Floors are in the contrast test.
- **Looks:** `Look`, `applyLook(look)`, `refinedLook` (the defaults) and `classicLook`
  (the pre-0.35 look) from `@mrmeg/expo-ui/state`. A look bundles colors, fonts,
  shape, treatments and the sans/serif presets, and `applyLook` sets them through the
  existing setters.
- **Treatments:** `setTreatments` / `useTreatment` for `segmentedSelection`,
  `switchTrack`, `eyebrow`, `focusRing` and `elevation`
  (`TreatmentOverrides`, `defaultTreatments`).
- **Sans presets:** `useResources({ sans: "inter", sansFonts })` and
  `loadSansPreset(preset, nativeFonts?)`, which mirror the Newsreader serif preset.
  `interFamilies` exports the Inter family map.
- **`defaultShapeRadius` / `defaultButtonShadow`:** the package's corner radius per
  shape slot, exported next to `ShapeOverrides` so a look reference can show what a
  look changes without copying the numbers.

### Migrating: keep the old look

Call `applyLook(classicLook)` once at startup. Load Inter as well: on native, add
`@expo-google-fonts/inter` and pass its four weights as
`useResources({ sans: "inter", sansFonts: { Inter_400Regular, Inter_500Medium,
Inter_600SemiBold, Inter_700Bold } })`; on web, `sans: "inter"` loads the stylesheet.
For a first paint that matches on web, emit `getThemeCssVariables(classicLook.colors)`
in `+html.tsx`. Navigation fonts are fixed when the module loads, so they stay on
Geist; build them from `interFamilies` if you need Inter there.

## [0.34.0]

### Added

- **`expo-ui-agents` writes the package rules into an app's `AGENTS.md`.** A new bin
  next to `expo-ui-icons`: `bunx expo-ui-agents` inserts a marked section (between
  `<!-- @mrmeg/packages:start -->` and `<!-- @mrmeg/packages:end -->`) holding the
  installed version and the compact `llms.txt` of every installed `@mrmeg` package
  (`@mrmeg/expo-ui`, `@mrmeg/expo-media`, `@mrmeg/expo-purchases`,
  `@mrmeg/eslint-plugin-expo-ui`) plus the version-matched doc paths in `node_modules`,
  so an agent has the rules in context without deciding to read a doc. It reads
  `package.json` and each package's `package.json` and `llms.txt` by file path, and
  skips with a warning a package that is listed but not installed.
  - A first run inserts the section before `## Agent Workflow`, or appends it; a later
    run replaces the marked span in place. Bytes outside the markers never change, so
    a `convex-ai-start` block and the workflow section are left alone. `--file <path>`
    picks another file, and the file is created when absent.
  - The output is deterministic, so `bunx expo-ui-agents --check` (exit 1 when the
    section is missing or stale, nothing written) can run in CI after an install.
  - Rerun it after upgrading `@mrmeg/expo-ui` or any other `@mrmeg` package.

### Changed

- **Component rules moved out of `LLM_USAGE.md` into one doc per component family.**
  `LLM_USAGE.md` went from 70 KB to under 25 KB and keeps the cross-cutting rules:
  import paths, required app setup, theme and text rules, screen layout, the general
  selection rules, and a component index whose rows link to `docs/components/<Family>.md`.
  The `DismissKeyboard`, `BottomSheet`, `Dialog` and `Popover` setup notes, the
  per-component selection rules, the `Button` and `Notification` theme rules, the
  `ThemeSelector` and `StyledText` notes, the media components (`Image`, `Video`,
  `AudioPlayer`, `MediaViewer`, the shared primitives in `Media.md`, and the library
  pieces in `MediaLibrary.md`), and the minimal examples now live there. The complete
  flat settings screen is the Minimal Example in `docs/components/Item.md`.
- **`llms-full.md` is generated.** It is `LLM_USAGE.md` followed by every component
  doc, and replaces the old hand-written "Full Contract". Its unique Notifications
  content is in `docs/components/Notification.md`, and its per-component notes are in
  each family's doc. `docs/components/index.md` lists every family with its use-for
  and instead-of line. Read `llms.txt`, then `LLM_USAGE.md`, then only the component
  docs you use.
- The `docs` folder ships in the package tarball.

### Fixed

- `LLM_USAGE.md` listed 17 semantic color tokens; it now lists all 26 keys of
  `ThemeColors`, including the `*Foreground` pairs, `cardForeground`,
  `popoverForeground`, `text`, `textDim` and `overlay`.
- `SegmentedControl`: the selected label now picks the readable color for its pill. White on the light teal was 2.4:1. The default pill's label is dark in both schemes; `accentForeground` is no longer used here.
- `SegmentedControl`: the drawn control (web, and `size="lg"` on iOS and Android) no longer collapses to zero width beside a sibling in a row. It now takes one column per segment, each as wide as its widest label; a full-width parent still sets the width.
- `AvatarGroup`: the `+N` tile sits on `muted` with `mutedForeground`, not white on the teal accent.
- `MaxWidthContainer`: `maxWidth` now applies. `preset` defaulted to `2xl`, which always overrode it. `preset` still wins when both are set, and the width still caps at `2xl` with neither.

## [0.33.0]

### Breaking

- **Nine icon names changed with the move from Lucide 1.61 to 1.66.** A manifest
  listing an old name now fails `expo-ui-icons generate` and `--check`, and the error
  names the replacement. Rename them in the manifest and in code:
  `archive-restore` → `archive-arrow-up`, `bold` → `letter-b`, `heading` → `letter-h`,
  `copyright` → `circle-letter-c`, `circle-parking` → `circle-letter-p`,
  `circle-parking-off` → `circle-letter-p-off`, `square-m` → `square-letter-m`,
  `square-parking` → `square-letter-p`, `square-parking-off` → `square-letter-p-off`.

### Changed

- Eleven currency icons (`dollar-sign`, `pound-sterling`, `indian-rupee` and others)
  have new glyph data under the same names.
- Run `bun run icons` after upgrading, even with none of the renamed icons: the
  generated file records the Lucide version, so `expo-ui-icons generate --check`
  reports it as stale until then.

- **Overlay engines load on first use on web.** `Select`, `Dialog`, `AlertDialog`,
  `DropdownMenu`, `Popover` and `Tooltip` reach their Radix primitives through one
  `import()` (`components/overlayPrimitives/`), so a page without an open overlay
  no longer downloads them: 191 kB raw / 36 kB brotli leave first load in the
  template. An app saves what it was shipping in first load. The chunk holds all six
  engines, so an app that only used an overlay on a lazy route saves nothing and its
  total JS grows: an app using only `Select` kept the same first load and
  gained about 14 kB brotli in total. Native is unchanged and no component API changes.
- Until that chunk has loaded, an overlay `Root`'s subtree, including a `Select`
  trigger, renders nothing. This applies to a client-side navigation and, in an app
  without server rendering, to first load. Server-rendered routes keep their markup
  in the HTML.
- If the chunk fails to load (offline, or a deploy removed it), the overlay throws to
  the nearest error boundary. A render at least 5 seconds later tries again.
- **`expo-font` leaves the web bundle.** `useResources` only calls it on native, so
  it now sits behind a `.native` split. Native and the hook's API are unchanged. An
  app that imports `expo-font` itself on web still ships it.

## [0.32.1]

### Fixed

- **Haptics no longer leave an unhandled rejection on Android.** `hapticLight`,
  `hapticMedium` and `hapticSuccess` (and so `hapticSelection`, `hapticPress`
  and every control that plays one) fired expo-haptics without catching its
  promise. An app that blocks `android.permission.VIBRATE` gets a rejection
  from every call ("Requires VIBRATE permission"), which escaped as an
  unhandled rejection and reached error trackers. Rejections are now swallowed
  like synchronous throws.
- **SegmentedControl: readable selected label on Android.** `@expo/ui`'s
  community control tints only the selected segment's fill, so the label and
  check kept Material's default content color, a light tone in dark mode that
  vanished on a light accent. Android now renders a package-owned port
  (`nativeSegmentedControl.android.tsx`) that also sets `activeContentColor`:
  `accentForeground` on the theme accent, or the contrasting color of a custom
  `tintColor`, the same pairing as the drawn control. iOS is unchanged.

## [0.32.0]

### Added

- **Media management components.** Presentational pieces for a media library
  screen, all subpath-only (`@mrmeg/expo-ui/components/<Name>`) and kept out of
  the `components` barrel; none knows about storage keys, signed URLs or
  `@mrmeg/expo-media`.
  - `MediaTile`: one memoized square tile with a picture or video poster (an
    icon when there is none), a play button for videos, a selection ring that
    does not resize the picture, optional checkbox and delete chips, and one
    title and one subtitle line. Every callback receives the tile's `id`;
    labels are localizable `(name) => string` props. Needs `expo-image`.
  - `MediaGrid`: a `FlatList` of square tiles that fills the width, measures
    itself, remounts when its column count changes, and passes every other
    `FlatList` prop through. `mediaGridLayout(width, options)` returns
    `{ columns, tileSize }`, and `useMediaGridLayout` does the measuring.
  - `MediaSelectionBar`: a flat toolbar with a select-all checkbox
    (indeterminate for a partial selection), a count, Clear and a destructive
    Delete with a loading state.
  - `UploadQueue`: uploads in progress as `ItemGroup` rows with a preview, a
    status line, determinate or indeterminate `Progress`, retry, remove and
    clear-finished actions, and `maxVisible` to cap the rows drawn. `UploadQueueEntry` is satisfied structurally by the
    media package's queue items. Needs `expo-image`.
  - `useKeySelection` (from `hooks`): multi-select state over string keys that
    prunes keys no longer visible and keeps `toggle`, `toggleAll`, `clear` and
    `remove` stable.

### Fixed

- **`Checkbox` shows and announces a partial state.** `indeterminate` with
  `checked={false}` drew an empty box and read as "not checked": the primitive
  mounts its indicator only while checked and sets `aria-checked` from
  `checked`, which outranks `accessibilityState` on native and is the DOM
  attribute on web. Now the dash draws and the control reads as "mixed" on iOS,
  Android and web; pressing it checks. A consumer that passed `checked` with
  `indeterminate` to get the dash can pass `checked={false}`.

## [0.31.0]

### Changed

- The shipped Lucide snapshot (`dist/icons/lucide.json`) moves from Lucide
  1.57.0 to 1.61.0: 17 new glyphs (among them `avocado`, `bacon`, `tombstone`,
  `graph-hub`, `eighth-note`, `half-note`), and no name stops resolving. Four
  names are renamed: `music`, `music-2`, `music-3` and `music-4` are now
  aliases of `eighth-notes`, `eighth-note`, `half-note` and `sixteenth-notes`.
  An alias is not accepted in `client/icons.json`: `expo-ui-icons` fails with
  "use the canonical name" until the entry is renamed (`music` to
  `eighth-notes`, and so on). Rename them in `client/icons.json`, then rerun it.
  `music`, `music-2` and `music-4` also draw different glyphs under the new
  names; only `music-3` keeps its drawing (it is `half-note`). Five glyphs are
  redrawn under their own names (`barrel`, `brain`, `brain-circuit`,
  `brain-cog`, `chess-queen`). None of the 29 built-in icons changes. After
  upgrading, run `bunx expo-ui-icons` and `bunx expo-ui-icons tabs`.

### Fixed

- **`ThemeSelector` exposes its selected segment on web.** Each segment is a
  `role="radio"` but stated its state only through `accessibilityState`, which
  react-native-web 0.21 ignores, so the DOM had no `aria-checked` and a screen
  reader could not tell which of System, Light and Dark was on. On web every
  segment now renders `aria-checked` (`true` on the selected one, `false` on
  the rest). Native still reads `accessibilityState` and is unchanged, and the
  radiogroup keeps its accessible name.
- **`TextInput` reads its helper text once, and keeps its error text reachable,
  on iOS and Android.** The native field already carried `errorText`, else
  `helperText`, as its hint (Android folds it into the field's
  `contentDescription`), and the visible text stayed readable, so VoiceOver and
  TalkBack announced it as the hint and again as a separate element. Now:
  - `helperText` is the field's hint, and the visible text is hidden from
    assistive tech the way the label is, whenever the hint carries it. It stays
    readable when a consumer's own `accessibilityHint` replaces the hint, and on
    Android below `@expo/ui` 57.0.21 / 58.0.8, whose native field drops
    `contentDescription`.
  - `errorText` is **not** in the hint any more. It is its own accessibility
    element, never hidden, so it stays reachable when VoiceOver's "Speak Hints"
    is off, and it is announced (`AccessibilityInfo.announceForAccessibility`)
    when it appears or changes, since a changed hint speaks nothing. An error
    already showing when the field mounts is read when the user reaches it. It
    is spoken by the announcement and again when the user moves to it, never as
    a hint on top of its own element.
  - Web is unchanged: the text stays in the accessibility tree as the
    `aria-describedby` target.
  - **Tests that render `TextInput` on native** are affected. `getByText` on a
    `helperText` (or `label`) now needs `{ includeHiddenElements: true }`, and
    `queryByText(helper)` followed by `.toBeNull()` passes silently whether or
    not the text exists, so assert the field's `accessibilityHint` instead.
    `toBeVisible()` on that text is false. Maestro or Detox text assertions on
    helper text may no longer find it (iOS reads the accessibility tree). A
    hidden helper text is wrapped in one extra `View`, which shows up in
    snapshots. `getByText` on an `errorText` is unchanged.
- **`TextInput` announces `required` on iOS and Android, in your language.** The
  visible " *" is hidden with the label, so a screen reader never heard that a
  field was required (web already states it with `aria-required`). A `required`
  field now appends ", required" to the native hint (`"At least 8 characters,
  required"`, or `"required"` alone). The new `requiredHint` prop sets the
  word, since the package has no i18n of its own: pass the translated string
  (`requiredHint={t("common.required")}`). The field's name stays the plain
  `label`. A consumer's own `accessibilityHint` is used as written, with no
  `requiredHint` added. `requiredHint` is native only; web ignores it.
  The template's sign-in, sign-up, forgot-password and reset-password forms
  pass `common.required` (English and Spanish).

### Known gaps

- `Switch`, `Checkbox`, `Toggle` and `SegmentedControl` state checked, pressed
  or selected through `accessibilityState` alone, which react-native-web 0.21
  ignores. `ThemeSelector` was fixed with `aria-checked`; these four have not
  been audited for the same gap on web (`SegmentedControl`'s selected segment
  is known to expose none) and are left for a follow-up.

## [0.30.0]

### Added

- **Optional media peers.** `expo-image`, `expo-video` and `expo-audio` are now
  `peerDependencies`, all marked optional in `peerDependenciesMeta`, so an app
  that never renders media installs nothing new. The media components
  (`Image`, `Video`, `AudioPlayer`, `MediaViewer`) are subpath-only
  (`@mrmeg/expo-ui/components/Video`), never in the `components` barrel; a test
  fails if the root barrel reaches a media peer. `expo-audio` adds native code,
  so rebuild a dev client after installing it.
- **Media primitives**, none of which import a media module:
  - `MediaControlButton` (`@mrmeg/expo-ui/components/MediaControlButton`): an
    icon-only control for chrome over video and images, a white glyph on a
    translucent black circle (`sm`/`md`/`lg`, `selected`, 44 pt hit area).
    Themed surfaces keep using `IconButton`.
  - `MediaScrubber` (`@mrmeg/expo-ui/components/MediaScrubber`): a seek bar with
    `onScrubStart` / `onScrubChange` / `onScrubEnd`, a buffered fill, `overlay`
    and `default` tones, screen-reader increment and decrement, and web
    keyboard seeking.
  - `useMediaKeyboard` (`hooks`): player shortcuts scoped to one focusable
    container, web only.
  - `formatMediaTime`, `mediaTimeA11y`, `mediaFrameStyle`, `parseAspectRatio`,
    `useMediaAspectRatio` and the `MediaAspectRatio` type (`lib`).
  - Built-in icons: `play`, `pause`, `volume-2`, `volume-x`, `maximize`,
    `minimize`, `rotate-ccw`, `chevron-left`, `chevron-right`, `x`,
    `image-off`, `captions`.
- **`Image`** (`@mrmeg/expo-ui/components/Image`, subpath-only, needs the
  optional `expo-image` peer): a picture that sizes from an aspect ratio
  (`16 / 9`, `"16:9"`, `{ width, height }` or `"auto"`) with `maxWidth` /
  `maxHeight` clamping, `fill`, or the caller's `style`; every `expo-image`
  fit (`fit`) with focal `position`; a `radius` from the radius scale; a
  blurhash, thumbhash or low-resolution `placeholder`; a muted frame while
  loading that goes transparent once loaded; an `image-off` error state or a
  `fallback`; a required `alt` (`""` for decorative); `recyclingKey` for
  recycled lists; and a cross-dissolve that is forced off under reduced motion.
- **`Video`** (`@mrmeg/expo-ui/components/Video`, subpath-only, needs the
  optional `expo-video` peer): a video that sizes from its own aspect ratio
  (explicit, or `"auto"` from the video track) with `maxWidth` / `maxHeight`
  clamping, `fill` and a `radius`, on iOS, Android and web.
  `controls="native" | "custom" | "none"` picks the platform's controls, themed
  controls that look the same everywhere (center play, scrubber with buffered
  fill, time, mute, a captions toggle, fullscreen; hover, focus and tap reveal
  that auto-hides after 3 s; web Space/K, arrows, M, F and Esc; a native
  fullscreen `Modal` and web element fullscreen; screen-reader actions), or bare
  playback. Also a `poster`, loading and error states with retry, live streams
  (`Live`, disabled scrubber), `player` for your own `useVideoPlayer()`, and
  `autoPlay`, `loop`, `muted`, `allowsFullscreen`, `allowsPictureInPicture`.
- **`AudioPlayer`** (`@mrmeg/expo-ui/components/AudioPlayer`, subpath-only,
  needs the optional `expo-audio` and `expo-image` peers): a themed, flat
  player on `expo-audio` with the same controls on iOS, Android and web. A
  `compact` row (play and pause, scrubber, time) and a `full` layout (artwork,
  title, subtitle, elapsed and `-remaining` times, a speed button), an optional
  mute button, `autoPlay`, `loop`, `lockScreen`, `onPlayingChange`, `onEnd` and
  `onError`, and a `player` prop to bring your own `useAudioPlayer()`. It shows
  a spinner while buffering, "Audio unavailable" for a source that fails or is
  missing, `Live` with a disabled scrubber for a live stream, and on web
  Space/K, ←/→ and M while focused. Server rendering draws a static shell and
  creates the player after hydration, because `expo-audio`'s web player needs
  `Audio`. It never calls `setAudioModeAsync`; the docs cover the silent
  switch, background playback and the lock screen.
- **`MediaViewer`** (`@mrmeg/expo-ui/components/MediaViewer`, subpath-only,
  needs the optional `expo-image` and `expo-video` peers): a full-screen
  lightbox over a list of images and videos on iOS, Android and web. Swipe,
  arrow keys or edge buttons page between items (only the shown video page
  mounts a player); images zoom by pinch, double-tap or double-click,
  `Ctrl`/`Cmd` + wheel around the cursor, and `+` `-` `0`, with panning held
  inside the picture's edges and paging off while zoomed; the close button, Esc
  (which leaves zoom first), Android back and a swipe down close it, with the
  backdrop fading under the drag; videos play with `Video`'s custom controls.
  `items`, controlled `index` / `onIndexChange` or `initialIndex` (an item
  deleted while open is followed by `key`), `videoControls`, `autoPlay`, `zoom`, `maxZoom`,
  `doubleTapZoom` and `swipeToDismiss`. Focus lands on the close button, page
  changes are announced, and image pages offer `increment`, `decrement` and
  `escape` to a screen reader. Built on `Modal`, `PanResponder` and `Animated`
  (no reanimated). Safari's own pinch event (`gesturechange`) is not handled
  yet.
- `SegmentedControl` `size="lg"`: a 44 pt control drawn by the kit on iOS,
  Android and web (the native `md` control's height is fixed by the system:
  about 32 pt on iOS, the 40 dp Material 3 segmented button on Android).
- **`IconButton`** (`@mrmeg/expo-ui/components`): an icon-only button with a
  required `accessibilityLabel` (dev-warned when empty), `Button`'s presets and
  states, `sm`/`md`/`lg` visible sizes, `square` or `circle` shape, and a hit
  area of at least 44 pt on iOS, Android and web. Use it for every icon-only
  control; an unlabelled `Icon` is decorative since 0.28.
- **`buttonHeights`** (`@mrmeg/expo-ui/components/Button`, and the components
  barrel): the visible height of each `Button` size (`sm` 28, `md` 32, `lg` 40),
  which `IconButton` draws its square from.

### Fixed

- The Lucide alias map in `lucide.json` (and `design-system.json`'s
  `icons.aliases`) now includes the four names Lucide 1.57 keeps with a codepoint
  of their own: `trash-2` (`trash`), `flip-horizontal`
  (`square-centerline-dashed-horizontal`), `flip-vertical`
  (`square-centerline-dashed-vertical`), and `text-selection`
  (`square-dashed-text`). `expo-ui-icons add trash-2` now resolves to `trash`
  instead of failing. 0.29.1's "no alias changes" missed them.
- `TextInput` now gives its field an accessible name and description on every
  platform. On iOS and Android the native field is named from `label` (SwiftUI
  `accessibilityLabel`, Compose `contentDescription`) and described by
  `errorText`, else `helperText`, so VoiceOver and TalkBack no longer announce
  it by its placeholder; the visible label is hidden from assistive tech so it
  is not read twice (on Android only with `@expo/ui` 57.0.21+ / 58.0.8+, the
  first releases that pass `contentDescription` through; below them the label
  stays readable), and a consumer's own `accessibilityLabel` /
  `accessibilityHint` win. On web the error/helper text is linked to the
  `<input>` with `aria-describedby` once hydrated (the old `accessibilityHint`
  was dropped by react-native-web), and a consumer's `accessibilityLabel` is no
  longer overridden by `label`.
- Docs: the template's brand guide stated a 16/24 body and 14/20 caption;
  `StyledText` renders body 15/24.75, caption 12/18, label 14/21, subheading
  18/27. The tokens are unchanged. The `typography` constant's JSDoc now says it
  is not the text scale.
- `SegmentedControl` no longer shows the first segment selected when `value`
  (or `defaultValue`) is not one of `values`; no segment is selected.
- On web, each `SegmentedControl` `md` segment's tap target now spans the full
  track height (32 pt), not 28.
- `Item` passes `accessibilityLabel`, `accessibilityHint`, `accessibilityActions`,
  `onAccessibilityAction`, `testID` and `ref` to its row (the `Pressable` when
  `onPress` is set). They were silently dropped, so apps wrapped `Item` in
  their own Pressable and lost its press feedback.

## [0.29.1]

### Changed

- The shipped Lucide snapshot (`dist/icons/lucide.json`) moves from Lucide
  1.55.0 to 1.57.0: 13 new glyphs (among them `cpu-ai`, `folder-user`,
  `message-circle-text`, `server-nas`, `users-collaboration`), no removals or
  alias changes. After upgrading, run `bunx expo-ui-icons` and
  `bunx expo-ui-icons tabs`.

## [0.29.0]

### Added

- **`ThemeSelector`** (`@mrmeg/expo-ui/components`): a compact System / Light /
  Dark switch bound to `useThemeStore`, so a settings screen needs one row for
  appearance instead of three radio rows. Icon-only by default (about 116 pt,
  sized for `ItemActions`); `showLabels` stretches it with text. Translated
  `labels` name each segment for screen readers. Drawn in RN on every platform,
  with a 44 pt vertical hit area and a selection haptic; `value` /
  `onValueChange` make it controlled.
- **`registerIcons(icons)`** and **`isIconName(value)`**
  (`@mrmeg/expo-ui/components/Icon`): register an app's glyphs once at module
  scope in the root layout, and narrow a runtime string to `IconName`. The
  `IconRegistry` interface they back is what an app's generated module
  augments. Also exported: the `IconGlyph`, `IconTag`, `IconComponent`,
  `IconAccessibilityProps`, and `NamedIconProps` types, and a `testID` prop on
  `Icon` (a named icon defaults to `icon-<name>` in development).
- **`expo-ui-icons` bin**: compiles `client/icons.json` against the shipped
  Lucide snapshot (`dist/icons/lucide.json`, Lucide 1.55.0, ISC license in
  `dist/icons/LICENSE.lucide`) into `client/icons.generated.ts` (`appIcons` plus
  the `IconRegistry` augmentation). `init` seeds the manifest from the app's
  `name="…"` / `icon="…"` literals, `add` inserts names (an alias becomes its
  canonical name), `--check` fails on a stale module, and `tabs` rasterizes the
  `tabIcons` subset to 1x/2x/3x template PNGs for a native tab bar, with a
  hash manifest so `tabs --check` needs no rasterizer.
- `design-system.json` `icons` gains `aliases` (Lucide's renamed names →
  canonical) and `lucide` (the snapshot version).
- Exact `./components/iconTypes` (the glyph types) and
  `./components/iconBuiltins.generated` (`BUILTIN_ICONS`) subpaths. `Icon`
  re-exports everything an app needs; these exist so every `.ts` module the
  `./components/*` pattern exposes also resolves through the repo's source
  condition.

### Changed

- **`Icon` renders package-owned glyph data instead of `lucide-react-native`.**
  Glyphs are plain `[tag, attrs]` data drawn by the package: an inline `<svg>`
  on web and in server HTML (stroked `currentColor`, so theme changes recolor
  through CSS), `react-native-svg` on native with Lucide's own geometry and
  stroke handling. The web bundle no longer carries `react-native-svg` or the
  Lucide runtime, and Jest needs no icon mocks.
- **`IconName` is the 19 builtins plus app-registered names.** The package
  registers only what its components draw (`check`, `x`, the chevrons, the
  status and theme-mode glyphs, `eye`/`eye-off`, `user`, …); every other name
  comes from the app's `client/icons.json`. `<Icon name>` call sites do not
  change once the names are registered.
- `ToggleIcon` and `ToggleGroupIcon` take `IconProps` (`name` or `component`,
  plus `size`, `style`, `accessibilityLabel`, …) like `Button.Icon`: color from
  the control's text color and decorative by default.
- `Icon`'s `component` prop is typed `IconComponent` (`size`, `color`, `style`,
  accessibility props); any component taking `size` and `color` still fits.

Upgrading from 0.28: run `bunx expo-ui-icons init` once, typecheck, and
`bunx expo-ui-icons add` each name it reports (names built at runtime are not
found by the scan); add `registerIcons(appIcons)` at module scope in the root
layout (`import { appIcons } from "@/client/icons.generated"`); register
`appIcons` in the Jest setup too; delete the Lucide Jest module mapping or
`transformIgnorePatterns` entry and any `iconRegistry.generated` mock; and
remove `lucide-react-native` from `package.json` once nothing imports it.
Optionally list `tabIcons` and run `bunx expo-ui-icons tabs` to replace
`@expo/vector-icons` tab glyphs with template PNGs. Add
`bunx expo-ui-icons --check` to CI.

### Removed

- The `lucide-react-native` peer dependency.
- The `./components/iconRegistry.generated` export (`ICONS`); glyphs are
  registered data now, and `IconName` comes from `@mrmeg/expo-ui/components/Icon`.

## [0.28.0]

### Added

- **`Hydrated`** (`@mrmeg/expo-ui/components`): renders `fallback` on the
  server and through the hydration pass, then its children — the gate for
  markup the server cannot reproduce. Under Expo Router's SSR the server renders
  inside `+html.tsx` while the client hydrates `#root`, so every `useId()`
  differs; the kit defers its own ids, but a Radix-backed component (`Tabs`,
  `Accordion`, `Collapsible`, `Select`, `DropdownMenu`, `Popover`) inside a
  server-rendered route logs "A tree hydrated but some attributes … didn't
  match". Wrap that subtree with a layout-holding fallback and keep the rest of
  the page's server HTML. Built on `useHydrated()`; a no-op gate on native.
- **`useNotificationOffset()`** (`@mrmeg/expo-ui/hooks`) and
  **`selectNotificationOffset`** / `setNotificationOffset` /
  `clearNotificationOffset` on `globalUIStore`: a layout that owns a bar tells
  global toasts where it ends. `Notification` sits `spacing.sm` past the largest
  of the safe-area inset, the registered offsets and its 12 pt floor, so a
  `notify(..., { position: "bottom" })` toast clears the tab bar instead of
  covering its labels. An offset is measured from the window edge and includes
  the inset there, so a JS tab layout passes `useBottomTabBarHeight()` as-is
  (`useNotificationOffset({ bottom: useBottomTabBarHeight() })` in a child of
  `<Tabs>`); a `NativeTabs` layout passes the platform bar height plus
  `useWindowInsets().bottom` (the template: `client/features/navigation/tabBarMetrics.ts`).
  Pass `null` while the bar is hidden. Several layouts may register; the
  largest value per edge wins; nothing registered keeps today's positions.
- **`InitialSchemeProvider` / `useInitialScheme()`** (`@mrmeg/expo-ui/state`)
  and **`<UIProvider initialScheme>`**: a first-render scheme hint. `useTheme()`
  renders the hinted `"light"` / `"dark"` until the store's `hasLoadedTheme`
  is true, then the persisted preference and OS scheme as before. For web SSR:
  an app that knows the visitor's scheme on both sides (the template mirrors
  it into a `color-scheme` cookie the server reads from the request and the
  browser from `document.cookie`) paints dark HTML for dark visitors and
  hydrates without a flash or a scheme-dependent mismatch. Mount it above the
  first `useTheme()` caller — the root layout usually reads the theme for the
  navigation `ThemeProvider`, so wrap the layout, not only `UIProvider`. Native
  never hydrates and ignores it; without a hint nothing changes.
- **`Screen`, the page container.** `<Screen edges={["bottom"]} scroll padded>`
  pads the safe-area insets of the edges it owns (`edges` is required, so a
  screen never double-pads under a navigator header or above a tab bar), adds
  the one 16 pt horizontal inset (`padded={false}` for full-bleed `ItemGroup`
  rows), paints the theme background, and either renders a `View` or, with
  `scroll`, a `ScrollView` whose content container carries the insets so
  content scrolls under the Dynamic Island and home indicator. Its
  `contentContainerStyle` padding is added to the insets, never replaced.
  `ScreenEdge` / `ScreenEdges` types are exported.
- **`useWindowInsets()`** (`@mrmeg/expo-ui/hooks`): the safe-area insets from
  the `SafeAreaProvider` context with an `initialWindowMetrics` fallback per
  edge, so content the system presents outside the provider (an iOS `Modal`, a
  native bottom sheet, a `UIProvider` mounted above the provider) still clears
  the island and home indicator. `BottomSheet`, `Notification` and `Dialog`
  read it.
- **Rows name their controls: `useItemLabel()` / `useItemControlLabel(props)`**
  (from `components/Item` and the barrels). An `Item` exposes `{ title,
  titleId }` to the row: a plain-text `ItemTitle` inside `ItemContent` becomes
  the `accessibilityLabel` (`aria-label` on web) of a `Switch`, `Checkbox` (no
  `label`) or `Toggle` that has no label of its own, so a settings row's switch
  is announced as "Public profile, switch, on" instead of "switch, on" — in the
  server HTML too. A composed title (elements inside `ItemTitle`) has no text to
  copy, so the title renders a `nativeID` and the control links to it
  (`aria-labelledby` / `accessibilityLabelledBy`) — on web only after hydration
  (`useHydrated`, below), because `useId()` values do not survive Expo Router's
  streamed hydration. Explicit `accessibilityLabel` / `aria-label` /
  `aria-labelledby` props always win. Apps composing their own controls can
  spread `useItemControlLabel(props)` the same way.
- **`useHydrated()`** (`@mrmeg/expo-ui/hooks`): `false` during SSR and the
  hydration pass, `true` once the client tree is live (always `true` on
  native). For DOM output the server cannot reproduce, such as `useId()`-based
  `id`/`aria-labelledby` pairs.
- **`ToggleGroup` web roles.** A `type="single"` group renders
  `role="radiogroup"` with `role="radio"` items (`aria-checked` is valid there);
  a `type="multiple"` group stays a `group` of `aria-pressed` buttons. Native
  already used these roles through the primitive.
- **`spacing.minTarget` (24)** — the smallest pointer target the kit draws on
  web (WCAG 2.5.8); `touchTarget` (44) stays the native minimum.
- **`Toggle` warns once in development** when an `iconOnly` toggle has no
  accessible name (`accessibilityLabel`, `aria-label(ledby)`, or a row title).

- **`italic` on `StyledText`** and `useFontStyle(weight, variant, { italic })`.
  `resolveFontStyle` takes `{ italic, serifPreset }`: an italic face wins and
  emits no `fontStyle` — the app's `setFonts` `italic` map (new, per family
  group: `italic: { regular, bold, … }`, missing weights fall back to the italic
  `regular`), or the serif preset's italic file — otherwise `fontStyle:
  "italic"` and the platform synthesizes. Native Inter stays four upright files;
  the web Inter stylesheet now includes the 400 italic
  (`Inter:ital,wght@0,400;0,500;0,600;0,700;1,400`).
- **Newsreader serif preset.** `useResources({ serif: "newsreader", serifFonts })`
  loads a real serif — `Newsreader_400Regular`, `500Medium`, `600SemiBold`,
  `700Bold` and `400Regular_Italic` on native from the map the app passes
  (its own `@expo-google-fonts/newsreader` dependency; the package adds none),
  one Google Fonts stylesheet on web (`id="mrmeg-expo-ui-newsreader"`) — and
  sets the new theme-store field `serifPreset` (`"georgia"` | `"newsreader"`,
  `setSerifPreset`) that `resolveFontStyle` consults for the serif variant.
  Georgia stays the default; a `setFonts` serif override wins over the preset.
  `newsreaderFamilies` and `SerifPreset` are exported from `constants`.

- **`setShape` slots for inputs, cards, sheets, badges and dialogs.**
  `ShapeOverrides` gains `input`, `card`, `sheet`, `badge` and `dialog`, each
  `{ borderRadius?: number }` (Button keeps `withShadow`). `input` reaches
  TextInput (not `underlined`), the Select trigger and InputOTP cells; `card`
  reaches Card (surface and pressable ring), StatCard, `bordered` EmptyState
  and SkeletonCard; `sheet` the BottomSheet's top corners where the platform
  draws them (web, Android); `badge` Badge; `dialog` Dialog and AlertDialog
  content. Layered after the static radius and before the caller's `style`, so
  precedence stays caller → app → package. `useShape(slot)` and
  `shapeRadius(override)` in `@mrmeg/expo-ui/hooks` are how a component reads
  its slot.
- **`ThemeColorExtensions`** in `@mrmeg/expo-ui/constants`: an empty interface
  `ThemeColors` extends, for apps to augment with their own tokens
  (`declare module "@mrmeg/expo-ui/constants" { interface ThemeColorExtensions
  { brandGold: string } }`). The keys type through `setColors`,
  `ThemeColorScope` and `useTheme().theme.colors`, and
  `getThemeCssVariables(overrides)` emits `--c-<kebab>` (and `-rgb`) for any
  extension key the overrides name. Values are literals per scheme; the
  package ships none.

- **`ItemGroup`, a flat grouped list** (from `components/Item` and the
  barrels). `<ItemGroup title? description? footer? style? testID?>` stacks
  `Item` rows edge to edge and draws an inset hairline under every row but the
  last. The title is an uppercase muted eyebrow announced as a header (an h2 on
  web), the description and footer are caption text, and the group paints no
  border, radius, shadow, or fill and adds no horizontal padding: the rows and
  the header carry the 16 pt screen inset (`spacing.rowPaddingX`) themselves.
  It replaces the bordered, shadowed box apps wrapped around settings rows,
  which put row content 33 pt from each edge of a 390 pt phone (16 screen + 1
  border + 16 row, 324 pt wide); in a group it sits 16 pt in (358 pt wide).
  Pass rows as direct children (a mapped array works; a Fragment is one row).

- **`PopoverContent` `scrollable` and a typed `PopoverTrigger` ref.**
  `scrollable` (default `true`) wraps the children in the scroll body that
  keeps a tall popover inside its room; pass `false` for content that brings
  its own `FlatList` (the cap still applies; the popover then stays on `side`).
  `PopoverTrigger` now types its `ref` and the new `PopoverTriggerRef` type
  names what it holds (`open()` / `close()`), so apps drop their cast.

- **One haptics setting for the kit: `<UIProvider haptics>` / `setHaptics()`.**
  `"off"`, `"selection"` (default) or `"all"`, stored in the new
  `useFeedbackStore` (`@mrmeg/expo-ui/state`) and read at event time.
  `"selection"` matches what shipped: Switch, Checkbox and SegmentedControl tap
  on a state change; Toggle and ToggleGroup now join them (see Changed). `"all"`
  adds a light tap on press-in for Button, pressable Card and Item and every
  `useScalePress` consumer. Web never vibrates. `lib/haptics` gains
  `hapticSelection()` and `hapticPress()`, the gated forms controls use;
  `hapticLight/Medium/Success` stay unconditional. `Button` gains `haptic`
  (`true` always, `false` never, omitted follows the setting) and
  `useScalePress`'s `haptic` option accepts `"setting"` (its new default) next
  to `true`/`false`.
- **`interaction` tokens** in `@mrmeg/expo-ui/constants`: `pressedOpacity` 0.85,
  `disabledOpacity` 0.5, `pressedScale` 0.97, `controlPressedScale` 0.92 — the
  values every pressable now shares, for app code that builds its own.
- **`Icon` `accessibilityLabel`** for an icon that stands alone: `aria-label`
  on web, `accessibilityLabel` on native.
- **`useFocusVisible()`** (`@mrmeg/expo-ui/hooks`): the `:focus-visible` gate
  every kit control used to copy, as one hook — `{ focused, onFocus, onBlur }`
  to spread onto a `Pressable`, with `getFocusRingStyle()` layered while
  `focused`. Button, Checkbox, RadioGroup, Select, Switch, Tabs, Toggle and
  ToggleGroup use it (no behavior change), and pressable `Card`, `Item`,
  `AccordionTrigger` and `CollapsibleTrigger` gain a keyboard focus ring on web
  through it (see Changed).

- **`BottomSheet` `onDismissed`: fires once per close after the sheet has fully
  dismissed on iOS, Android and web.** Closing a sheet and presenting a `Dialog`
  (an RN `Modal` on iOS since 0.27.1) from the same handler failed on iOS: the
  `UISheetPresentationController` was still dismissing when the `Modal` asked the
  same presenter to present, UIKit rejected it ("already presenting") and RN does
  not retry, forcing an app to open a follow-up dialog on a 500 ms timer.
  `onOpenChange(false)` fires when the close is requested, not when the sheet is
  gone; `onDismissed` fires when it is. iOS: `@expo/ui` raises its close callback
  from the native `onDismiss` event of SwiftUI `.sheet(isPresented:onDismiss:)`,
  which runs after the dismissal transition, and the package forwards it.
  Android: `@expo/ui` raises that callback after Material's hide animation for a
  swipe / back / scrim dismissal, and with the removal of the Compose sheet for a
  prop-driven close, which has no exit animation; forwarded the same way. Web:
  `@expo/ui` raises it before its exit animation, so the package instead waits
  for the `close` event of the HTML `<dialog>` that hosts the sheet, which
  `@expo/ui` closes when the animation ends (at once under reduced motion). Fires
  once per close (re-armed on reopen) and always after `onOpenChange(false)` for
  a user dismissal. Present the next modal from `onDismissed`; drop timers.

### Changed

- **An `Icon` with no `accessibilityLabel` is hidden from assistive tech**, on
  web (`aria-hidden`) and native (`accessible={false}`), exactly like
  `decorative`. It used to render as an unnamed `role="img"` — about 77 per
  gallery page, one per glyph beside its own text, each a WCAG 1.1.1 failure.
  A standalone icon still needs `accessibilityLabel`, which keeps `role="img"`
  + `aria-label` / `accessible` + `accessibilityLabel`; `decorative` now only
  matters to silence a labelled icon. Consumers that relied on an unlabeled
  icon being focusable by a screen reader must add the label.
- **`Checkbox` and `RadioGroup.Item` are one control each.** With a `label`,
  the wrapper that extends the tap area to the text is no longer a second
  checkbox/radio (`accessible={false}`, no role): the primitive control is the
  only one announced and it carries the label text as its `accessibilityLabel`
  (`aria-label` on web). On web
  the control's hit box grows to `spacing.minTarget` (24) around the 16/20 px
  drawn box — `hitSlop` is inert on react-native-web — and takes the extra back
  in negative margins, so rows keep their layout; the drawn box, border, focus
  ring and any caller `style` now sit on a child `View` inside the control.

- **`design-system.json` is `schemaVersion` 2.** The lint manifest the build
  writes to `dist/` gains `tokens.typography` (`StyledText`'s sizes with their
  line heights) and `fonts.families` (`constants/fonts.ts`'s families per
  variant and weight) for `@mrmeg/eslint-plugin-expo-ui`'s `no-raw-typography`.
  Nothing else in the package changes.

- **`Item`'s separator starts under the title.** The hairline now insets past
  the row's `ItemMedia` at its real `size` (it assumed a 40 pt slot, so a
  36 pt tile's line started 4 pt past the title) and to the row padding when
  the row has no media (it started 68 pt in, under nothing). Rows with the
  default 40 pt `ItemMedia` are unchanged. `separator` no longer defaults to
  `false`: inside an `ItemGroup` the group sets it for every row but the last,
  and an explicit `true` or `false` still wins.
- **Docs teach flat screens; `Card` is for collection items and single
  tappable objects.** `README.md` gains a Screen layout section, and
  `LLM_USAGE.md` a Screen Layout section whose rules are one 16 pt horizontal
  inset per screen, no bordered/shadowed/tinted panels as layout, lists and
  settings as `ItemGroup` + `Item`, forms spanning the column, media sized to
  the width, and a capped column on wide screens. The first `LLM_USAGE.md`
  Minimal Example is now a flat settings screen, and `llms-full.md` and
  `llms.txt` carry the same rules. `Card` and `StatCard` behave exactly as
  before.
- **Skeleton reads on a white card.** The fill moves from `muted` (a 1.05:1
  step on white; invisible in light, faint in dark) to `borderStrong`, the
  pulse bottoms out at 0.55 instead of 0.3, and under reduce motion it holds a
  static 0.8. `SkeletonText`, `SkeletonAvatar` and `SkeletonCard` inherit.
- **SegmentedControl on web is the kit's own control.** `@expo/ui`'s vendored
  web control paints every label white once a `tintColor` is passed, so the
  unselected labels vanished on the light track and the disabled state was
  unreadable. Web now draws a `muted` track, an accent pill (sliding, still
  under reduce motion), `accentForeground` / `mutedForeground` labels, the
  shared disabled opacity and the kit focus ring per segment. `appearance` is
  ignored on web (the theme decides); iOS and Android are unchanged.
- **Slider's unfilled track follows the theme on web.** The `<input
  type="range">` only took `accent-color`, and Chromium then paints the
  unfilled track dark in light mode. The kit now styles the input itself
  (`appearance: none`, track/fill/thumb from CSS variables, one hoisted
  `<style href="expo-ui-slider">`, scoped to `[data-expo-ui-slider]`). Light
  inactive track is `border` on every platform (was `muted`); dark unchanged.
- **Keyboard focus rings on pressable `Card`, `Item`, `AccordionTrigger` and
  `CollapsibleTrigger` (web).** They had none; they now show the same
  `getFocusRingStyle()` ring as Button on `:focus-visible`, with the browser
  outline off. Pressable Card and Item also carry their radius on the pressable
  wrapper so the ring follows the corners.
- **Icon on web emits ARIA only.** The RN-only props (`accessible`,
  `importantForAccessibility`, `accessibilityElementsHidden`) reached the SVG
  DOM element and React warned on every page ("Received `true` for a
  non-boolean attribute `accessible`", "React does not recognize the
  `importantForAccessibility` prop"); web now gets `aria-hidden` (decorative)
  or `role="img"` (+ `aria-label`). Native is unchanged.
- **Radii on scale.** The BottomSheet close button and the DropdownMenu radio
  indicator use `spacing.radiusFull` for their circles (they were `spacing.xl
  / 2` and a literal `4`; same render). `setShape`'s docs and the README said
  the default button radius is 12; it is 10 (`spacing.radiusMd`) and the docs
  now say so.
- **Pressed and disabled states are consistent across the kit.** Button's
  pressed opacity goes 0.9 → 0.85 and its label no longer dims a second time
  on top of the container; pressable Card and Item dim to the same 0.85 while
  pressed (they only scaled before). Disabled opacity is 0.5 everywhere it was
  0.6 (Button, TextInput, Label) and stays 0.5 where it already was (Select,
  RadioGroup, Checkbox, DropdownMenu items, Toggle). Under reduce motion,
  `useScalePress` keeps the scale at 1 instead of jumping to the pressed scale.
- **Toggle and ToggleGroup tap on a state change** (selection haptic), like
  Switch and Checkbox. `useScalePress` consumers that never passed `haptic`
  (the BottomSheet close button) now follow the setting and are silent by
  default instead of tapping on every press; pass `haptic: true` to keep the
  old behavior, or set `haptics="all"`.
- **Native bundles ship four Inter files instead of 18, and web bundles ship
  none.** `useResources` imported the `@expo-google-fonts/inter` root entry,
  which `require`s every weight and italic, and a bundler ships every file a
  bundle requires, so each app carried 14 faces nothing referenced (4,844,592
  bytes) on native and all 18 (6,217,596 bytes) as web export assets. Native
  now imports `Inter_400Regular`, `Inter_500Medium`, `Inter_600SemiBold`, and
  `Inter_700Bold` from their per-weight subpaths (1,373,004 bytes), and web
  imports no TTF: it keeps loading Inter as one CSS family from Google Fonts.
  `useResources` keeps its export and `{ loaded, error }` result, and the
  registered family names are unchanged. An app that rendered another Inter
  weight or an italic by family name (`Inter_300Light`, `Inter_400Regular_Italic`)
  was relying on a file the package never loaded; it must load that face
  itself, as before.
- **`package.json` declares `sideEffects`, so barrel imports tree-shake.**
  Without the field a bundler has to assume every module does work when
  imported, and keeps it. The field lists the one module that does,
  `state/themeStore` (its native branch loads the saved theme and starts the
  OS color-scheme listener at module load), as `./src/state/themeStore.ts` and
  `./dist/state/themeStore.js`; everything else is side-effect free, and
  module-scope `StyleSheet.create` / `createThemedStyles` calls are marked
  `/*#__PURE__*/`. A package test fails if a module gains an import-time
  statement the field does not list. Measured with esbuild (web, peers
  external), `import { Button } from "@mrmeg/expo-ui"` went from 199 modules
  (71 of this package's) and 281,990 bytes minified to 20 modules (19) and
  30,076 bytes, about what the `components/Button` deep import costs. Metro
  bundles everything reachable unless Expo's tree shaking is on
  (`EXPO_UNSTABLE_TREE_SHAKING=1`), which was already dropping unused
  re-exports and still does. Nothing to change in apps.
- **`Button` measures itself only when it can show a spinner.** Every button
  attached an `onLayout` to record its resting width, which cost a layout
  callback (a `ResizeObserver` on web) and a second render on every mount,
  but the width is only read while `loading` is true, to keep the button's
  size when its label changes under the spinner. A button that never
  receives a `loading` prop no longer measures; one that does (including
  `loading={false}`) and isn't `fullWidth` measures as before, so the loading
  state still keeps the resting width. Nothing to change in apps; a button
  whose `loading` toggles between `undefined` and `true` should pass a
  boolean to keep the width lock.
- **Web: a theme switch no longer churns every `useTheme()` consumer.** The
  two schemes' `colors` hold the same `var(--c-*)` references but were
  separate objects; they are now one shared object on web
  (`colors.light.colors === colors.dark.colors`), so `theme.colors` keeps its
  identity across a switch. `colors.light` and `colors.dark` stay distinct
  (`dark`, `navigation`, and `fonts` differ). `useTheme()` reads the theme
  store through one subscription (`useShallow`) instead of four, and the
  `<html data-theme>` / `color-scheme` write that ran as an effect in every
  consumer on every switch is one app-wide store subscription, started by the
  first consumer to mount and writing only when the resolved scheme changes.
  `useTheme()`'s return shape and values are unchanged. Consumer note: code
  that mutated `colors.light.colors` or `colors.dark.colors` on web now
  changes both schemes; brand through `setColors` instead.
- **Web `useDimensions()` shares one window store.** Every consumer added its
  own `resize` listener, set state on every resize event (a new object even
  when nothing changed, so every consumer re-rendered), and wrote the
  `mrmeg-vw` SSR cookie on mount and on every resize event. One listener now
  serves all consumers while any is mounted, consumers re-render only when the
  width or height changes, and the cookie is written once per page view and
  then 250 ms after resizing settles (a pending write is flushed when the last
  consumer unmounts). The returned fields and values are unchanged, and the
  server render and hydration pass still seed from `SsrViewportContext` (or
  the 1280 × 800 default); the real viewport now arrives in a synchronous
  re-render right after hydration instead of a passive effect. One visible
  difference, a fix: a component that mounts after hydration now reads the
  current viewport on its first render instead of rendering one frame at the
  seed width. Native still follows `useWindowDimensions`.
- `exports` entries list a repo-only `@mrmeg/source` condition first, pointing
  at `src`, and gain exact keys for the nine modules the `components/*`,
  `hooks/*`, and `state/*` patterns cannot map to a source file (a `.ts` module
  under a `*.tsx` pattern, and the reverse). Without the condition — every
  consumer toolchain — each key resolves to the same `dist` files as before.
- **`getShadowStyle` is edge-lit in dark and stronger in light.** Dark mode
  read flat: the old presets tripled a 0.04 alpha, and black at that alpha is
  invisible on a near-black base, so cards, popovers and sheets did not feel
  raised. The presets now have their own layers per scheme. In dark the raised
  presets (`subtle`, `soft`, `elevated`, `card`, `cardSubtle`, `cardHover`,
  `glass`) start with a 1px inset white top highlight (5 to 6 %), the "lit from
  above" cue, followed by black layers at real alpha, deeper and larger than
  before (`subtle` is `inset 0 1px 0 rgba(255,255,255,0.05), 0 1px 2px
  rgba(0,0,0,0.4), 0 8px 24px rgba(0,0,0,0.35)`). In light the layers keep
  their shape at about double the alpha. `base` has no highlight, and `sharp`
  and `glow` render as before. The dark boost multiplier is gone. Surface
  colors are unchanged.
- **`Button`, `Toggle` and `ToggleGroup` items have a 44pt pointer target on
  web.** react-native-web ignores `hitSlop`, so the target was the drawn box:
  28/32/40px for Button `sm`/`md`/`lg`, 32/36/40px for Toggle and ToggleGroup
  sizes. A transparent, absolutely positioned child inside the drawn box now
  extends the target vertically to `spacing.touchTarget` (44); the drawn box,
  layout and the Pressable root's rect (popover and tooltip anchors) do not
  change. On `Button` a caller `hitSlop` is honoured on web the same way
  (numbers on all four sides, insets as given; `hitSlop={0}` opts out). Native
  is unchanged.

### Fixed

- **iOS `BottomSheet` no longer clips its last row at a snap point.** Two
  causes, both fixed. The content inside the sheet padded the bottom safe-area
  inset a second time: SwiftUI already lays the hosted column out inside the
  sheet's safe area (34 pt above the home indicator on an iPhone), and inside a
  tab screen the provider context even reported the tab bar (83 pt), so
  `BottomSheet.Footer` sat up to 99 pt above the sheet's edge and the `Body`
  above it was squeezed until its last row was cut. `Body` and `Footer` now pad
  only their own spacing on iOS (Android: see the next entry). And the
  column's iOS height cap was `fraction × window height`, while `@expo/ui`
  maps `"50%"` to SwiftUI's `.fraction(0.5)` of the sheet's *maximum* height
  (the window minus the top safe-area inset minus UIKit's 10 pt gap) and pads
  the hosted column 16 pt under the native grabber; the cap now follows the
  real detent (fraction or clamped fixed height of the available height, less
  the grabber padding unless `BottomSheet.Handle` replaces the native
  indicator), so a host that does not clamp the column no longer overshoots the
  sheet by about 52 pt at 50 %.
  Verified on an iPhone 17 Pro simulator (iOS 26): a 60 % sheet with header,
  four rows and a footer shows every row and its footer 16 pt above the safe
  area. Web is unchanged.
- **Android `BottomSheet.Footer` and a footer-less `Body` no longer pad the
  navigation-bar inset a second time.** Material3's `ModalBottomSheet` already
  keeps the hosted column above the navigation bar (measured on a Pixel 6a: the
  column ends at the bar's top, and the footer sat 64 dp above the screen edge
  instead of 40), so `useSheetInsets` now zeroes `bottom` on Android as it does
  on iOS; web keeps the window inset. Footers sit 16 dp above the navigation
  bar and bodies gain the inset. Apps that hand-padded an Android sheet footer
  can drop it.
- **`Button` honours `aria-disabled` and `accessibilityState.disabled`.** A
  button with either (and no `disabled`) is announced as disabled, drawn with
  the disabled look (opacity, no shadow, no press scale or haptic), yet stays
  focusable and fires `onPress`, so the app can explain why the action is
  unavailable — ARIA's contract. Before, the kit's own `disabled={false}`
  overwrote the consumer's state on every platform (screen readers heard an
  enabled button) and apps faked the look with their own opacity. On web the
  attribute is set on the host `<button>` after mount, because react-native-web
  both overwrites `aria-disabled` from its `disabled` prop and turns a
  prop-driven `aria-disabled` into the native `disabled` attribute (no clicks,
  no focus); on a server-rendered page it appears at hydration. `disabled` and
  `loading` block presses exactly as before, and a consumer `accessibilityState`
  is merged (it no longer drops `busy`). `composeRefs` is exported from
  `@mrmeg/expo-ui/lib`.
- **Toasts clear the Dynamic Island and home indicator.** `Notification` read
  only the provider context and fell back to a fixed 20 pt when it was `null`
  (a `UIProvider` above the app's `SafeAreaProvider`, a toast host in a
  modal), putting top toasts under the island and bottom toasts over the home
  indicator; with an inset it sat flush against it. It now uses
  `useWindowInsets()` and sits `spacing.sm` (8) past the inset — 20 pt from the
  edge when there is none, as before.
- **Dialogs stay inside the safe area.** `Dialog` / `AlertDialog` centered
  their card in the full window, so the 85 % max height was 85 % of the screen;
  the centered container now pads the window insets on native.
- **A quiet web console, and a clean first server render.** Every kit
  animation passed `useNativeDriver: true`, which RN's Animated on web answers
  with "`useNativeDriver` is not supported…" per animation; they now use
  `shouldUseNativeDriver` (`@mrmeg/expo-ui/lib`, already `Platform.OS !==
  "web"`). Overlay layers in `Popover`, `Tooltip`, `Select`, `DropdownMenu` and
  the `SegmentedControl` pill passed the deprecated `pointerEvents` *prop*;
  react-native-web logs "props.pointerEvents is deprecated" for it and lazily
  `require`s its warning module inside `createDOMProps` — on the dev server's
  first SSR render of a deep route (the template's `/` and `/showcase`) that
  module load overflowed the stack and the page fell back to client rendering.
  They now set `style.pointerEvents`. `AnimatedView` still accepts the
  `pointerEvents` prop but folds it into `style`; a source-contract test
  (`src/__tests__/webConsoleContracts.test.ts`) keeps both out of the kit.
- **`ToggleGroup` items no longer put `aria-checked` on a `button`** on web:
  the rn-primitives web item hard-codes `role='button'` before spreading
  props, so Radix's radio role was lost while its `aria-checked` survived. The
  kit now passes the role explicitly (see Added).
- **`TextInput`'s password eye icon is decorative** on every platform — the
  Show/Hide password button already carries the name — instead of an unnamed
  image inside a button. The eye and clear buttons are also at least
  `spacing.minTarget` (24 px) square instead of their 20 px glyph.
- **`Tabs` triggers were 16 px tall on web.** The trigger declared `height` but
  also `flex: 1` inside its column-direction wrapper, whose 0% basis in a parent
  of indefinite height collapsed it to the text; every `underline` tab list was
  a 16 px target. The trigger now stretches across the wrapper instead.

- **`PopoverContent` keeps its surface under a caller `style`, opens where there
  is room, and scrolls when tall.** Fixes four defects apps had to work around
  in tall or multi-column popover panels:
  - A `style` replaced the whole surface (the props spread came after the
    package style), so `style={{ padding: 16 }}` left a see-through card. The
    caller's style now merges over the background, border, radius and shadow.
  - On native the primitive never flips `side`; it clamps an oversized card to
    the raw screen edge (no insets), so a popover opening up from a trigger
    near the top sat under the status bar and one opening down from a trigger
    near the bottom covered its own trigger. `side` is now a preference: the
    card opens on the other side when its content does not fit and there is
    more room there, is capped to the room between the trigger and the safe
    area, and scrolls inside the cap. `insets` default to the safe area.
  - A ScrollView inside the card never dragged on iOS: the primitive's content
    claims the JS responder so presses do not reach the close-on-press
    `Overlay` that wrapped it, and RN iOS will not drag a ScrollView while an
    ancestor is the JS responder (`RCTScrollViewComponentView`
    `_shouldDisableScrollInteraction`). On native the `Overlay` now sits behind
    the card instead of around it and the card claims nothing, so any
    ScrollView inside scrolls; presses on blank space in the card still do not
    close it. The native-driven fade wrapper is non-collapsable, since without
    it the wrapper sometimes stayed at opacity 0 on iOS once the card relaid
    out.
  - On web the primitive's content has no size cap, so a wrapping row (two
    columns of `width: "50%"` items) laid out at the sum of its items' widths,
    769 px in a 390 px viewport. The card is now capped to Radix's
    `--radix-popover-content-available-width` / `-height`.
  Verified with the showcase's new "Tall and wide content" row on the iPhone 17
  Pro Max simulator (iOS 27): a `side="top"` trigger near the top opens below;
  mid-screen, where neither side fits, it stays on top capped between the safe
  area and the trigger; a drag that starts on a text row scrolls it (offset 0 →
  69%, it stayed at 0 before); the `Switch` inside toggles; a tap on blank space
  keeps it open and an outside tap closes it; ten consecutive opens rendered.
  Android emulator (Pixel 10, API 36): the tall card opens below capped to the
  room and scrolls, the `Switch` toggles, an outside tap closes it, and the
  wide row stays inside the screen. Web (`bun run build`, 390×844 and
  1280×800): the wide row stays inside the viewport, the tall card is capped
  and scrolls to its last row, the surface is opaque with its border, and no
  console errors.

- **`Dialog` and `AlertDialog` keep their fields and footer above the keyboard
  on Android.** 0.27.1 gave the dialog its own keyboard avoidance on iOS only:
  Android renders dialog content through the primitive `Portal` into
  `UIProvider`'s `PortalHost`, a sibling of the root `KeyboardAvoidingView`, so
  nothing padded it, and with `KeyboardProvider` above `UIProvider` the RN root
  does not shrink for the keyboard either (keyboard-controller consumes the IME
  insets), so a dialog with a focused field stayed centered behind the keyboard.
  `DialogKeyboardAvoidance` now wraps the centered container in the package
  `KeyboardAvoidingView` (`behavior="padding"`, `keyboardVerticalOffset={0}`)
  on Android as well as iOS: keyboard-controller observes the main window's IME,
  which is where the portal-hosted dialog lives, so the container shrinks by the
  keyboard height and the card (capped at 85% of what is left) recenters above
  it. `useKeyboardAvoidance()` is now `true` inside dialog content on Android,
  so a `DismissKeyboard` there adds no second layer; do not wrap dialog content
  in another `KeyboardAvoidingView`. Device-verified on a Pixel 6a (Android 16,
  `@expo/ui` 58.0.2, `KeyboardProvider` above `UIProvider`) with the showcase
  `Dialog` form variant: before, the card stayed centered and its footer sat
  under the keyboard; after, focusing either field moves the card up (title
  from 35.5% to 16.8% of the screen height), both fields and the Cancel /
  Start footer stay above the keyboard, typing lands, and the card recenters
  when the keyboard hides. Cancel and Start fire on the first tap with the
  keyboard up, the fieldless `Dialog` and an `AlertDialog` render as before,
  and a dialog opened from a screen wrapped in `DismissKeyboard` lands at the
  same positions (one shift, not two). Web is unchanged (no software keyboard,
  no avoidance owner).
- **A tap on dead space inside `Dialog` / `AlertDialog` content dismisses the
  keyboard (iOS, Android).** With a dialog field focused, tapping the card's
  padding, a label or the gap between fields and footer left the keyboard up:
  the iOS `Modal` and the Android portal tree
  sit outside any app-level `DismissKeyboard`, and the dialog mounted no
  boundary of its own. `DialogContent` and `AlertDialogContent` now carry the
  package tap-away boundary (`useKeyboardDismissResponder`, the one
  `DismissKeyboard` and `BottomSheet.Content` use). `Close`, `Action`,
  `Cancel`, buttons and fields win the negotiation and fire on the first tap, a
  tap that begins on a package `TextInput` is left to the field, and the
  boundary dismisses on release of an otherwise unclaimed single-finger tap
  within 10 logical units through the focused field's own blur handle, with a
  `KeyboardController.dismiss()` fallback for RN or third-party inputs. Where it
  sits follows the primitive: `@rn-primitives/dialog`'s native content claims
  every touch inside the card (so the backdrop's close-on-press never fires
  there), and that claim ends the negotiation before any ancestor is asked — a
  boundary on the centered container never armed for a card tap (Pixel 6a, this
  branch's first device check: dead-space taps left the keyboard up). `Dialog`
  therefore carries the boundary on the card itself and keeps the primitive's
  claim; `AlertDialog`, whose primitive content claims nothing, keeps the
  never-claiming boundary on its centered container, which also covers its
  backdrop. A `Dialog` backdrop tap still closes the dialog through the
  primitive `Overlay` and drops the keyboard with it. Nothing new is added
  inside the card, so its `gap` layout is unchanged. Device-verified on the
  Pixel 6a (Android 16, `@expo/ui` 58.0.2): with the odometer field focused, a
  tap on the description text hid the keyboard, the dialog stayed open and the
  card recentered; Cancel closed the dialog on the first tap with the keyboard
  up. Web is untouched (no software keyboard; the boundary returns no handlers
  there).
- **`syncThemeFromEnvironment()` and `startSystemThemeListener()` are safe to
  call more than once.** Every call after the first returned the same stop
  function, so the first caller to clean up removed the OS color-scheme
  listener for everyone, a cleanup run twice could orphan a later caller's
  listener and let the next call stack a second one, and on native an app's
  `useEffect(() => syncThemeFromEnvironment(), [])` cleanup (StrictMode's
  double effects included) removed the listener the package installs at
  startup. Calls now share one listener, each returns its own idempotent
  release, and the listener is removed when the last holder releases; the
  package's native startup hold is never released. Consumer note: a release
  now drops only that call's hold, so code that relied on one stop function
  ending OS tracking for every caller must release each call. The web setup
  (`getThemeCssVariables()` in `+html.tsx`, `syncThemeFromEnvironment()` in a
  root effect) is now documented in the README and `LLM_USAGE.md`; `UIProvider`
  still does not call it, so apps that skip it keep their current appearance.
- **Every package component and hook now compiles under the React Compiler.**
  The compiler skipped any function that read or wrote a ref during render,
  mutated a hook result, or used syntax it can't lower, and 134
  `react-hooks/refs` plus 4 `react-hooks/immutability` findings covered
  `Drawer`, `TextInput` (native), `Notification`, `Progress`, `RadioGroup`,
  `Skeleton`, `Switch`, `Tabs`, `Accordion`, `Checkbox`, `BottomSheet`, the
  Android text field, `keyboardDismiss`'s hooks, `useStaggeredEntrance`, and
  `useScalePress` (so every `Button`); computed default props,
  `try`/`finally`, and a reassigned captured counter kept `Drawer`,
  `KeyboardAvoidingView`, `UIProvider`, `Notification`, `ToggleGroup`, and
  `useResources` out as well. Animated values are created once through a
  lazy initializer instead of `useRef(new Animated.Value(x)).current` (which
  also allocated and discarded a value every render), "latest value" refs are
  synced in a layout effect, animations that started during render start in
  a layout effect before the frame paints, and render-time latches are state.
  `Notification` reads `globalUIStore` through zustand's `useStore`: the
  compiler recognizes hooks only by a `use` prefix, so a bare
  `globalUIStore()` call would be cached and skipped on the next render
  (React error #311), and a package test now rejects such calls. Behavior is
  unchanged; apps whose bundler runs the compiler over the package now get
  memoized components. Apps compiling their own components should read
  `globalUIStore` the same way.

- **Built output resolves under Node ESM and `moduleResolution: nodenext`.**
  The build left 97 relative imports in the `.d.ts` files extension-less, which
  NodeNext cannot resolve: `skipLibCheck` hid the errors and the symbols behind
  them became `any`. They now carry `.js` or `/index.js`. In the JavaScript, the
  15 imports of dotted module names (`./StyledText.context`,
  `./iconRegistry.generated`) kept no extension because `.context` read as one;
  they now end in `.js`, so Node can load `components/*` outside a bundler.
  Platform-split imports (`./keyboardController`, `./nativeTextField`) stay
  extension-less, as Metro needs. Nothing to change for consumers.

- **`SegmentedControl` stops its sliding pill when it unmounts** (web, Android
  JS driver): the slide started in an effect with no cleanup, so its animation
  frames outlived the control and a Jest suite that rendered it logged "You are
  trying to access a property or method of the Jest environment after it has
  been torn down" 76 times, which fails `--runInBand` runs. The next selection
  also stops the previous slide before starting its own; nothing visible changes.

### Documentation

- **`Button.Icon` documents and tests its `component` prop.** `Icon` has taken
  a component through `component` (any `LucideIcon`) since before 0.26, and
  `Button.Icon` forwards every `Icon` prop, so `<Button.Icon component={House} />`
  already rendered with the button's label color; the docs only showed `name`,
  and two doc comments showed an `as` prop that never existed. The README,
  `LLM_USAGE.md`, and those comments now use `component`, and tests pin that a
  real Lucide export type-checks for both and renders sized, colored, and
  decorative exactly like a named icon. No API change: `component` is the name
  the package already used, so there is no `as` alias.

## [0.27.1]

### Fixed

- **`BottomSheet.Content` paints no fill of its own; the native surface set
  through `backgroundStyle` is the sheet's only background.** `@expo/ui`'s iOS
  sheet lays the hosted RN column out 16 pt below the sheet's top edge while the
  native grabber is shown, so the column's own card fill covered everything
  below that line and the strip behind the grabber showed the native
  `presentationBackground` alone. Opaque theme colors matched and hid the seam,
  but a translucent card, or a translucent `backgroundStyle`, read as two layers
  below the line and one above it: a differently shaded band behind the grabber
  in every app with a glass-style sheet (iPhone 17 simulator, iOS 27, `@expo/ui`
  58.0.2, 60% card: strip 30,30,32 over a 24,24,27 body; one continuous
  30,30,32 surface from the rim down after the change). Web (vaul panel) and
  Android (`containerColor`) already paint the surface natively, so the column
  fill was redundant there too. `backgroundStyle={{ backgroundColor:
  "transparent" }}` no longer needs a `style` clearing the column; content sits
  directly on the transparent surface, so add a fill inside the content if a
  card behind it was intended.
- **iOS `Dialog` and `AlertDialog` present through React Native's `Modal`, so
  `@expo/ui`-hosted controls inside them mount and take focus.** Both dialogs
  rendered through react-native-screens' `FullWindowOverlay` on iOS, which adds
  its container straight to the `UIWindow` with no `UIViewController` above it.
  `expo-modules-core`'s `ExpoSwiftUI.HostingView` attaches its
  `UIHostingController` only when `reactViewController()` finds a parent
  controller and otherwise removes the SwiftUI view, so every hosted control
  inside a dialog — the package `TextInput`, and `Slider` / `SegmentedControl`
  — was a zero-height box: no editable accessibility element, no focus, no
  keyboard (seen on the iOS 27 simulator on 0.27.0, and reproduced in the
  template's `Dialog` `form` variant, where the
  accessibility tree listed only the two field labels and a tap raised no
  keyboard, while the same content mounted and focused with the overlay
  replaced by a Fragment — but then did not move for the keyboard, because the
  portal host sits outside `UIProvider`'s root avoidance). `DialogContent` and
  `AlertDialogContent` now present through a transparent, unanimated
  `overFullScreen` `Modal` on iOS, rendered inline where the dialog sits in
  the tree instead of through the portal host: RN presents a `Modal` from the
  view controller nearest its host view, so a portal-hosted `Modal` presents
  from the root controller and silently fails while a native stack modal or
  sheet is up (device-verified — the trigger reported expanded, nothing
  appeared), while the inline one presents from the screen, native stack modal
  or sheet that contains the dialog and stacks above it (device-verified over
  a `presentation: "modal"` route). `portalHost` is honored on Android and web
  only, and a `Dialog` placed inside `FullWindowOverlay`-hosted content
  (`Drawer`, `Popover`, `Select`, `DropdownMenu`, `Tooltip`) has no view
  controller to present from on iOS — render it at screen level and open it
  from the item's `onPress`. The platform close request (`onRequestClose`)
  reaches the root's `onOpenChange(false)`. The Modal is
  outside the root keyboard avoidance, so the dialog owns it there: the
  centered container is wrapped in the package `KeyboardAvoidingView`
  (`behavior="padding"`), the card recenters above the keyboard, and
  `useKeyboardAvoidance()` is `true` inside dialog content — do not wrap dialog
  content in another `KeyboardAvoidingView`. Device-verified on iOS 27: the
  first tap on each field focuses it, the keyboard appears, typing lands, and
  both fields and the footer stay visible. Android and web keep the inline
  portal-host tree unchanged; there the portal host is still outside the root
  avoidance, so an Android dialog does not avoid the keyboard yet (follow-up).
  `Drawer`, `Popover`, `Select`, `DropdownMenu` and `Tooltip` still render
  through `FullWindowOverlay`, so hosted controls inside those do not mount on
  iOS either (follow-up).
- **Android `BottomSheet` names the host requirement its keyboard avoidance
  depends on.** 0.27.0 said Material owns Android avoidance. That is true for
  the window and, on `expo-modules-core` >= 57.0.4, for the hosted column too:
  Material3's `ModalBottomSheet` shrinks the sheet with `imePadding()`,
  `@expo/ui`'s `RNHostView` re-reports its Compose size to the shadow tree, and
  the `flexGrow: 1, height: 0` column follows, so `Footer` and the tail of
  `Body` stay above the keyboard and `Body` scrolls. `expo-modules-core`
  <= 57.0.3 flushed that report only from a pre-draw listener on the activity
  window, which does not draw while the sheet's own dialog window animates the
  IME, so the column kept its detent height until the activity redrew
  (expo/expo#47778, fixed by expo/expo#47810 in 57.0.4 and 58.0.0; no 56.x
  release has it). That caused a clipped `Footer` on
  Expo 57 with core 57.0.3, and background/resume "fixing" it. The package adds
  no inset or height of its own — nothing in JS can observe a size the shadow
  tree never received — and instead warns once in development on Android when
  the native core compiled into the app is older (`globalThis.expo`'s
  `expoModulesCoreVersion`), and the docs state the floor: `npx expo install
  --fix` (or `bun update expo-modules-core`), then rebuild. iOS and web are
  untouched.
- **Android state surfaces no longer re-parent their children on a
  `disabled` / `pending` / `checked` flip.** `Button` (surface and content),
  `TextInput`, `Slider`, `InputOTP` and the `Switch` labels express state as
  `opacity` on a plain `View`. On Fabric a View whose only stacking-context
  prop is that opacity has its children hoisted into the parent while the
  opacity is 1 and pulled back under it when the opacity changes, and a flip
  that raced a navigation pop crashed with `addViewAt: cannot insert view …
  View already has a parent` (seen on a Pixel 6a). Those Views now set
  `collapsable={false}` on Android so the native tree shape is fixed across
  state. iOS and web are unchanged. `stateSurfaceProps()` from
  `@mrmeg/expo-ui/lib` is the same guard for app-owned surfaces; RN's
  `Pressable` already pins itself, so `Pressable`-based controls need nothing.

- **`BottomSheet` names the ancestor `ScrollView` that swallows the first tap
  on a sheet control while a sheet field is focused (Android).** Sheet content
  is drawn in the Material dialog window but stays in the screen's React tree,
  and React Native's responder negotiation walks that tree: a `ScrollView`
  around the `BottomSheet` on the default `keyboardShouldPersistTaps="never"`
  claims a tap on `Footer` (or any sheet control) in the capture phase once a
  field is focused — RN's `Keyboard` reports the sheet's IME from the activity
  root — and blurs the field on release, so the keyboard closes and `onPress`
  never runs (Pixel_10 / API 36, `@expo/ui` 58.0.2: 0 of 3 Footer taps fired
  inside a default `ScrollView`, 3 of 3 inside
  `keyboardShouldPersistTaps="always"` or a plain `View`; `Body`'s own `always`
  covers only ScrollViews inside the sheet). Nothing inside the tree can preempt
  a capture-phase claim,
  so `BottomSheet.Content` now warns once in development on Android when a
  touch starts on its column without having reached the column's own capture
  handler while a package `TextInput` holds focus — the exact signature of that
  claim — and the docs state the remedy: `keyboardShouldPersistTaps="always"`
  (or `"handled"`) on scroll views that contain a sheet, or `DismissKeyboard`,
  which already sets it. The tap-away boundary itself is unchanged; iOS and web
  are untouched.

## [0.27.0]

### Changed

- **`StyledText` is non-selectable by default on Android.** RN implements
  `selectable` with `TextView.setTextIsSelectable(true)`, which makes the label
  focusable-in-touch-mode, so a tap on any default `StyledText` next to a
  focused `TextInput` moved view focus to the label and hid the keyboard,
  forcing apps to work around it per label. The
  Android default is now `false`; pass `selectable` to opt copyable content in.
  iOS and web keep `true`, an explicit `selectable` prop still wins everywhere,
  and `TextSelectabilityContext` still overrides the platform default. Consumers
  can drop `selectable={false}` added only to keep the Android keyboard up;
  keeping it on control chrome is harmless and still recommended for iOS/web.
- **`BottomSheet.Content avoidKeyboard` is documented as platform-owned, with
  the iOS behavior verified on device.** The prop stays accepted-and-ignored,
  like `swipeEnabled` and `dismissKeyboardOnDrag`. On iOS (iPhone 17 Pro, iOS
  27, `@expo/ui` 58.0.2) UIKit's sheet presentation keeps the hosted RN column
  above the keyboard by itself: a 45% sheet is lifted whole (its column shrinks
  393 → 363 pt), a 92% sheet is shrunk in place (700 → 468 pt), and in both
  cases the column's bottom edge lands at the keyboard's top, so `Footer` and
  the tail of `Body` sit 50 pt (`spacing.md` + home-indicator inset) above the
  keyboard and a long `Body` scrolls. The package therefore adds no inset, and
  none could be correct from JS: `measureInWindow` inside the `layoutRoot`
  sheet host reports host-relative coordinates (the 45% column read bottom 409
  while sitting at screen y 546), and a window-height estimate would lift a
  lifted sheet twice. Android: Material3's `ModalBottomSheet` owns avoidance
  (no JS keyboard signal exists inside the Compose dialog window: RN reads IME
  insets from the main root view, and keyboard-controller watches only the
  main window and RN `Modal` dialogs). Web: none. Never nest a
  `KeyboardAvoidingView` inside a sheet.

### Fixed

- **`TextInput` no longer forwards the Android mount blur.** Compose reports
  `isFocused=false` when the field is first composed and the Android field
  forwarded it as `onBlur`, so forms validating on blur showed "required"
  errors before the user typed anything, forcing apps to gate it in
  app code. `onBlur` now fires only after the field has reported focus, and a
  repeated blur with no focus in between is dropped too. Android only; iOS and
  web are unchanged. Consumers can drop touched-field guards added for this.
- **`BottomSheet.Body` no longer swallows the first tap on its controls while a
  sheet field is focused on iOS.** `Body`'s `ScrollView` now sets
  `keyboardShouldPersistTaps="always"` (before `{...props}`, so an explicit
  consumer value still wins). Without it RN's default `never` policy claimed the
  tap in the capture phase whenever a registered field was focused and the
  keyboard was visible, then blurred the field on release, so chips, buttons,
  tabs and field-to-field handoff inside `Body` needed a second tap. The
  `BottomSheet.Content` column boundary already owns tap-away dismissal, so
  dead-space taps inside `Body` still dismiss on release and a short drag still
  does not. Android >= 30 was already unaffected: RN reads keyboard insets from
  the main root view, and the Material sheet is its own window, so RN's policy
  never armed there.

## [0.26.0]

### Changed

- **`Icon` renders Lucide.** `<Icon name>` draws `lucide-react-native` SVGs
  instead of the `@expo/vector-icons` Feather font. Lucide is a maintained
  superset of Feather in the same 24px, 2px round-stroke style, so glyphs look
  the same, but the set is ten times larger and nothing is loaded as a font.
  `IconName` is now the union of kebab-case Lucide names in the package
  registry (`src/components/icon-names.json`, generated into
  `iconRegistry.generated.ts` by `bun run ui:icons`); only those icons ship in
  the bundle. The `component` escape hatch is unchanged and accepts any
  `LucideIcon` (`CustomIconComponentProps.style` is a view style). Names Lucide
  renamed, which consumers must update: `alert-circle` → `circle-alert`,
  `check-circle` → `circle-check-big`, `x-circle` → `circle-x`,
  `alert-triangle` → `triangle-alert`, `help-circle` → `circle-question-mark`,
  `edit` → `square-pen`, `edit-2` → `pen`, `edit-3` → `pencil`,
  `sliders` → `sliders-horizontal`, `grid` → `layout-grid`, `home` → `house`,
  `unlock` → `lock-open`, `trash-2` → `trash`, `tool` → `wrench`,
  `layout` → `panels-top-left`, `bar-chart-2` → `chart-no-axes-column`,
  `plus-circle` → `circle-plus`, `stop-circle` → `circle-stop`,
  `more-vertical` → `ellipsis-vertical`, `more-horizontal` → `ellipsis`,
  `sidebar` → `panel-left`, `smile` → `face-slightly-smiling`. Brand glyphs
  (`github`, `chrome`, `facebook`, `instagram`, `linkedin`, `twitter`) have
  no Lucide equivalent; pass your own SVG through `component`. Every other
  Feather name resolves unchanged. A name outside the registry is a type error.

### Removed

- **`@expo/vector-icons` is no longer a dependency**, and `useResources` no
  longer loads or registers an icon font. `ensureIconFontRegistered` is gone:
  SVG icons render in export-time HTML as `<svg>`, so the hydration fix it
  existed for has nothing left to fix.

### Added

- **Peers `lucide-react-native` (`>=1.46 <2`) and `react-native-svg`
  (`>=15 <16`).** Install `react-native-svg` with `npx expo install` so it
  matches your SDK. They are peers, not dependencies, so an app that imports
  Lucide components for `<Icon component>` shares one copy.
- **`icons.names` in `dist/design-system.json`**, the registry's name list, so
  `@mrmeg/eslint-plugin-expo-ui` can validate icon names against an installed
  release (a lint rule is a follow-up). `schemaVersion` stays `1`.

### Fixed

- **Popover, DropdownMenu, Select, and Tooltip content receives Android
  touches.** The fade wrapper between each overlay and its absolutely
  positioned content now fills the overlay with `pointerEvents="box-none"`, so
  the card is inside its parent's bounds. Android dispatches `ACTION_DOWN` and
  accessibility traversal only to children inside their parent's bounds, so
  native controls (`Switch`, `TextInput`) inside a `PopoverContent` ignored
  taps and the content was missing from the accessibility tree. Tap-away still
  closes.
- **Sheet taps reach controls while the keyboard is up.** `BottomSheet.Content`
  no longer mounts an absolute-fill "Dismiss keyboard" overlay that swallowed
  the first tap on every button, tab and field inside the sheet. It spreads the
  same release-based tap-away boundary `DismissKeyboard` uses onto its content
  column: the boundary never claims the touch, an unclaimed dead-space tap
  dismisses on release only, drags and multitouch do not dismiss, and presence
  still comes from the focus registry so it works in the sheet's isolated
  native window.
- **`dismissKeyboard()` clears the focus registry immediately.**
  `dismissKeyboardFocusedInput()` blurs the registered field and drops its
  registration in the same call instead of waiting for a native blur callback
  that may never arrive (submit handlers, isolated sheet window, iOS
  secure/plain handoff), so no stale focus presence survives a dismissal. A
  field that takes focus during the blur keeps its registration.
- **Android sheet bodies fill the rendered sheet.** The content column's
  `maxHeight` cap (last snap point as a window percentage) now applies only
  off Android, where the iOS SwiftUI host needs it; Material's
  `ModalBottomSheet` ignores percentage snap points and its host already bounds
  the column, so a `55%` sheet no longer shows a blank strip below a capped
  `BottomSheet.Body`.
- **Android secure fields declare a password keyboard.** `TextInput` with
  `secureTextEntry` now reports `textPassword` to the IME (or `numberPassword`
  for the `number-pad`, `decimal-pad`, `numeric` and `phone-pad` keyboards), so
  Gboard shows no suggestion strip and learns nothing typed; autocorrect is off
  and capitalization is `none` unless the props say otherwise. Revealing the
  text with the eye toggle keeps the password keyboard and only drops the
  masking, so focus, selection and the input connection survive exactly as in
  0.25.1. The Android field is now package-owned — a port of `@expo/ui` 58.0.2's
  universal Android `TextInput` on top of `@expo/ui/jetpack-compose`'s
  `BasicTextField` — because the universal field offers no way to set Compose's
  password keyboard type. iOS keeps `@expo/ui`'s universal field.

## [0.25.1]

### Fixed

- **Android password toggles retain the native field.** The secure/plain Host
  keys previously replaced the Compose field on every eye press, leaving the
  keyboard visible but disconnecting subsequent typing. Android now changes
  password transformation on one mounted Host/input/ref, preserving focus,
  selection, and the input connection. iOS retains its two-field handoff.
- **Non-scrolling drags no longer trigger tap-away dismissal.** `DismissKeyboard`
  gives its boundary sole tap-dismiss ownership (`keyboardShouldPersistTaps="always"`)
  instead of letting RN ScrollView independently blur a registered hosted field
  on release. Both tap-away dismissal and text-surface focus check final travel
  even when move events are missed, and cancel multitouch. Actual scrolling still
  dismisses through the existing platform-specific scroll behavior.

Consumer note: raw `Pressable` labels made from `StyledText` must set
`selectable={false}`. On Android selectable label text can take native focus from
an input even when the press handler does not dismiss. The template's auth
controls and standalone scroll shell are corrected separately in app code;
updating this package does not update a consuming app's copied forms.

### Changed

- **`spacing.radiusMd` is 10 instead of 12.** Buttons, inputs, selects, toggles,
  tabs, menus, popovers, tooltips, list items and every other component on the
  default radius render slightly squarer. `radiusSm` (8) and `radiusLg` (14) are
  unchanged, so the scale still increases monotonically. Apps that want the old
  look can pass `borderRadius: 12` through `setShape` or a `style` override.

## [0.25.0]

### Added

- **The build emits a design-system manifest.** `dist/design-system.json`
  (`schemaVersion: 1`) carries the spacing, radius and icon scales, the palette,
  the theme colors, the font variants, and every component's variant and size
  values, exported as `@mrmeg/expo-ui/design-system.json`.
  `@mrmeg/eslint-plugin-expo-ui` loads it when the design-system sources are not
  on disk, so the design-system rules work against an installed release instead
  of only inside the template repo. Adding an export means the next release is a
  minor bump.

### Changed

- **Peer ranges include Expo SDK 58.** `expo`, `expo-font`, `expo-haptics` and
  `@expo/ui` now accept `>=56 <59` (58 pre-releases included), `react-native`
  accepts `>=0.85 <0.89` (0.88 release candidates included), and
  `react-native-gesture-handler` accepts `>=2.30 <4`. SDK 56 and 57 apps stay
  in range; nothing else about the install changes for them.
- **`StatusBar` no longer sets an Android background color or translucency.**
  React Native 0.88 removed `backgroundColor`, `translucent` and their setters.
  Edge-to-edge has been mandatory since SDK 54, under which the bar was already
  transparent and translucent, so this is a no-op on every supported SDK. The
  component now only applies the theme-driven bar style.

## [0.24.0]

### Fixed

- **Tap-away keyboard dismissal no longer steals taps from controls.**
  `DismissKeyboard` used to call `KeyboardController.dismiss()` in the responder
  *capture* phase on touch start, for any touch outside a cached rectangle of
  the focused field. That rectangle went stale as soon as keyboard avoidance
  shifted the form, and the dismiss collapsed the layout under the finger, so
  the password eye toggle, tapping straight into another field, and double-tap
  text selection all closed the keyboard. The wrapper now mirrors RN's
  `keyboardShouldPersistTaps="handled"` for native fields: it never claims the
  touch, lets Pressables and text inputs win the responder negotiation, and
  dismisses on release only when nothing else took the tap and the finger did
  not move. Tapping a button keeps the keyboard open; tapping another field
  hands focus over natively.
- **Native `TextInput`: the whole painted box now focuses the field.** The
  SwiftUI `TextField` only hit-tests its text line (about 17pt of a 33pt `md`
  box), so taps on the box's vertical padding were silent no-ops that read as
  "the keyboard needs a second tap". The surface now focuses the field on
  release of a tap nothing else claimed, and gains vertical `hitSlop` up to the
  44pt touch-target guideline without changing the visual size.
- **Native `TextInput`: the password eye toggle keeps the keyboard on iOS.**
  `@expo/ui` renders `secureTextEntry` as a different native view, so flipping
  it remounted the field unfocused and the keyboard dropped. While the field is
  focused, the toggle now keeps the old view mounted until the new one has
  taken first responder, so UIKit hands the keyboard over instead of dismissing
  it. A second tap during that handoff is applied once it settles instead of
  dropping the keyboard. iOS also clears a secure field's text on the first
  keystroke after it regains first responder, which made "hide, keep typing"
  erase the password; the field now restores the text and appends the
  keystroke. Android toggles in place and was unaffected.

### Added

- **`useKeyboardDismissResponder()`** returns the touch-handler props behind
  `DismissKeyboard`, for apps that mount their own boundary. Nesting is safe:
  the innermost boundary owns each touch.
- **`dismissKeyboard()`** resigns the focused native field (falling back to
  `KeyboardController.dismiss()` for RN or third-party inputs). Call it from
  submit handlers, since buttons no longer dismiss implicitly.
- **`markTextInputTouchStart`** is the `onStartShouldSetResponder` handler the
  package `TextInput` uses to tag its touches; custom native-field wrappers can
  reuse it to opt into the same exemption.

### Changed

- **`DismissKeyboard` lets a drag hide the keyboard**:
  `keyboardDismissMode="interactive"` on iOS and an explicit dismiss on drag
  start on Android, where RN's `on-drag` only knows RN inputs.
- **`keyboardFocusRegistry` no longer tracks layouts.** The internal module's
  `setKeyboardFocusedInputLayout` / `clearKeyboardFocusedInputLayout` /
  `getKeyboardFocusedInputLayout` / `isTouchInsideKeyboardFocusedInput` are
  replaced by `setKeyboardFocusedInput(token, blur)` /
  `clearKeyboardFocusedInput(token)`. The presence and blur APIs
  (`hasKeyboardFocusedInput`, `subscribeKeyboardFocus`,
  `dismissKeyboardFocusedInput`) are unchanged.

## [0.23.0]

### Added

- **Density tokens.** `spacing` gains `smd` (12) and `mdl` (20) scale steps plus
  semantic layout tokens: `screenPadding`, `sectionSpacing` (now 24),
  `cardPadding`, `dialogPadding`, `rowPaddingY`/`rowPaddingX`, `rowGap`,
  `rowMinHeight`, and `formRowMinHeight`. Components read these so a single
  retune shifts the whole library's density.

### Changed

- **Compact surfaces and rows.** `Card` header/content/footer padding drops
  from 24 to 16 with a 16px title. `Item` rows use 10/16 padding and a 12px
  gap, with a 40px visual min height on web while native keeps the 44pt touch
  target. `Checkbox` and `RadioGroup` rows are 32px on web (native unchanged).
  `Dialog`/`AlertDialog` padding is 20, `StatCard` padding is 16,
  `EmptyState` vertical padding is 32, and `Accordion` triggers use 12px
  vertical padding.
- **Dialog spacing is symmetric.** `DialogContent` and `AlertDialogContent`
  space their children with a 16px gap instead of fixed header/footer
  margins, so a header-only dialog no longer reads bottom-heavy.

### Fixed

- **Dialog could not be dismissed on web.** The web overlay primitive wrapped
  the backdrop in a react-native-web `Pressable` whose click handler stopped
  propagation, so outside presses (mouse and touch) and Escape never reached
  Radix. `DialogContent` now renders the overlay `asChild` on web; native is
  unchanged.

## [0.22.0]

### Added

- **CSS-variable theming on web.** On web, every semantic theme color
  (`theme.colors.*`) now resolves to a CSS custom property
  (`var(--c-<kebab-token>)`) instead of a literal hex string, so styles built
  from the theme — including the HTML shells baked at export time — re-theme
  purely in CSS when `html[data-theme]` changes. Native platforms keep
  literal values. New exports from `constants`:
  - `getThemeCssVariables(overrides?)` — the `--c-*` (and companion
    `--c-*-rgb` triplet) definitions per scheme, for embedding in an app's
    `+html.tsx` global `<style>`. Accepts per-scheme brand-color overrides.
  - `rawThemeColors.light/.dark` — the literal hex/rgba maps on every
    platform, for sinks that cannot take `var()` (e.g.
    `<meta name="theme-color">`).
  - `resolveRawColor(color, scheme)` — maps a `var(--c-*)` theme color back
    to the given scheme's literal value; literal inputs pass through.
- **`withAlpha` is exported standalone** (in addition to the `useTheme`
  return) so module-scope style factories can import it. It understands
  `var(--c-*)` inputs and rewrites them onto the `--c-*-rgb` triplet
  (`var(--c-unset, rgba(var(--c-x-rgb), a))` — the never-defined outer
  variable makes react-native-web's compiler pass the value through), staying
  pure CSS that re-themes with the variable. Hex-suffix alpha concatenation
  (`theme.colors.x + "15"`) does not work with `var()` colors — use
  `withAlpha(theme.colors.x, 0.08)`.

### Changed

- The contrast helpers from `useTheme` (`getContrastingColor`,
  `getContrastRatio`, `getTextColorForBackground`) resolve `var(--c-*)`
  inputs to the active scheme's literal value before parsing, and
  `getContrastingColor` returns the winning candidate as originally passed
  (a `var()` input stays a `var()` output).
- The React Navigation theme maps (`colors.<scheme>.navigation`) stay
  literal on web as well as native: @react-navigation internals parse their
  theme colors with a color library, which cannot take `var()` references.

## [0.21.1]

### Fixed

- **Exported web HTML renders icon glyphs, fixing React hydration error
  #418 on every cold load.** `useResources` registers the Feather icon font
  per render scope during `expo export`'s Node rendering
  (`ensureIconFontRegistered`), so the static shell emits the glyph and its
  font styles. Previously the shell contained an empty icon text node while
  the client's first render (font pre-loaded at module scope) contained the
  glyph — React 19 threw #418 and regenerated the tree on every cold load.
  The same mechanism existed during the request-time SSR era and was removed
  with it; static export needs it too.

## [0.21.0]

### Added

- **`Carousel` dots are pressable and scroll to their slide.** Each dot is a
  `Pressable` that jumps the scroller to its page (animated) and reports the
  new index through `onIndexChange`. The `tablist`/`tab` roles and `selected`
  state the dots already carried are now honest: a screen reader that
  announced N activatable tabs can finally focus and activate them, and on web
  each dot is a keyboard tab-stop.

  The visible dot stays 8px. The press target is a 24px wrapper plus vertical
  `hitSlop` (44px total), and the row's `gap` moved into that wrapper so
  neighboring targets sit flush with no dead strip between them. The slop is
  vertical-only so a tap can't be ambiguous between two dots.

  The selected dot also sets `aria-selected` explicitly: react-native-web
  never maps `accessibilityState` to the DOM, so on web the tabs previously
  exposed no selected state at all. Native maps `aria-selected` back into
  `accessibilityState`, so the two props agree.

- **`Label` accepts `htmlFor`.** `@rn-primitives/label`'s web build only emits a
  real `<label for="…">` — the thing that actually associates a label with an
  input and makes clicking the label focus it — when `htmlFor` is passed, and
  `Label` never forwarded it. No consumer could produce an associated label.
  `htmlFor` now reaches the primitive's `Text`, which is where the prop is
  declared and where the web build consumes it. Native ignores it, matching the
  primitive.

  Association takes **two distinct ids**:

  ```tsx
  <Label nativeID="email-label" htmlFor="email-input">Email</Label>
  <TextInput nativeID="email-input" />
  ```

  `nativeID` is the label's own id (react-native-web maps it to `id`; on native
  it's what a control's `accessibilityLabelledBy` points at). `htmlFor` is the
  input's id.

### Changed

- **`Carousel` re-clamps its active index when `children` shrink.** The index
  was seeded once, so removing slides while a late page was active left the
  page announcement reading e.g. "5 of 3" with no active dot until the next
  scroll. It now clamps to the last slide, reports the clamped value through
  `onIndexChange`, and scrolls back to that page — the scroller was sitting
  past the new content width.

- **`Carousel` index tracking is split by platform.** Native subscribes to
  `onMomentumScrollEnd` — plus a velocity-gated `onScrollEndDrag`, for a drag
  that releases at rest and so is never followed by a momentum event — and no
  longer subscribes to `onScroll` at all, so a drag costs no per-frame JS
  callback to compute a page the settle reports anyway. A drag past a slide
  midpoint that snaps back to the starting page now reports nothing instead of
  firing the intermediate page and then the original. Web keeps the throttled
  `onScroll` path, which remains the only channel there — react-native-web
  emits no momentum events.

  The `onIndexChange` doc no longer claims "once per settle" unconditionally.
  That now holds on native; on web (wheel/trackpad) it still fires once per
  page *crossed*, and only consecutive duplicate indices are suppressed.

- **New `Carousel` testID: `<testID>-dot-<i>-indicator`.** `-dot-<i>` is now
  the pressable wrapper; the visible dot — and therefore its
  `backgroundColor` — is the `-indicator` node inside it. Tests asserting on a
  dot's color need the new suffix.

- **`useDimensions` seeds from a constant, not context.** The first web render
  uses the new `DEFAULT_VIEWPORT_WIDTH` / `DEFAULT_VIEWPORT_HEIGHT` exports
  (1280×800, the previous context defaults) and switches to real dimensions
  after mount. The hook no longer reads a context or writes an `mrmeg-vw`
  cookie.

- **Theme persistence key is exported as `THEME_STORAGE_KEY`** (value
  unchanged: `user-theme-preference`), replacing `THEME_COOKIE_NAME` as the
  name callers reference.

### Removed

- **Server-rendering support surface.** The template that hosts this package
  no longer server-renders web routes (routes are client-rendered from an
  HTML shell), so the per-request plumbing that existed only to make a server
  render and the browser's first render agree is gone:

  - `SsrThemeSeedContext`, `SsrThemeSeed`, `SSR_THEME_SEED_DEFAULT`, and
    `useSsrThemeSeed` (added in 0.20.0).
  - `SsrViewportContext`, `SSR_VIEWPORT_DEFAULT_WIDTH`, and
    `SSR_VIEWPORT_DEFAULT_HEIGHT`.
  - `THEME_COOKIE_NAME`, and the `document.cookie` write `setTheme` performed
    alongside its persisted write on web.

  Hosts that server-render can keep doing so, but they now own the seeding
  themselves; `useTheme` resolves from the store only.

### Fixed

- **`Label`'s documented pairing pattern produced duplicate DOM ids.** The usage
  docs recommended the *same* `nativeID` on the `Label` and its `TextInput`.
  react-native-web maps `nativeID` to `id`, so that renders two elements sharing
  one id — invalid HTML, and no association either way. The docs now show the
  two-id pattern above.

- **`Avatar` renders image sources that carry no `uri`.** The internal source
  key — which exists so a failure flag survives the fresh `{ uri }` object that
  an inline literal allocates every render — returned `null` for any object
  without a truthy `uri`, and `null` means "no image at all". An iOS
  `{ bundle }` source, or a resolved asset object, therefore silently degraded
  to initials and the image was never attempted. Every shape React Native
  accepts is now keyed (numbers as `asset:<n>`, uri strings as themselves,
  anything else by a stable serialization of its fields); `null` is reserved
  for a missing, empty-object, or empty-array source. Retry-on-change and
  keep-the-failure-on-re-render behavior now applies to those shapes too.

- **`AvatarGroup` members are announceable again (accessibility change).** The
  group wrapper was `accessible` with `accessibilityRole="image"` and an
  `"<n> avatars"` label, which is a leaf role on the web and swallows
  descendants on iOS — so no member's name could be reached inside a group. The
  wrapper is now a plain container with no accessibility semantics of its own,
  and the count rides along as a visually clipped text node ahead of the
  members, so a screen reader reads the summary and then each avatar. Passing
  `accessibilityLabel` still replaces the count text. Apps that asserted on the
  group by its accessibility label (`getByLabelText("3 avatars")`) should query
  the text instead (`getByText("3 avatars")`).

- **`AvatarGroup`'s `max` is clamped to a whole count ≥ 0.** A negative `max`
  reached `slice(0, max)`, which reads a negative end as an offset from the end
  — `max={-3}` on three children rendered all of them, silently disabling the
  clamp — and a fractional `max` truncated arbitrarily. `max` is now
  `Math.max(0, Math.floor(max))`, so `max={0}` renders only the `+N` tile.

- **`Avatar` shows its initials/icon fallback while the image loads.** A slow
  or large image left a bare `muted` tile for the whole request. The fallback
  now stays mounted until the image reports `onLoad`, with the image layered
  over it, so an avatar is never a blank circle in flight.

- **`Avatar`'s image carries its own corner radius.** Rounding relied solely on
  the wrapper's `overflow: "hidden"`, which Android drops for a child image in
  several cases, leaving square corners on a circular avatar.

### Documentation

- **`Carousel`'s `itemWidth` caveat.** A fractional `itemWidth` measures
  against the viewport until the first `onLayout`, so a carousel inside a
  horizontally constrained parent (a padded column, a `MaxWidthContainer`, a
  sidebar pane) renders its first frame — and the exported HTML shell — with
  slides sized to the window. Documented on the prop, with the workaround:
  pass an absolute `itemWidth` (`> 1`) when the parent is narrower than the
  viewport and that first frame matters.

## [0.20.0]

### Added

- **`surfaceSunken` semantic token.** The app-chrome tier below `background`,
  so sidebars, rails, and side panels read as a layer *beneath* the content
  pane instead of the same surface. Dark `#050506` (below zinc-950), light
  `#FAFAFA` (zinc-50). Elevation is now a surface-tier ladder rather than a
  shadow scale: `surfaceSunken` < `background` < `card`/`popover` < `muted`.

- **`borderStrong` semantic token.** A hairline for elements sitting on a
  filled surface — chips on `muted`, raised panels — one visible step above
  the fill, where `border` shares `muted`'s hex and disappears. Dark
  `#3F3F46` (zinc-700), light `#D4D4D8` (zinc-300). `border` stays the
  hairline for elements on `background`/`card`.

- **SSR theme seeding (`SsrThemeSeedContext`).** On a server-rendered web app,
  `useTheme`/`useStyles` had no way to know the visitor's theme during the
  server render, so every SSR page shipped a fully light-themed tree that
  recolored after hydration. The store can't carry a per-request value — it's a
  module singleton shared by concurrent SSR requests — so the new
  `SsrThemeSeedContext` (with `SsrThemeSeed`, `SSR_THEME_SEED_DEFAULT`, and
  `useSsrThemeSeed`) is the per-request channel. Provide it from a signal the
  server and browser read identically (a cookie), and `useTheme` resolves from
  it on web until persistence has loaded.

  `SSR_THEME_SEED_DEFAULT` is `system`/light, i.e. what the store boots with —
  so a host that receives no signal renders exactly as it did before the seed
  existed. Note that this default is a *fallback*, not a reading: a host that
  also writes the resolved scheme into its served HTML (`<html data-theme>`, a
  blocking script's early-return, a `prefers-color-scheme` CSS fallback) must
  distinguish "seed came from the visitor" from "seed is the default" and skip
  the write in the latter case, or it will pin a dark-OS first-time visitor to
  light with its own failsafes disabled.

- **`user-theme-preference` cookie mirror.** On web, `setTheme` now dual-writes
  `localStorage` **and** a `user-theme-preference` cookie (`path=/;
  max-age≈1y; SameSite=Lax`, exported as `THEME_COOKIE_NAME`), and `loadTheme`
  backfills/repairs it from `localStorage`, so a server-rendered host can read
  the visitor's theme off the request. `localStorage` remains the source of
  truth; the cookie is a render hint only. Native persistence is unchanged.

- **`hasLoadedTheme` on the theme store.** False until `loadTheme()` has read
  persistence (or `setTheme` was called). While it's false on web, `useTheme`
  resolves from the SSR seed instead of store state; after that, store state
  wins for good. Mirrors the `hasLoadedOnboarding` pattern.

### Changed

- **Dim text is more readable in both schemes (visual change).**
  `textDim`/`mutedForeground` moved from `#A1A1AA` → `#B0B0B8` in dark
  (~9.2:1 on `background`, ~6.9:1 on `muted`, up from ~7.8:1/~5.9:1) and from
  zinc-500 `#71717A` → zinc-600 `#52525B` in light (~7.7:1 on white, up from
  ~4.8:1). Captions, timestamps, meta rows, and neutral `StatCard` changes all
  render a step brighter (dark) or darker (light) than before; both stay
  clearly dimmer than `text`, so hierarchy is preserved. A new package test
  enforces the floors (≥7:1 on `background`/`card`/`popover`, ≥6:1 on
  `muted`/`secondary`), so these tokens cannot be dimmed back down silently.
  Apps that hardcoded the old hexes, or asserted them in tests, need to update
  those literals; apps using the tokens get the change for free.

- **`Drawer` chrome paints `surfaceSunken`.** Both the overlay drawer panel and
  the in-flow rail switched from `background` to `surfaceSunken`, so navigation
  chrome is visibly darker than the content it sits beside (dark) or a faint
  step off white (light). Override via the existing `style` props, or re-skin
  `surfaceSunken` through `setColors`/`ThemeColorScope`, to restore the old
  flat look.

- **`syncThemeFromEnvironment()` starts the OS listener before reading
  persistence.** `loadTheme()` is what flips `hasLoadedTheme` (the moment web
  renders stop trusting the SSR seed), so the real OS scheme is now read first
  and a `system` user never sees a frame of the boot-default light.

## [0.19.0]

### Added

- **`Avatar` and `AvatarGroup`.** The package had `SkeletonAvatar` (a loading
  placeholder) but no real avatar, so consumers hand-rolled circles. `Avatar`
  renders an image with a graceful fallback chain — image → initials → icon —
  and downgrades to initials at runtime when the image fails to load, so a
  dead URL never leaves an empty hole. Accepts `source`, `name` (supplies 1–2
  initials and the default accessibility label), `icon` (Feather, defaults to
  `user`), `size` (`"sm" | "md" | "lg"` = 32/40/48, or an explicit pixel
  diameter), and `shape` (`"circle" | "square"`). Initials derivation is
  grapheme-aware: a decomposed accented character keeps its mark and an emoji
  is not sliced into a lone surrogate.

  `AvatarGroup` stacks children with a ring in the theme `background` color so
  the stack reads on any surface, collapses anything past `max` into a `+N`
  tile, propagates its `size` and `shape` to children that don't set their own,
  and announces the total count (including the collapsed overflow) to screen
  readers.

  Uses React Native's own `Image`, so there is no new peer dependency.

- **`Carousel` — horizontally snapping slide row with dot indicators.**
  Children-based: each child becomes one slide at the resolved item width.

  ```tsx
  <Carousel itemWidth={0.8} onIndexChange={setPage}>
    {testimonials.map((t) => (
      <Card key={t.name}>
        <BodyText>{t.quote}</BodyText>
      </Card>
    ))}
  </Carousel>
  ```

  `itemWidth` (default `0.85`) is a fraction of the carousel's own width when
  `<= 1` — leaving the next slide peeking — and absolute pixels when `> 1`.
  `gap`, `contentPadding`, `showDots`, `initialIndex`, `onIndexChange`, and
  `snap` cover the rest; dots are plain themed views (active uses `accent`)
  and auto-hide for a single slide. `onIndexChange` fires once per settle.

  Built on `ScrollView`, not a virtualized list, so every slide is in the
  server-rendered tree — web SSR ships the real slide content instead of an
  empty scroller that fills in after measurement. No animation library is
  involved: native snapping uses `snapToInterval`, and because
  react-native-web drops that prop, web gets equivalent CSS scroll-snap
  (`scroll-snap-type`/`scroll-snap-align` plus a `scroll-padding-left` that
  keeps page `i` at `i * (itemWidth + gap)` on both platforms). Wheel and
  trackpad scrolling keep the dots live via throttled scroll ticks, since RNW
  emits no momentum events.

  Accessibility: the dot row is a `tablist` of `tab`s carrying
  `selected` state and per-slide labels, plus a visually clipped
  `aria-live="polite"` "N of M" page announcement.

  `getCarouselIndex(offsetX, interval, count)` and
  `resolveCarouselItemWidth(itemWidth, containerWidth)` are exported for hosts
  building custom controls on the same math.

## [0.18.0]

### Added

- **`BottomSheet.Content` `backgroundStyle` pass-through.** The native sheet
  surface (web vaul panel, Android `containerColor`, iOS
  `presentationBackground`) previously hardcoded the themed card color.
  `BottomSheet.Content` now accepts an optional `backgroundStyle` merged over
  that default, so hosts can pass `{ backgroundColor: "transparent" }` to let
  custom chrome (e.g. a Liquid Glass backdrop) show through. Omitting the prop
  preserves the existing card background. The RN content column still paints
  its own card fill; clear that via `style` when going transparent.

## [0.17.0]

### Added

- **`mono` font variant.** `StyledText` accepts `variant="mono"` (plus a
  `MonoText` convenience alias) for code, IDs, and tabular figures. Defaults
  to the platform's system monospace (Menlo on iOS, `monospace` on Android, a
  `ui-monospace` stack on web); host apps swap in their own faces via the new
  `mono` group in `setFonts`.

- **Per-weight-partial font override groups.** `setFonts` families are now
  partial at both levels: per group (`sansSerif` alone leaves `serif`/`mono`
  at their defaults, as before) and per weight — weights missing from an
  overridden group fall back to that group's `regular`, never to a package
  face. Registering only Regular + Medium is enough. `serif` also gained the
  full weight range (previously `regular`/`bold` only, and `SerifText`
  ignored the requested weight; it now resolves per weight).

- **`useResources` skips the Inter download when `sansSerif` is overridden.**
  A host app that forwards its own sans faces owns loading them; nothing
  would reference the packaged Inter, so the native `.ttf` fetch and the web
  Google-Fonts stylesheet are skipped. Call `setFonts` before the hook mounts
  for the skip to apply; the Feather icon font always loads. Without
  overrides, loading is unchanged.

- **`setShape` — shape injection, completing the `setColors`/`setFonts`
  trio.** Grouped per component for future growth; currently covers Button:

  ```ts
  useThemeStore.getState().setShape({
    button: { borderRadius: 9999, withShadow: false },
  });
  ```

  `borderRadius` applies to every Button preset (package default stays 12);
  `withShadow` controls the `default` preset's resting shadow (default stays
  on). Precedence is caller-wins throughout: the per-instance `withShadow`
  prop and caller `style` beat the global override, which beats the package
  default. `setShape({})` clears back to the defaults.

- **Every text-rendering component now resolves families through the theme
  store.** Button labels, Label, Switch track labels, InputOTP cells, and
  TextInput previously hardcoded Inter family constants in their static
  styles, so `setFonts` re-skinned `StyledText` but left control chrome on
  Inter. They now share one resolver (`resolveFontStyle`, surfaced to
  components as the `useFontStyle` hook, both exported), so a `setFonts` call
  re-skins the whole package at once.

- Exported `FontVariant`, `FontFamilyOverride`, `ResolvedFontStyle`,
  `resolveFontStyle` (from `constants`), `useFontStyle` (from `hooks`),
  `ShapeOverrides` (from `state`), and `MonoText` (from `components`).

### Why

A consuming app rethemed to a new design language (custom sans/serif/mono
faces, pill buttons, flat surfaces) and hit the package's remaining hardcoded
Inter references, the fixed button radius, and the always-on default-preset
shadow — none of which were themable. Fully backward compatible: with no
`setFonts`/`setShape` call, fonts, radii, and shadows are identical to 0.16.0.

## [0.16.0]

### Added

- **`setFonts` — font injection, mirroring `setColors`.** A host app can now
  forward its own bundled faces to the package:

  ```ts
  useThemeStore.getState().setFonts({
    families: { sansSerif: { light: "…", regular: "…", medium: "…",
                             semibold: "…", bold: "…" } },
    webWeightStrategy: "family",
  });
  ```

  Overrides are partial and per-group — pass `sansSerif` alone and `serif`
  keeps the package default. `setFonts({})` clears back to the defaults.
  `StyledText` subscribes to the store, so a call after mount re-renders
  rather than leaving stale families on screen.

- **`webWeightStrategy` — `"numeric" | "family"`.** Declares how a family map
  expresses weight. `"numeric"` (the package default on web) assumes one
  multi-weight CSS family where a numeric `fontWeight` selects the
  `@font-face` variant. `"family"` means each weight is its own
  separately-registered single-face family, so the family name alone carries
  the weight and `StyledText` suppresses the numeric `fontWeight`. Native is
  always `"family"`, unchanged.

  Apps loading per-weight faces through `expo-font` need `"family"` on web:
  `expo-font` registers each file as its own family there too, so the previous
  always-numeric behaviour synthesised a second layer of bold on top of an
  already-bold face.

- Exported `FontFamilyMap`, `FontFamilyWeight`, `FontOverrides`,
  `FontWeightStrategy`, and `defaultWebWeightStrategy` from `constants/fonts`.

- **`createThemedStyles` — SSR-safe themed style registration**, exported from
  `lib`. Wraps a `(theme: Theme) => styles` factory so both base themes are
  registered with react-native-web at module scope — before expo-router
  snapshots the server-side stylesheet — instead of lazily during render via
  `useMemo`, which left SSR HTML referencing class names with no rules
  (unstyled first paint until hydration). Override themes are cached per theme
  object identity. The package's own components (Badge, Button, Card,
  EmptyState, InputOTP, Label, Notification, Skeleton, TextInput) now use it.

### Why

`fontFamilies` was a module-level `const` with no injection point, so the only
way for a consumer to use its own type was to patch `dist/` inside
`node_modules`. Bun keys `patchedDependencies` on an exact `name@version`, so
those patches stop applying — silently, with no warning — the moment the
package version is bumped. Two consumer apps hit exactly that and shipped
fallback fonts without noticing. Colors already had `setColors` for this
reason; fonts now match.

Fully backward compatible: with no `setFonts` call, font resolution is
identical to 0.15.0.

## [0.15.0]

### Added

- **New composition primitives: `SectionHeader`, `StatCard`, and `Item`.**
  `EmptyState` was also upgraded with richer layout options as part of the
  same pass.
- **Typography system.** The package now loads Inter with real weights and a
  letter-spacing scale via `useResources`, replacing synthetic bolding.
- Motion tokens, dual-layer shadow tokens, and softer radii in the design
  tokens.

### Changed

- Interaction sweep across components: press feedback, focus rings, and
  shadow adoption.
- Updated all `@rn-primitives/*` dependencies from `~1.4.0` to `~1.5.2`,
  picking up upstream's native accessibility overhaul: menus, popovers, and
  dialogs are now usable with VoiceOver/TalkBack (focus moves into opened
  content, escape gestures dismiss), toggles and switches announce the
  correct state, and `nativeID` plumbing that broke Reanimated exiting
  animations was removed.

## [0.14.0]

### Changed

- Aligned the declared compatibility floor with the package's `@expo/ui`
  requirement: Expo 56+, React Native 0.85+, and their matching Expo modules.
- Kept Expo 57 and React Native 0.86 support in the same compatibility window.
- Removed the duplicate workspace dev copy of
  `react-native-keyboard-controller`; the root consumer now supplies the peer
  consistently for tests, builds, and native autolinking.

## [0.13.0]

### Added

- **`Drawer.Header` now supports a compact app-brand layout.** Use the new
  `icon`, `title`, and `action` slots for a leading brand icon and title with a
  trailing close or `Drawer.ToggleCollapse` control. Existing child-based
  headers remain supported.

### Changed

- Expanded peer compatibility through Expo 57, React Native 0.86, and their
  matching `@expo/ui` and gesture-handler releases.

## [0.12.1]

### Fixed

- **`BottomSheet` now dismisses the keyboard when tapping outside a focused
  field on Android.** The native sheet hosts its content in a separate window
  (via `@expo/ui`'s `RNHostView`), outside the app's `KeyboardProvider` — so the
  app-wide tap-away never reached sheet content, and `useKeyboardState()` /
  `KeyboardController.dismiss()` are blind to that window. iOS papered over this
  (SwiftUI resigns first-responder on outside taps for free); Compose did not,
  leaving a focused field stuck open. `BottomSheet.Content` now mounts a
  transparent dismiss overlay while a field is focused, detecting focus via the
  window-independent `keyboardFocusRegistry` and resigning the field through its
  own native `blur()` ref. The registry gained `subscribeKeyboardFocus`,
  `hasKeyboardFocusedInput`, and `dismissKeyboardFocusedInput`, and `TextInput`
  now registers a `blur` handle on focus.

## [0.12.0]

### Added

- **`KeyboardAvoidingView` is now a public package component.** Native uses
  `react-native-keyboard-controller` with `automaticOffset` enabled by default,
  while web renders a plain `View`.
- **`UIProvider` now owns app-wide native keyboard avoidance by default.** Apps
  that mount `KeyboardProvider` above `UIProvider` get root-level keyboard
  avoiding behavior without adding per-screen `KeyboardAvoidingView` wrappers.
  Pass `keyboardAvoiding={false}` to opt out, or `keyboardAvoidingProps` to tune
  the root wrapper. Web skips the root keyboard wrapper unless explicitly
  enabled.

### Fixed

- **`DismissKeyboard` no longer nests keyboard-avoiding wrappers when the root
  provider already owns keyboard avoidance.**

## [0.11.0]

### Added

- **New peer dependency: `react-native-keyboard-controller` (>=1.21.0 <2.0.0).**
  Required by `DismissKeyboard` to dismiss the software keyboard for the native
  `@expo/ui` TextInput (see fix below). It ships a no-op web fallback, so web
  bundles are unaffected.

### Fixed

- **`DismissKeyboard` now dismisses the keyboard for native `@expo/ui` fields.**
  The native TextInput is a SwiftUI / Compose field that never registers with
  React Native's `TextInputState`, so the previous `Keyboard.dismiss()` (which
  only blurs RN-tracked inputs) did nothing — tapping outside never closed the
  keyboard on iOS or Android. `DismissKeyboard` now mounts a full-screen
  tap-catcher *only while the keyboard is visible* (`useKeyboardState`) that calls
  `KeyboardController.dismiss()` at the IME level. Mounting it only while visible
  avoids stealing the focus tap and fighting bottom sheets / modals. Web remains a
  no-op (no software keyboard); all existing props (`children`, `style`,
  `avoidKeyboard`, `scrollable`) and the `KeyboardAvoidingView` / `ScrollView`
  wrapping behavior are preserved.
- **Android: TextInput text is now vertically centered.** The native field set a
  fixed `height`, but Android's Compose `BasicTextField` decoration box defaults to
  `contentAlignment = topStart`, so text pinned to the top with the slack falling to
  the bottom (iOS centered fine). The single-line field is now sized by symmetric
  vertical padding instead of a fixed height, centering the text on Android with no
  change to iOS sizing or centering. Multiline is unchanged.

## [0.10.1]

### Fixed

- Fix TextInput rounded-corner fill leak on New Architecture. On Fabric, the
  `outline`/`filled` variants stroked a rounded border but painted the
  background fill as an un-clipped rect, so the fill's square corners poked past
  the rounded stroke (most visible on dark themes and the `filled` variant). The
  fill, border, and radius now live on the RN wrapper `View` with
  `overflow: "hidden"`, and the native `@expo/ui` host renders transparent inside
  that clipped rounded surface. The `underlined` variant (bottom border only),
  error state, `forceLight` mode, and the secure-entry eye toggle are unchanged.

## [0.10.0]

### Added

- Drawer collapsible rail mode (`variant="rail"`, `Drawer.ToggleCollapse`).
- Theme-aware Icon color resolution.
