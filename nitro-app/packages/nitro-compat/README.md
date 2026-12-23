# @mrmeg/nitro-compat

Reusable React Native, Expo, and Reanimated compatibility layer plus parameterized Rolldown bundler plugin for running an Expo app's mobile source tree on NitroUI 0.6.1.

## What is inside

- `src/rn/`: React Native surface drawn with NitroUI views and `@mrmeg/nitro-host`, including native recycled `FlatList`/`SectionList` on NitroUI `List` (`FlatList` calls `onEndReached` from measured rows and when its last row mounts; `SectionList` does not yet), native pull-to-refresh (`RefreshControl`), sticky headers, rich styled `Text` (`letterSpacing`, italic, underline, strikethrough, nested styled runs), `TextInput`, `Image`, `ScrollView`, `Animated`, `PanResponder`, `StatusBar`, `Alert`, `Modal`, and `WindowPortal`.
- `src/shims/`: drop-in modules for `expo-router` (with native `headerRight`/`headerLeft` buttons, `initialLinkState` for the launch link, `router` calls made before the first screen is up held and run in order once it is, `usePreventRemove`, and `configureRouter` for an app's own rules), `react-native-reanimated` (main-thread direct-style animations), `expo-notifications` (backed by `nitro-notifications`), `expo-updates` (backed by `nitro-updates`), `react-native-webview` (backed by `@mrmeg/nitro-host`), `@sentry/react-native` (HTTP Envelope client + native crash flush), `aws-amplify` (Cognito `USER_AUTH` + Managed Login PKCE OAuth2), `expo-image`, `expo-video`, `expo-audio`, `expo-image-picker`, `expo-file-system`, `expo-image-manipulator`, `expo-localization`, `expo-haptics`, `expo-clipboard`, `expo-web-browser`, and `react-native-safe-area-context`.
- `src/overlay/`: NitroUI versions of `@mrmeg/expo-ui` native controls (`MotionView`, `IconGlyph`, `nativeSlider`, `glassLayer`, `SegmentedControl`, `keyboardController`, `useWindowInsets`) and `ErrorScreen`.
- `src/bundler/`: `createNitroCompatPlugin(options)` Rolldown plugin factory.

## Usage in another Expo app

1. Add `@mrmeg/nitro-compat`, `@mrmeg/nitro-host`, `nitro-notifications`, and `nitro-updates` to the NitroUI app's `dependencies`.
2. Create a thin bundler plugin file (e.g. `bundler/template.ts`) and list it in `app.json`:

```ts
import { createNitroCompatPlugin, DEFAULT_PLAIN_FILES, DEFAULT_TEMPLATE_PATCHES } from '@mrmeg/nitro-compat/bundler'

export default createNitroCompatPlugin({
  scheme: 'myapp',
  workspacePackages: ['ui', 'ops', 'media'],
  plainFiles: DEFAULT_PLAIN_FILES,
  patches: DEFAULT_TEMPLATE_PATCHES,
})
```

3. Run `bun install` and `bun run nitro-ui prepare`.

### An app outside this repository

An Expo app that installs `@mrmeg/expo-ui` and `@mrmeg/expo-media` from npm has no `packages/` folder,
and the published packages ship only `dist`. Point the plugin at a checkout of their source instead:

```ts
export default createNitroCompatPlugin({
  repoRoot: '..',
  scheme: 'myappnitro',
  workspacePackages: [],
  sourcePackages: [
    { dir: '../.expo-template/packages/ui' },     // stands at packages/ui: the built-in overlays apply
    { dir: '../.expo-template/packages/media' },
  ],
  extraShimsDir: './shims',
  extraOverlayDir: './overlay',
})
```

A file of a source package stands at `as` (default `packages/<directory name>`) for overlays,
`plainFiles`, `patches` and `original:`.

The packages themselves can be Bun workspaces outside the app's folder
(`"workspaces": ["../.expo-template/nitro-app/packages/nitro-compat", …]`). Their own imports
resolve from the app's install, as if they sat in its `node_modules`, so the bundle keeps one copy
of React, NitroUI and React Navigation.

Route files under `__tests__/` and `*.test.*` / `*.spec.*` files are not routes.

## Holding a screen with unsaved changes

`usePreventRemove` from `expo-router` has Expo Router's contract: the callback is told of a removal
that was blocked, `repeat` lets the screen go and does the call again, and the function the hook
returns stops holding the screen until `preventRemove` changes. The question comes before anything
moves, for `router.replace` too, which here is a push and a later removal of the old screen. A screen
with two such hooks goes once both have let it.

A pop the platform does itself cannot be held. NitroUI's stack takes the screen off for its back
button, for iOS's swipe, and for a modal sheet dragged down or tapped outside on Android, before
navigation hears of it: the question then comes over the screen below, and refusing leaves the native
stack a screen short of navigation. Android's system Back can be taken first: send it through
navigation while a screen is held.

```tsx
import { isRemovalPrevented, navigationRef, subscribeRemovalPrevented } from 'expo-router'

const holding = useSyncExternalStore(subscribeRemovalPrevented, isRemovalPrevented)
// On each screen of the root stack. With nothing to go back to, Back is left to Android, which leaves the app.
options={({ navigation }) => ({
  onAndroidBackPress: holding && navigation.canGoBack() ? () => navigationRef.goBack() : undefined,
})}
```

An app that also passes Back to `BackHandler` listeners (the kit's sheets and menus use them) lets
those answer first: `backPress` and `handleAndroidBack` in the template's `nitro-app/src/App.tsx`.

## Colour scheme

On iOS NitroUI cannot give the colour scheme until the app's first window exists, and a window
that opens dark reports no change. Until then `Appearance.getColorScheme()` answers with the last
scheme its listeners were told, or light. Each time the app calls `attachWindow` (`rn/window.ts`)
the scheme is read again, and if the earlier answer was wrong, or the phone switched while no window
was attached, every `Appearance.addChangeListener` listener is told the real one, once. A store that
reads the scheme while the bundle loads and then listens, as `@mrmeg/expo-ui`'s theme store does,
follows a dark phone with nothing else to call. A module that asks while loading and never listens
keeps the answer it got. `subscribeWindowAttached` (`rn/window.ts`) runs a listener at the same
moment, for anything else that has to wait for the window.

## Safe-area insets

`react-native-safe-area-context`'s `useSafeAreaInsets` answers for the window, or for the native
modal a screen is presented in. An app that covers part of the window itself, such as its own bar
under the stack standing on the home indicator, sets the insets its screens have with the library's
own context:

```tsx
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'

function AboveTheBar({ barShown, children }: { barShown: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets()
  const value = useMemo(() => (barShown ? { ...insets, bottom: 0 } : insets), [insets, barShown])
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>
}
```

- `useSafeAreaInsets` under the provider answers with the set insets, and `useSafeAreaFrame` with
  the frame set by `SafeAreaFrameContext.Provider`.
- `SafeAreaView` pads by the closest view controller's insets, less what the provider took away from
  the window's. Under `AboveTheBar` the bottom loses the home indicator's 34, and the top keeps all
  of its own inset, a translucent navigation bar's height included. A provider can take an inset
  away from `SafeAreaView` and never adds one: a set inset larger than the window's changes nothing
  there, while `useSafeAreaInsets` still answers with exactly what was set.
- `SafeAreaView` takes `edges` as a list or as a record of `off`, `additive` and `maximum`, and
  `mode="margin"`. An inset is added to the caller's own padding (or margin) for that edge.
- `SafeAreaProvider` passes its children through. It does not measure from its own edge, and it
  does not read `initialMetrics`.
- Inside `WindowPortal` (`Modal`, `react-native-screens`' `FullWindowOverlay` and the kit's sheets)
  nothing is set: an overlay covers the window whichever screen opened it. A component that pads an
  overlay from outside the portal reads `useOverlayInsets` (`rn/portal.tsx`), which set insets never
  change. `DEFAULT_TEMPLATE_PATCHES` gives that hook to eight of the kit's overlays: `Dialog`,
  `MediaViewer`, `BottomSheet`, `Notification`, `Select`, `Popover`, `DropdownMenu` and `Drawer`.
  Toasts (`Notification`) are not drawn through `WindowPortal`, and on Android neither are `Dialog`
  and the overlays that use `FullWindowOverlay` on iOS only, so that hook is where they get the
  window's insets. A `Drawer` with `variant="rail"` stands in the page and follows set insets.
- The kit's own `useWindowInsets` reads the closest view controller's insets from NitroUI, and set
  insets do not reach it.
