# Template on NitroUI

The Expo template, running on [NitroUI](https://nitro-ui.com) (Margelo). NitroUI
is React and TypeScript on its own renderer: UIKit views on iOS, Android views
on Android, Hermes underneath. It is not React Native, and it has no web target.

Nothing was rewritten. The screens are the repository's own source (`client/`,
`core/`, `packages/ui/src`, the routes under `app/`), imported unchanged. The
reusable pieces now live in workspace packages under `packages/` so another
Expo app can install them without copying them:

- `packages/nitro-compat` (`@mrmeg/nitro-compat`): the React Native stand-in
  layer (`src/rn/`), Expo/Reanimated/WebView/Sentry/Cognito shims (`src/shims/`),
  kit overlays (`src/overlay/`), and parameterized Rolldown bundler plugin
  (`createNitroCompatPlugin` in `src/bundler/`).
- `packages/nitro-host` (`@mrmeg/nitro-host`): native Swift and Kotlin module
  filling what NitroUI 0.6.1 does not expose yet (accessibility, text styling
  and attributed runs, text input options, ScrollView pull-to-refresh, header
  buttons, media picker/upload/processing/AVPlayer/Media3, embedded WebView,
  status bar icons, preferred locales, native crash persistence).
- `packages/nitro-notifications` (`nitro-notifications`): standalone
  Margelo-style push and local notifications package (`UNUserNotificationCenter`
  / APNs on iOS, `NotificationManagerCompat` / channels / `POST_NOTIFICATIONS` /
  optional FCM on Android) plus an `expo-notifications` compatibility adapter.
- `packages/nitro-updates` (`nitro-updates`): standalone Margelo-style OTA
  updates package with Ed25519 manifest signing, SHA-256 verification, atomic
  staging, two-phase crash-rollback watchdog, OTA asset fallback bundler plugin,
  self-hostable CLI publisher, and an `expo-updates` compatibility adapter.
- `bundler/template.ts`: thin app-specific call to `createNitroCompatPlugin`.
- `patches/`: three minimal fixes to NitroUI itself (`nitro-ui-renderer`,
  `nitro-ui-layout-yoga`, and the `BundleLoader` hook in `nitro-ui-runtime`).

It is built against **NitroUI 0.6.1**, pinned exactly: `rn/` reaches a few
renderer files by path, and the patches name that version. NitroUI is pre-1.0
and its API moves.

## Setup

```sh
cd nitro-app
bun install          # also runs `nitro-ui prepare`, which generates the native glue in .nitro/
```

This is its own package with its own install. It is not one of the repository's
workspaces, and it needs nothing from the repository's `node_modules`.

- **iOS:** Xcode with an iOS simulator. No CocoaPods: the native code is Swift packages.
- **Android:** the SDK with platform 36, NDK `29.0.14206865`, and JDK 17
  (`JAVA_HOME` set to it; newer JDKs fail the Gradle build).

The dev server defaults to port 8081, which is Metro's. To run beside the Expo
app, give it another port, and build the app with the same value so the dev
client knows where to look:

```sh
export NITRO_DEV_SERVER_URL=http://localhost:8089
```

A phone on USB reaches the Mac's ports through `adb reverse tcp:8089 tcp:8089`
(and `tcp:8099 tcp:8099` for the log sink below).

## Commands

Run from this directory.

| Command | What it does |
|---|---|
| `bun run start` | The dev server. A saved file reaches a running app as a hot update |
| `bun run ios --device <UDID>` | Build, install and launch on a simulator. `--release` builds without the dev client |
| `bun run android --device <adb serial>` | Build, install and launch on an emulator or phone. `--release` as above |
| `bun run typecheck` | Type-checks this app's files (see [Type checking](#type-checking)) |
| `bun run test` | `tests/`: the Cognito client against a scripted pool, link parsing, held navigation calls, `data:` images, the browser hand-off |
| `bun run nitro-ui prepare` | Regenerates `.nitro/` after a module's spec (`*.nitro.ts`) changes |
| `bun run nitro-ui test --platform ios\|android --device <id> Modules/Host/tests/host` | The native module's tests, on a device (`--skip-build` when the app is already installed) |
| `bun scripts/log-sink.ts <file>` | Collects the app's log lines in a file and passes it commands |

Rebuild the app (`bun run ios`, `bun run android`) after any change under
`Modules/Host/ios`, `Modules/Host/android` or the native projects. JavaScript
changes need only the dev server.

