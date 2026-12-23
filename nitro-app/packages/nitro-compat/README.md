# @mrmeg/nitro-compat

Reusable React Native, Expo, and Reanimated compatibility layer plus parameterized Rolldown bundler plugin for running an Expo app's mobile source tree on NitroUI 0.6.1.

## What is inside

- `src/rn/`: React Native surface drawn with NitroUI views and `@mrmeg/nitro-host`, including native recycled `FlatList`/`SectionList` on NitroUI `List` (`FlatList` calls `onEndReached` from measured rows and when its last row mounts; `SectionList` does not yet), native pull-to-refresh (`RefreshControl`), sticky headers, rich styled `Text` (`letterSpacing`, italic, underline, strikethrough, nested styled runs), `TextInput`, `Image`, `ScrollView`, `Animated`, `PanResponder`, `StatusBar`, `Alert`, `Modal`, and `WindowPortal`.
- `src/shims/`: drop-in modules for `expo-router` (with native `headerRight`/`headerLeft` buttons, `initialLinkState` for the launch link, and `router` calls made before the first screen is up held and run in order once it is), `react-native-reanimated` (main-thread direct-style animations), `expo-notifications` (backed by `nitro-notifications`), `expo-updates` (backed by `nitro-updates`), `react-native-webview` (backed by `@mrmeg/nitro-host`), `@sentry/react-native` (HTTP Envelope client + native crash flush), `aws-amplify` (Cognito `USER_AUTH` + Managed Login PKCE OAuth2), `expo-image`, `expo-video`, `expo-audio`, `expo-image-picker`, `expo-file-system`, `expo-image-manipulator`, `expo-localization`, `expo-haptics`, `expo-clipboard`, `expo-web-browser`, and `react-native-safe-area-context`.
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

## Colour scheme

On iOS NitroUI cannot give the colour scheme until the app's first window exists, and a window
that opens dark reports no change. Until then `Appearance.getColorScheme()` answers light. When
the app calls `attachWindow` (`rn/window.ts`) the scheme is read again, and if the earlier answer
was wrong every `Appearance.addChangeListener` listener is told the real one, once. A store that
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
- `SafeAreaView` pads by the closest view controller's insets and by no more than the set ones, so
  a covered edge is not padded again. A set inset larger than the view controller's adds nothing.
- `SafeAreaProvider` passes its children through. It does not measure from its own edge, and it
  does not read `initialMetrics`.
- Inside `WindowPortal` (`Modal`, and the kit's sheets, dialogs and toasts) nothing is set: an
  overlay covers the window whichever screen opened it. A component that pads an overlay from
  outside the portal reads `useOverlayInsets` (`rn/portal.tsx`), which set insets never change.
  `DEFAULT_TEMPLATE_PATCHES` gives the kit's `Dialog`, `MediaViewer`, `BottomSheet` and
  `Notification` that hook.
- The kit's own `useWindowInsets` reads the closest view controller's insets from NitroUI, and set
  insets do not reach it.
