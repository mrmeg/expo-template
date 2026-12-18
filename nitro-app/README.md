# Template on NitroUI

The Expo template, running on [NitroUI](https://nitro-ui.com) (Margelo). NitroUI
is React and TypeScript on its own renderer: UIKit views on iOS, Android views
on Android, Hermes underneath. It is not React Native, and it has no web target.

Nothing was rewritten. The screens are the repository's own source (`client/`,
`core/`, `packages/ui/src`, the routes under `app/`), imported unchanged. This
directory supplies what that source expects to find underneath it:

- `rn/` is the part of `react-native` the template uses, drawn with NitroUI views.
- `shims/` stands in for each Expo or third-party module with no NitroUI build.
- `overlay/` replaces a repository file, by path, where a kit component needs a
  native piece.
- `Modules/Host` is a native module (Swift and Kotlin) for what NitroUI 0.6.1
  does not expose yet.
- `bundler/template.ts` is the bundler plugin that wires the four together.

It is built against **NitroUI 0.6.1**, pinned exactly: `rn/` reaches a few
renderer files by path. NitroUI is pre-1.0 and its API moves.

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
| `bun run ios --device <UDID>` | Build, install and launch on a simulator |
| `bun run android --device <adb serial>` | Build, install and launch on an emulator or phone |
| `bun run typecheck` | Type-checks this app's files (see [Type checking](#type-checking)) |
| `bun run test` | The Cognito client against a scripted pool (`tests/`) |
| `bun run nitro-ui prepare` | Regenerates `.nitro/` after a module's spec (`*.nitro.ts`) changes |
| `bun run nitro-ui test --platform ios --device <id> Modules/Host/tests/host` | The native module's tests, on a device |
| `bun scripts/log-sink.ts <file>` | Collects the app's log lines in a file and passes it commands |

Rebuild the app (`bun run ios`, `bun run android`) after any change under
`Modules/Host/ios`, `Modules/Host/android` or the native projects. JavaScript
changes need only the dev server.

Restart the dev server after editing `bundler/template.ts` or `.env` (it reads
both once), and after deleting a source file (it keeps the file in its graph).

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
- **Auth with Cognito.** Password and emailed-code sign-in, sign-up with or
  without a password, confirmation, password reset, sign-out, delete account,
  the kept session and its refresh, and the bearer token on requests to the
  template's server (`shims/aws-amplify/cognito.ts`).
- **Server calls.** Operations (`/api/ops`, the Tasks demo), the server demo and
  billing status go to `EXPO_PUBLIC_API_URL` with the app's own client code.
- **Accessibility.** Labels, roles, states and test ids reach VoiceOver and
  TalkBack through the native module.
- **System pieces.** Alerts, haptics, the clipboard, the keychain, opening links.

With a blank `.env` every optional feature is closed and says why, as in the
Expo app.

### Where it differs from the Expo app

Not available on NitroUI 0.6.1, each with what the app does instead:

- **No web.** NitroUI targets iOS and Android only.
- **Video and audio do not play.** There is no player view. The kit's players
  draw their poster, controls and layout and stay idle.
- **No photo picker, camera or file access.** Upload in the Media tab ends as if
  the person cancelled.
- **No incoming links.** A link opens in the system browser, and the app is not
  told when the person comes back. So: no social sign-in, no Clerk (its hosted
  page returns by link), and the billing return screen is not reached from
  Stripe. Deep links into the app do not open a route.
- **No app state.** The app is not told when it goes to the background or returns.
- **Not drawn:** `zIndex`, `letterSpacing`, radial gradients (the screen glow),
  glass and blur, a different radius per corner, and styled runs inside a
  `Text` (the whole text takes the outer style).
- **Fonts come only from bundled files.** The code font is a bundled Roboto
  Mono, where the Expo app uses each platform's own monospace.
- **Lists draw every row.** `FlatList` and `SectionList` are scroll views, which
  is fine at the template's sizes and wrong for a long feed.
- **Paging is done in JavaScript.** Carousels, the media viewer and onboarding
  snap with the app's own code, because NitroUI's scroll view has no paging.
- **Animations** that the Expo app runs with Reanimated run with the kit's plain
  `Animated` paths, drawn straight to the view.
- **`@expo/ui` controls** (the native text field, segmented control and slider)
  are the kit's own view-drawn versions.