Restart the dev server after editing `bundler/template.ts` or `.env` (it reads
both once), and after deleting a source file (it keeps the file in its graph).

### On a phone

The app's identifier is `com.mrmeg.template.nitro` on both platforms, so it
installs beside the Expo app (`com.mrmeg.template`). Two kinds of build:

- A **development build** loads its JavaScript from the dev server, so it needs
  `bun run start` running and the phone able to reach it (the `adb reverse`
  lines above, or the Mac's address in `NITRO_DEV_SERVER_URL` at build time).
- A **release build** (`--release`) carries its JavaScript and runs on its own.
  This is the one to hand to someone, or to judge speed with.

**Android.** A phone is a device like any other to the CLI: plug it in, allow
USB debugging, and build to its serial from `adb devices`.

```sh
bun run android --device <adb serial> --release
# or install a build you already have:
adb -s <adb serial> install -r android/app/build/outputs/apk/release/app-release.apk
```

**iPhone.** `nitro-ui ios` builds for simulators only. For a phone, build the
Xcode project with your own signing team and install the result. The team id
is yours: pass it on the command line and keep it out of the project file.

```sh
xcodebuild -project ios/NitroUI.xcodeproj -scheme NitroUI -configuration Release \
  -destination 'platform=iOS,id=<phone UDID>' -derivedDataPath .nitro/build-device \
  -allowProvisioningUpdates DEVELOPMENT_TEAM=<your team id> build
xcrun devicectl device install app --device <phone UDID> \
  .nitro/build-device/Build/Products/Release-iphoneos/NitroUI.app
```

`xcrun devicectl list devices` prints the UDID. The first launch of a build
signed with a personal team asks you to trust the developer under Settings,
General, VPN & Device Management.

Once installed, `templatenitro://<route>` opens a route from anywhere on the
phone (`templatenitro://components/Dialog`). The first launch shows onboarding;
Skip leads to the Explore tab.

### The log sink and dev commands

A development build posts its warnings, errors and unsupported-feature notes to
`http://localhost:<dev port + 10>` and polls it for commands, so an agent can
read the app's log and drive it without the screen:

```sh
bun scripts/log-sink.ts /tmp/app.log &
curl -d 'push /components/Dialog' 'localhost:8099/cmd?to=ios'
curl -d 'theme dark' localhost:8099/cmd          # both platforms
```

Commands: `push <route>`, `replace <route>`, `back`, `top`,
`theme light|dark|system`, `alert <text>`. Nothing listens in a release build.

## Layout

| Path | Holds |
|---|---|
| `src/` | The entry point and the app shell: providers, the native stack and tab bar, the route table |
| `rn/` | `react-native`: `View`, `Text`, `Pressable`, `ScrollView`, lists, `TextInput`, `Image`, `Modal`, `Animated`, `PanResponder`, `StyleSheet`, `Platform`, `Keyboard`, `Alert` and the rest of what the template imports |
| `shims/<module>` | One file per module name: `expo-router`, `expo-image`, `expo-haptics`, `aws-amplify`, `react-native-safe-area-context`… |
| `overlay/<repository path>` | The NitroUI version of that repository file |
| `Modules/Host/` | The `app-host` native module: spec in `src/*.nitro.ts`, Swift in `ios/`, Kotlin in `android/`, tests in `tests/` |
| `bundler/template.ts` | Import resolution, the two lists below, env literals, assets, the route table |
| `patches/` | The two changes to NitroUI's own packages, applied by `bun install` ([Patches to NitroUI](#patches-to-nitroui)) |
| `tests/` | What runs without a device |
| `ios/`, `android/` | The native projects. They are source here, not generated |
| `scripts/` | The log sink and the typecheck wrapper |

`AGENTS.md` has the rules for changing any of it.

### How an import resolves

`bundler/template.ts` decides, in this order:

1. `react-native` is `rn/index.ts`. `react-native/<anything>` fails the build.
2. A module with a file in `shims/` is that file.
3. `@/x` is the repository root; `@mrmeg/expo-ui/...` is that package's source.
4. A repository file is replaced by the file at the same path under `overlay/`.
   `original:<path>` reaches the replaced file from its overlay.
5. A repository file with `.ios`, `.android` or `.native` versions gets the
   platform one, as Metro would choose, unless it is listed in `PLAIN_FILES`
   (its native version needs Reanimated or `@expo/ui`).
6. Any other package comes from this directory's `node_modules`. One that would
   resolve from the Expo app's install instead fails the build with the name of
   the shim to write.

`PATCHES` in the same file edits six lines of kit source as it is bundled (which
text field and segmented control to draw, and which insets an overlay reads).
Each names the text it replaces, and the build fails if that text is gone.

`process.env.EXPO_PUBLIC_*` becomes a literal from `nitro-app/.env`, as Expo's
Babel preset does it. `require('./photo.png')` and font files become NitroUI assets.

### Type checking

`tsconfig.json` resolves imports by the same rules, so the compiler follows this
app's files into the repository's source and checks that source against `rn/`
and `shims/` instead of React Native. `bun run typecheck` fails only for an
error in a file of this app. It also prints how many repository files use more
of React Native's types than `rn/` declares (about 240, most of them
`window` and `document` behind a web check); `--all` lists them. The Expo app's
own `tsc` is what checks that source.

