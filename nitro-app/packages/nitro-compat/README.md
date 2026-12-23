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