- **Navigation bars are the platform's.** The header's scroll-driven behaviour
  in the Expo app is UIKit's large title and Android's app bar here. On iOS 26
  and later the back button keeps the system colour.
- **A password is sent as Cognito's `USER_AUTH` PASSWORD factor**, over TLS,
  where Amplify sends an SRP proof. The pool from `scripts/create-cognito-pool.sh`
  allows it.
- **Sentry reports nothing.** The SDK has no NitroUI build; its shim accepts a
  DSN and does nothing.
- **Language follows the device's first locale.** The ordered list of preferred
  languages needs a native call nothing makes yet.

## Configuration

`nitro-app/.env` (see `.env.example`), read when the dev server starts. Only
`EXPO_PUBLIC_*` keys are read, and they are inlined into the bundle: never a secret.

| Name | Holds |
|---|---|
| `EXPO_PUBLIC_API_URL` | The template server's origin. A phone needs an address it can reach: `adb reverse` for a local server, or a deployed one |
| `EXPO_PUBLIC_USER_POOL_ID`, `EXPO_PUBLIC_USER_POOL_CLIENT_ID` | The Cognito pool and its public app client (`ALLOW_USER_AUTH`, `ALLOW_REFRESH_TOKEN_AUTH`, no secret) |
| `EXPO_PUBLIC_BILLING_ENABLED` | `true` shows the billing actions |
| `EXPO_PUBLIC_APP_NAME`, `EXPO_PUBLIC_APP_SCHEME` | As in the Expo app |

Leave `EXPO_PUBLIC_COGNITO_DOMAIN`, `EXPO_PUBLIC_AUTH_SOCIAL_PROVIDERS` and
`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` unset here: each turns on a sign-in that
needs a link back into the app.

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

## Checks

See the pull request or the commit message for the runs behind a change. What
exists to run:

- `bun run typecheck`: this app's files.
- `bun run test`: 21 tests of the Cognito client.
- `bun run nitro-ui test … Modules/Host/tests/host`: the native module on a device.
- Everything visual is checked by driving the app on a simulator and a phone
  through the log sink's commands and screenshots. There is no UI test suite.

## Findings

What worked:

- **The template's source runs unchanged.** 46 components, 17 templates and the
  app shell came across by supplying `react-native` and a few modules underneath
  them, about 5,400 lines in `rn/` and 1,700 in `shims/`.
- **`@rn-primitives` works as is**, including its portal, once the bundle holds
  one copy of each module.
- **A local Nitro module is quick to write.** The spec is a TypeScript
  interface; `nitro-ui prepare` generates the Swift and Kotlin glue.
- **Yoga layout matches** React Native's closely enough that screens laid out
  for one needed no changes for the other.
- **The unsupported list writes itself.** `rn/` records each prop it has to drop
  once (`rn/unsupported.ts`) and the log sink collects them.

What NitroUI 0.6.1 lacks, beyond the list under "Where it differs": gesture
relations between recognisers, the position of a touch, scroll position from
code, text input options, any accessibility API, `box-none`, colours for
Android's tab bar and header, and public-env inlining.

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
- **A hot update on Android logs** `Android shadows require a hardware-accelerated
  Canvas` and the update still applies.
- **`replace` on the native stack** pops the screen that replaced the old one.
  The router shim pushes, then removes the screen underneath.
- **Every text field is 44 points tall** (120 when multiline) unless its layout
  names a height. A height of `NaN` sizes it by its text.
- **Insets belong to the closest view controller.** Under a navigation bar the
  top inset is 0 on Android. Overlays that cover the window read the window's.
- **A mirrored scroll view gets no usable scroll-edge blur** on iOS 26 and
  later, so an inverted list is framed below the bars instead of under them.
- **Android rounds each frame edge to a pixel**, and text padding per side. A
  layout callback that waits for an exact size waits forever without a
  one-pixel tolerance.
- **Android's night mode is the activity's.** The app theme follows the system
  unless the activity is told otherwise; the tab bar has a hardcoded Material
  theme.

## Not proven

- **A real sign-in.** The Cognito client passes its tests against a scripted
  pool and has not signed in to a real one from a device: that needs a test
  account.
- **Billing and the Media tab's server routes**, which need a signed-in session.
- **A release build.** Everything was run as a development build.
- **Performance.** No cold start, memory or frame-rate measurement.
- **A tablet, or the largest text size.**