## What is ported

Everything the Expo app shows on a phone, from the same source:

- **Shell.** The four tabs (Explore, Media, Profile, Settings) on the native tab
  bar, a native stack over them, onboarding at a first launch, the not-found
  screen, the error boundary, light and dark themes and the contrast level.
- **Explore, Components, Blocks, Templates, Looks.** The galleries, the detail
  page of each of the 46 components with its live preview and controls, the six
  blocks, the seventeen screen templates, the looks and their labs.
- **Demos.** Media Lab, Form Validation, Auth, Server, Tasks, Developer Tools, Onboarding.
- **Overlays.** Dialog, AlertDialog, BottomSheet, Drawer, Popover, DropdownMenu,
  Select, Tooltip, toasts and notifications draw over the whole window through
  the kit's own portal. Android's Back closes the topmost one first.
- **Text input.** Keyboard type, return key, autofill hints, secure entry,
  submit on return, and the kit's own field chrome around the native field.
  The Next key moves to the following field with the keyboard still up, and a
  keyboard-aware screen scrolls a focused field above the keyboard.
- **Auth with Cognito.** Password and emailed-code sign-in, sign-up with or
  without a password, confirmation, password reset, sign-out, delete account,
  the kept session and its refresh, and the bearer token on requests to the
  template's server (`shims/aws-amplify/cognito.ts`).
- **Server calls.** Operations (`/api/ops`, the Tasks demo), the server demo and
  billing status go to `EXPO_PUBLIC_API_URL` with the app's own client code.
- **Accessibility.** Labels, roles, states and test ids reach VoiceOver and
  TalkBack through the native module.
- **Links.** `templatenitro://<route>` opens that route, at launch or while the
  app runs. The launch link is in navigation's initial state
  (`initialLinkState`), so its screen is there from the first frame: pushing it
  once navigation was ready sometimes left the iOS window blank. A page opened
  for checkout comes back by `<scheme>://billing/return` and the screen that
  opened it gets the result.
- **Calls before the first screen.** A `router.push`, `navigate`, `replace`,
  `back` or `dismissAll` made before the first screen is up (a notification tap
  that started the app, a `Redirect` in the first screen) is held and run once
  it is, in the order made, as Expo Router's queue does
  (`shims/expo-router/hold.ts`). A held call keeps the href it was made with,
  waits for the app to be in the foreground, and belongs to the navigation
  container that was mounted when it was made: if that one unmounts first, the
  call is dropped. A call made later while the app is out of the foreground (a
  link, a notification) is held the same way until it is back. A `Redirect` replaces the screen it is in, as Expo Router's
  does: when its turn comes with another screen in front it does nothing, and
  it redirects when its own screen is in front again. One whose href opens
  nothing is not tried again until its screen has been away.
- **Where a call goes.** A `navigate`, `replace`, `dismissTo`, `Redirect` or
  link to a tab, from a screen above the tab bar's, goes back to the tab bar's
  screen and shows the tab; a `replace` or `dismissTo` with no tab bar's screen
  under it swaps the screen for it. A `push` to a tab keeps the screen it came from, under a
  new copy. `dismissTo` goes back to a screen in the stack and otherwise takes
  the place of the one on top; `navigate` to a screen lower in the stack pushes
  it again, as Expo Router's does. A link goes back to a screen the stack has
  and is pushed otherwise. "A screen the stack has" is the same route with the
  same path params: `units/7` is not `units/9`'s screen. A screen that a
  `replace` is still to take out (600 ms) does not count: `back`, `dismissTo`,
  `dismissAll` and links pass over it. It stays after all if the platform's own
  Back, or a call for one of its tabs, brings it to the front again. A
  catch-all (`docs/[...slug]`) takes one segment or more, and is matched after
  the routes that name more of the path. An href or link that matches no route,
  or whose escapes are malformed, opens the app's `+not-found` screen (a route
  named `+not-found` in `configureRoutes`), once, with no params, and
  `usePathname` there is `/+not-found`; an app without one gets a
  `[router] no route matches` warning and stays where it is.
- **An app's own rules.** `configureRouter({ go, redirectSystemPath })`, called
  once beside `configureRoutes`, is for an app that cannot use the rules above.
  `go(href, how, again)` opens the href in their place: it is given every
  `push`, `navigate`, `replace`, `dismissTo`, `Link`, `Redirect` and incoming
  link when its turn comes, so it reads the stack it changes on
  `navigationRef`, and a call it does nothing with is dropped. It puts a screen
  in place of the one on top with `replaceTop(name, params, again)`, never with
  React Navigation's own `replace`: NitroUI needs the two steps, and a screen
  with unsaved changes is asked first. `redirectSystemPath({ path, initial })`
  is the one from an Expo app's `app/+native-intent.ts`, except that it cannot
  answer with a promise.
- **Unsaved changes.** `usePreventRemove(changed, ({ repeat }) => …)` holds a
  screen, as Expo Router's does (`shims/expo-router/usePreventRemove.ts`): a
  `back`, `replace`, `dismissTo`, `dismissAll`, link or `navigate` to a tab
  that would remove it asks the callback and moves nothing, `repeat` then does
  the whole call, and what the hook returns lets a save or a delete leave
  without asking. A screen held by two forms goes once both have let it.
  Android's system Back asks too where there is a screen to go back to, because
  `src/App.tsx` sends it through navigation while `isRemovalPrevented()` is
  true. What the platform does itself cannot be held: the native back button,
  iOS's swipe, and dragging down or tapping outside an Android modal sheet.
  They take the screen off first, so the question comes over the screen below,
  and a "keep editing" there leaves the native stack a screen short of
  navigation (issue #324).
- **Header buttons.** `headerRight` and `headerLeft` are read from their
  element tree and drawn by the platform. A button's colour is a `tintColor`
  prop, a `color` style, or the `color` prop of the button or its icon (an
  element with a `name`), in that order; a value that is not a colour is passed
  over. With none it takes the `headerTintColor` its screen ends up with, from
  the stack's `screenOptions`, the screen's `options` or the screen itself, and
  follows it when it changes. A disabled one does not: the platform colours it.
- **App state.** Active, inactive and background, as `AppState` reports them.
- **Media.** Native photo library picker (`PHPickerViewController` on iOS,
  Android Photo Picker on Android) with multi-select, metadata and EXIF; local
  file stat, reads/writes and streaming PUT uploads with progress and
  cancellation; native image probing, orientation-baked resizing, HEIC decoding
  and JPEG/PNG/WebP compression; video thumbnail extraction; and native video
  and audio playback (`AVPlayer`/`AVPlayerLayer`/`AVPlayerViewController` on
  iOS, Media3 `ExoPlayer`/`PlayerView` on Android) driving the kit's `Video` and
  `AudioPlayer` components with controls, seeking, mute, looping, poster and
  bundled clips.
- **System pieces.** Alerts, haptics, the clipboard, the keychain, opening links.

With a blank `.env` every optional feature is closed and says why, as in the
Expo app.

### Where it differs from the Expo app

NitroUI 0.6.1 does not ship these out of the box, and the port does not add
them yet:

- **No web.** NitroUI targets iOS and Android only (paired with `web-app/` on React DOM + Vite).
- **No camera capture, Picture in Picture or lock-screen media controls.** The
  template app itself uses the photo library rather than the camera; calling
  `launchCameraAsync` ends as cancelled, `isPictureInPictureSupported()` returns
  `false`, and `setActiveForLockScreen` is a no-op.
- **A web page opens in the system browser**, not in a sheet over the app. The
  hand-off still ends as it should: with the return link, or as dismissed when
  the person comes back without one (`rn/authSession.ts`), including Cognito
  Managed Login PKCE (`signInWithRedirect`).
- **No Clerk SDK.** Clerk's SDK has no NitroUI build.
- **Not drawn:** `zIndex`, dashed and dotted borders, radial gradients (the
  screen glow), glass and blur, and a different radius per corner.
- **Fonts come only from bundled files** (plus dynamically registered OTA fonts).
  The code font is a bundled Roboto Mono, where the Expo app uses each platform's own monospace.
- **Paging is done in JavaScript.** Carousels, the media viewer and onboarding
  snap with the app's own code, because NitroUI's scroll view has no paging.
- **`@expo/ui` controls** (the native text field, segmented control and slider)
  are the kit's own view-drawn versions.
- **Navigation bars are the platform's.** The header's scroll-driven behaviour
  in the Expo app is UIKit's large title and Android's app bar here, with native
  `headerLeft`/`headerRight` buttons wired through `@mrmeg/nitro-host`. On iOS
  26 and later the back button keeps the system colour.
- **A password is sent as Cognito's `USER_AUTH` PASSWORD factor**, over TLS,
  where Amplify sends an SRP proof. The pool from `scripts/create-cognito-pool.sh`
  allows it. Social sign-in uses Cognito Managed Login with PKCE (`S256`).

What is now closed on top of NitroUI 0.6.1:
- **Push and local notifications** (`nitro-notifications` + `expo-notifications` shim).
- **Over-the-air updates** (`nitro-updates` + `expo-updates` shim + `nitro-ui-runtime` `BundleLoader` patch).
- **Production release signing and store pipeline** (`android/app/build.gradle.kts` env/`keystore.properties` signing, `scripts/generate-android-keystore.sh`, `scripts/release.ts`, `docs/release-pipeline.md`).
- **Crash and error reporting** (`@sentry/react-native` HTTP Envelope client + native uncaught exception persistence).
- **Recycled long lists, pull to refresh, sticky headers, and header buttons** (`FlatList`/`SectionList` on NitroUI `List`, native `RefreshControl` on both `List` and `ScrollView`, `scrollToIndex`, `onViewableItemsChanged`, sticky headers, native `UIBarButtonItem`/`Toolbar` buttons).
- **Rich text styling** (`letterSpacing`, italic, underline, strikethrough, and styled nested `<Text>` runs).
- **Direct-mode `react-native-reanimated` shim** (shared values, animated styles, `withTiming`/`withSpring`/sequence/repeat, entering builders).
- **Embedded native `WebView`** (`react-native-webview` backed by `WKWebView` / Android `WebView`).
- **Ordered preferred device locales** (`expo-localization` via `Locale.preferredLanguages` / `LocaleList`).
- **Known UI fixes** (ErrorBoundary details box sizing, SegmentedControl light/dark examples, `replace` palette guard, Android light status bar icons over MediaViewer, multiline field bottom padding, portrait video `maxHeight` clipping).

Every prop `rn/` drops is logged once by name, so the app's log is the full list.

### Known issues

Seen on a device and not fixed:

- The error boundary's details box is empty.
- SegmentedControl's light and dark examples both follow the app's theme.
- Going from the surface lab to the themed showcase by `replace` loses the
  palette: the new screen mounts before the old one's cleanup runs.
- **Android:** the status bar's icons stay dark over the media viewer's black
  background.
- **Android:** focus moved with a hardware keyboard draws the system's grey
  highlight on plain views.
- A multiline field is tight under its last line.
- Once each, not reproduced: the first Accordion trigger drew grey after a
  relaunch, and pages pushed after a link had opened on a replaced root had no
  back button.

## Configuration

`nitro-app/.env` (see `.env.example`), read when the dev server starts. Only
`EXPO_PUBLIC_*` keys are read, and they are inlined into the bundle: never a secret.

| Name | Holds |
|---|---|
| `EXPO_PUBLIC_API_URL` | The template server's origin. A phone needs an address it can reach: `adb reverse` for a local server, or a deployed one |
| `EXPO_PUBLIC_USER_POOL_ID`, `EXPO_PUBLIC_USER_POOL_CLIENT_ID` | The Cognito pool and its public app client (`ALLOW_USER_AUTH`, `ALLOW_REFRESH_TOKEN_AUTH`, no secret) |
| `EXPO_PUBLIC_BILLING_ENABLED` | `true` shows the billing actions |
| `EXPO_PUBLIC_APP_NAME` | As in the Expo app |
| `EXPO_PUBLIC_APP_SCHEME` | The scheme of links into the app. Defaults to `templatenitro` |

The scheme is also registered in `ios/NitroUI/Info.plist` and
`android/app/src/main/AndroidManifest.xml`; change all three together. It
differs from the Expo app's so both can be installed on one device.

Leave `EXPO_PUBLIC_COGNITO_DOMAIN`, `EXPO_PUBLIC_AUTH_SOCIAL_PROVIDERS` and
`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` unset here: each turns on a sign-in this
app has no client for.

## The native module

`Modules/Host` (`app-host`) fills what NitroUI 0.6.1 has no API for. Each piece
is small and takes a NitroUI view or nothing:

| Piece | Why |
|---|---|
| Text input options | Keyboard type, return key, capitalisation, autofill, secure entry, text colour, font and alignment, submit on return |
| Accessibility | Label, role, state, hint and test id on any view |
| `PassthroughView` | A view that takes no touches itself but lets its children take them (`pointerEvents="box-none"`) |
| A tap claim for text fields (iOS) | A tap on a focused field is the field's, not the scroll view's behind it |
| Scrolling | `scrollTo` from code, keyboard dismiss mode, scroll-edge effects off for a mirrored list |
| Alerts, haptics, clipboard | The system's own |
| Secure store | The keychain on iOS, the Keystore on Android, for the session |
| Chrome colours | The window tint on iOS; the tab bar's colours on Android, which NitroUI hardcodes |
| App events | The link the app was launched with, links while it runs, and active, inactive and background. They come from the scene delegate and the Activity, which hand them to the module |
| Media picker | `PHPickerViewController` on iOS and Android Photo Picker (`PickVisualMedia` / `PickMultipleVisualMedia`), copying selections to cache with dimensions, MIME type, size, duration and EXIF |
| File access & upload | Cache/document directories, stat, byte read/write/delete, and streaming disk-to-HTTP uploads with progress callbacks and task cancellation |
| Image & thumbnail processing | Orientation-aware dimension probing, HEIC decoding, resizing and JPEG/PNG/WebP re-encoding (`ImageIO` / `ImageDecoder`), plus video frame extraction (`AVAssetImageGenerator` / `MediaMetadataRetriever`) |
| `MediaPlayer` & `VideoSurfaceView` | `AVPlayer` + `AVPlayerLayer` / `AVPlayerViewController` on iOS, Media3 `ExoPlayer` + `PlayerView` (`TextureView`) on Android, backing `expo-video` and `expo-audio` |

## Patches to NitroUI

Two fixes that could not be made from outside the packages. `bun install`
applies them (`patchedDependencies` in `package.json`), and both need a native
rebuild to take effect.

- **`nitro-ui-renderer`: iOS layout rounds to pixels.** NitroUI created every
  layout node with a scale of 1, so frames were rounded to whole points and a
  hairline came out 0 or 1 point thick depending on where it fell: list
  separators went missing row by row. The patch passes the screen's scale, as
  Android already does.
- **`nitro-ui-layout-yoga`: React Native's layout rules.** React Native runs
  Yoga with every erratum on. NitroUI runs it with Yoga's default, which leaves
  three out (`StretchFlexBasis`, `AbsolutePositionWithoutInsetsExcludesPadding`,
  `AbsolutePercentAgainstInnerSize`). The template's screens were written
  against React Native's set, so the patch turns all of them on. Of 63 screens
  compared before and after on iOS, one changed (MediaSelectionBar puts "Select
  all" on its own line).

After `bun patch --commit`, `node_modules/<package>` is a real directory instead
of a link into Bun's store, and the package's own imports stop resolving
(`UNRESOLVED_IMPORT`). Delete that directory and run `bun install`.

## How touches work

React Native gives a tap to the innermost view that wants it and to nobody
else. NitroUI does not, and the two platforms differ:

- **iOS** uses plain tap recognisers. UIKit lets one recognise, innermost
  first, which is already the rule.
- **Android** tells every recogniser on the way down to the touched view, so a
  button inside a pressable card fired both, and a tap on a dialog's own surface
  reached the scrim behind it and closed the dialog.

`rn/press.ts` makes the rule hold on both. On Android every recogniser that
hears a tap joins a list, and after the event the innermost one that claims the
tap is the only one fired. `View` takes the responder props the kit's overlays
are built on (`onStartShouldSetResponder`, `onResponderRelease`, `onTouchEnd`),
for taps only. An Android view with no recogniser lets touches through to what
is behind it, so plain views get one that does nothing.

A scroll view puts the keyboard away on a tap nothing inside claimed
(`keyboardShouldPersistTaps` of `never` behaves as `handled`: a button under the
tap is still pressed).

A drag is asked about once. React Native asks `onMoveShouldSetPanResponder` on
every move, so a rule such as "more than 10 points sideways" passes a few moves
in. A NitroUI pan recogniser asks at the moment the drag starts, when it has
travelled almost nowhere. `PanResponder` here answers with the drag's direction
(from its velocity) and 24 points of travel, which is what the same rule would
see a few moves later.

## Checks

What exists to run:

- `bun run typecheck`: this app's files.
- `bun run test`: 51 tests that need no device.
- `bun run nitro-ui test … Modules/Host/tests/host`: the native module, 31 tests
  on a device.
- Everything visual is checked by driving the app on a simulator and a phone
  through the log sink's commands and screenshots. There is no UI test suite.

The last pass ran on an iPhone 17e simulator (iOS 27.2), a Pixel 6a (Android
17) and a Pixel 10 emulator (Android 16). On the simulator it covered all 62
gallery and demo routes in screenshots. On the simulator and the phone it
covered text input, the keyboard, overlays, the drawer's swipe, carousels,
links and app state. The browser hand-off and the module's tests ran on the
simulator and the emulator.

A release build of each platform was built, installed and launched there with
no dev server running: the home screen, a component page and a template opened
by link, a dialog, and Android's Back closing it.

## Findings

What worked:

- **The template's source runs unchanged.** 46 components, 17 templates and the
  app shell came across by supplying `react-native` and a few modules underneath
  them, about 5,600 lines in `rn/` and 1,900 in `shims/`.
- **`@rn-primitives` works as is**, including its portal, once the bundle holds
  one copy of each module.
- **A local Nitro module is quick to write.** The spec is a TypeScript
  interface; `nitro-ui prepare` generates the Swift and Kotlin glue.
- **Yoga layout matches** React Native's once it runs with the same rules
  ([Patches to NitroUI](#patches-to-nitroui)): screens laid out for one needed
  no changes for the other.
- **The port found two bugs in the kit**, both fixed in `packages/ui`: the web
  text field ignored `keyboardType`, and changing a field to the underlined
  variant threw.
- **The unsupported list writes itself.** `rn/` records each prop it has to drop
  once (`rn/unsupported.ts`) and the log sink collects them.

What NitroUI 0.6.1 lacks, beyond the list under "Where it differs": gesture
relations between recognisers, the position of a touch, scroll position from
code, text input options, any accessibility API, `box-none`, incoming links,
app state, colours for Android's tab bar and header, and public-env inlining.
The native module fills most of these.

What looks like a bug in NitroUI 0.6.1:

- **iOS layout rounds to whole points** (patched here).
- **iOS: a change to the stack's screens during a transition is read as the
  user going back.** The native stack gives UIKit every change as an animated
  transition (`HybridNavigationStack.swift`, `updateControllers`), UIKit does
  not start one while another is in progress, and when the first ends the stack
  reports the screens it asked for and does not find as popped (`didShow`). So
  a push made as navigation became ready, while the first screen was still
  appearing, left the route on the first screen and the window blank, and a
  one-step `replace` popped the screen that replaced the old one. Android's
  stack applies each change at once and reports only Back. The router shim
  works around both: it holds calls until the first screen is up and keeps the
  held ones apart (`shims/expo-router/hold.ts`; on Android only a `replace` is
  waited for), and does `replace` as a push that removes the old screen once it
  has settled. The cause is read from
  NitroUI's source; the early push with the hold in place has not been run on
  a phone. Not covered: two calls that change the stack within one transition
  later on (a second `push`, or a `back`, within about 0.6 s of a `push`).
- **Android's `blur()` puts the keyboard away whichever field has focus.** After
  the Next key moved focus on, blurring the field it left closed the keyboard.
  `TextInput` blurs on submit only when the field still has focus.
- **A hot update on Android logs** `Android shadows require a hardware-accelerated
  Canvas` when a view with a shadow is on screen. The update still applies.

What bit, and is written down in `AGENTS.md`:

- **Two copies of a module.** An isolated install links packages into a store,
  and a file reached by path was bundled twice: two React contexts, and an
  overlay rendered into a portal host nothing draws. Likewise a package
  published as both `.mjs` and `.js`.
- **State updates every frame starve Suspense.** An animation that set React
  state per frame kept a lazy screen from ever resolving. Animations write to
  the view directly (`rn/direct.ts`).
- **`console.log` of a large object ends the process.** NitroUI's console
  serialises each argument whole. `guardConsole()` reduces arguments first.
- **The React Compiler** runs on every file outside `node_modules`. `rn/`,
  `shims/` and `overlay/` opt out by folder.
- **The dev client runs its saved bundle first**, then the server's. A Pixel 6a
  stopped fetching the new one partway through a session, with nothing logged,
  and ran old code until the saved bundle was deleted
  (`adb shell run-as <package> rm -rf cache/NitroUIDev/Bundles`).
- **`replace` on the native stack** pops the screen that replaced the old one.
  The router shim pushes, then removes the screen underneath.
- **Every text field is 44 points tall** (120 when multiline) unless its layout
  names a height. A height of `NaN` sizes it by its text.
- **Insets belong to the closest view controller.** Under a navigation bar the
  top inset is 0 on Android. Overlays that cover the window read the window's
  (`useOverlayInsets` in `rn/portal.tsx`).
- **`react-native-safe-area-context` answers for the window.** A bar the app
  draws itself under the stack stands on the home indicator, and a screen above
  it that asked `useSafeAreaInsets` left that room a second time. The app sets
  the insets its screens have with the library's own
  `SafeAreaInsetsContext.Provider`, and the hook, `useSafeAreaFrame` and
  `SafeAreaView` under it follow. `SafeAreaProvider` does not measure. Inside
  `WindowPortal` nothing is set, so a sheet or dialog opened from such a screen
  still clears the home indicator. The package README has the example.
- **A mirrored scroll view gets no usable scroll-edge blur** on iOS 26 and
  later, so an inverted list is framed below the bars instead of under them.
- **Android rounds each frame edge to a pixel**, and text padding per side. A
  layout callback that waits for an exact size waits forever without a
  one-pixel tolerance.
- **Android's night mode is the activity's.** The app theme follows the system
  unless the activity is told otherwise; the tab bar has a hardcoded Material
  theme.
- **iOS has no colour scheme before the first window.** NitroUI throws when
  asked, `Appearance.getColorScheme()` answers light instead, and a window that
  opens dark reports no change. The kit's theme store asks while the bundle
  loads, so on a dark phone it stayed light. `attachWindow` now has the scheme
  read again, and `Appearance` tells its change listeners when the first answer
  was wrong, once (`rn/apis.ts`). Nothing in the app calls anything for it.
  Read from NitroUI's source; not run on a phone.
- **The keyboard inset stops at the safe area.** NitroUI reports how far the
  keyboard reaches above the bottom safe area, not above the window's edge.
  `getKeyboardTop()` in `rn/window.ts` is the keyboard's top edge in the window.
- **A border has one width and colour.** A view with different sides gets them
  as strips, or, when its corners are rounded, as a native border on a child
  pushed past the sides that have none (`rn/View.tsx`).
- **No `display: contents`.** `View` renders such a view's children in its place.
- **A scroll view grows to fill a row or a column.** React Native's does in
  both directions; a horizontal one that did not left a carousel one card wide.

## Not proven

- **A real sign-in.** The Cognito client passes its tests against a scripted
  pool and has not signed in to a real one from a device: that needs a test
  account.
- **Billing and live R2 media routes**, which need a signed-in session. The
  browser hand-off was run with a stand-in page and a return link sent from the
  shell, not with Stripe. The media picker, image processing, video thumbnail
  extraction, upload queue and streaming PUT upload (with progress and
  cancellation) are proven against a local HTTP server, not live R2.
- **Layout against the Expo app, side by side.** No Expo build was on the test
  devices. Two places to compare first: MediaSelectionBar's header, and how wide
  a "Full width" button is in the Button page's preview.
- **A screen reader in use.** The module's tests read back what was set on each
  view. VoiceOver and TalkBack were not run.
- **A release build beyond that smoke run.** Everything else was run as a
  development build. Android's release build is signed with the debug key
  (`android/app/build.gradle.kts`), which a store build must replace.
- **Performance.** No cold start, memory or frame-rate measurement.
- **A tablet, or the largest text size.**
