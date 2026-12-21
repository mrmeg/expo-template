# NitroUI Updates (`nitro-updates`)

Self-hostable over-the-air Hermes bytecode (`.hbc`) updates for NitroUI apps, with Ed25519 manifest signatures, SHA-256 integrity checks, Static Hermes `frameworkId` matching, OTA image/font assets, and automatic two-phase crash rollback.

## Installation

Add `nitro-updates` to your NitroUI app and run `nitro-ui prepare`:

```sh
bun add nitro-updates
```

### Runtime hook (`nitro-ui-runtime`)

`nitro-updates` requires a small `BundleLoader` hook in `nitro-ui-runtime` (44 lines across iOS and Android) so Release builds can ask an external loader for an alternate `.hbc` bundle path and fall back to the embedded bundle if evaluation throws.

Until upstreamed to `margelo/nitro-ui`, apply the included patch via Bun's `patchedDependencies`:

```json
{
  "patchedDependencies": {
    "nitro-ui-runtime@0.6.1": "patches/nitro-ui-runtime@0.6.1.patch"
  }
}
```

#### Upstream PR summary (`nitro-ui-runtime`)

- **iOS (`Sources/NitroUIRuntime/NitroUIAppDelegate.swift`)**: adds `@MainActor public protocol BundleLoader: AnyObject` (`resolveLaunchBundleURL() -> URL?`, `didFailToLoadBundle(at:error:)`) and `NitroUIAppDelegate.bundleLoader`. In `runJavaScript()`, checks `Self.bundleLoader?.resolveLaunchBundleURL()`, runs that file via `runtime.runJavaScript(fromFileURL:sourceURL:)`, and on error notifies `didFailToLoadBundle`, replaces `runtime = JSRuntime()`, and falls back to the embedded `main.hbc`.
- **Android (`android/src/main/java/com/margelo/nitroui/runtime/NitroActivity.kt`)**: adds `NitroActivity.BundleLoader` (`resolveLaunchBundlePath(context): String?`, `didFailToLoadBundle(context, path, error)`) and `NitroActivity.bundleLoader`. In `startBundled()`, evaluates the custom path with `runtime.evaluateFile(path, path)` and on error notifies `didFailToLoadBundle`, closes the failed session, creates a fresh `JSRuntime(this)`, and falls back to `runtime.evaluateAsset(applicationContext.assets, bundleAsset)`.

### Native registration

- **iOS**: call `registerUpdatesLoader()` alongside `registerDevLoader()` in `AppDelegate.swift` (no-op in Debug builds):

```swift
import NitroUIApp
import NitroUIDev
import NitroUIRuntime
import NitroUpdates
import UIKit

@main
final class AppDelegate: NitroUIAppDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    nitroUIRegisterAppModules()
    registerDevLoader()
    registerUpdatesLoader()
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
```

- **Android**: automatic. `nitro-updates` declares `"nitroUI": { "android": { "activityInitializer": "com.margelo.nitro.updates.UpdatesModule" } }`, so `nitro-ui prepare` wires `NitroActivity.bundleLoader` automatically with zero changes to `MainActivity.kt`.

### OTA asset bundling

Add `nitro-updates/bundler-plugin` to `app.json` so images check `ImageFactory.hasResource(name)` first and fall back to OTA-staged bytes via `nitro-updates`, and OTA fonts register via `Fonts.registerFont`:

```json
{
  "bundler": {
    "plugins": ["./bundler/template.ts", "nitro-updates/bundler-plugin"]
  }
}
```

## JavaScript API

```ts
import {
  checkForUpdateAsync,
  confirmUpdateReady,
  configureUpdates,
  fetchUpdateAsync,
  getLaunchInfo,
  reloadAsync,
  useUpdates,
} from 'nitro-updates'

configureUpdates({
  manifestUrl: 'https://updates.example.com/production/ios/manifest.json',
  runtimeVersion: '1.0.0',
  channel: 'production',
  publicKeyBase64: '<32-byte raw or SPKI DER base64 Ed25519 public key>',
})

// Call once your root screen renders cleanly to clear the crash watchdog.
confirmUpdateReady()

const check = await checkForUpdateAsync()
if (check.isAvailable) {
  await fetchUpdateAsync()
  await reloadAsync()
}
```

### `expo-updates` compatibility adapter

Point `expo-updates` at `nitro-updates/expo-compat` for drop-in compatibility with code written against `expo-updates`:

```ts
import * as Updates from 'nitro-updates/expo-compat'

const { currentlyRunning, isUpdatePending } = Updates.useUpdates()
const result = await Updates.checkForUpdateAsync()
if (result.isAvailable) {
  await Updates.fetchUpdateAsync()
  await Updates.reloadAsync()
}
```

## CLI and self-hosting

Generate an Ed25519 signing key pair:

```sh
bun run nitro-updates keygen --out-dir ./keys
```

Bundle a Release OTA update directory (`manifest.json`, `manifest.sig`, `main.hbc`, `assets/`):

```sh
bun run nitro-updates bundle \
  --entry ./src/index.tsx \
  --platform ios \
  --runtime-version 1.0.0 \
  --channel production \
  --out ./dist/updates/ios \
  --private-key ./keys/private.pem
```

The bundle's static framework id has to equal the installed binary's, and the bundler's output depends on the folder it runs in. `bundle` therefore builds from the folder the native build bundles from: `ios/` for iOS, as Xcode's Bundle JavaScript phase does, and the app root for Android, as the Gradle plugin does. Built from anywhere else, an iOS update is refused with `frameworkId mismatch`.

Verify an update directory before uploading to R2, S3, or any static host:

```sh
bun run nitro-updates verify \
  --dir ./dist/updates/ios \
  --public-key ./keys/public.base64
```

Upload the output directory to any static server. Clients fetch `manifest.json` and read the signature from the `X-Nitro-Signature` HTTP header or the sibling `manifest.sig` file.

## Crash-rollback protection

`UpdateStore` uses a two-phase persistent watchdog (`state.json` written atomically):

1. Before returning a staged or verified `main.hbc` path to `NitroUIAppDelegate` or `NitroActivity`, `UpdateStore` records `pendingLaunchUpdateId` and increments `launchAttempts` on disk.
2. If evaluating `main.hbc` throws synchronously (for example, a Static Hermes `frameworkId` mismatch or syntax error), `didFailToLoadBundle` immediately blacklists that update, increments `rollbackCount`, sets `isEmergencyLaunch = true`, and the runtime falls back to embedded `main.hbc` in the same launch.
3. If the app crashes natively or exits before JavaScript calls `confirmUpdateReady()`, the next launch detects the unconfirmed `pendingLaunchUpdateId`, blacklists it, increments `rollbackCount`, sets `isEmergencyLaunch = true`, and falls back to `verifiedUpdateId` (if one exists) or the embedded bundle.
4. Once `confirmUpdateReady()` runs, the active update is promoted to `verifiedUpdateId`, the pending flag is cleared, and obsolete update directories are pruned.
5. When the installed store binary version changes (`CFBundleShortVersionString+CFBundleVersion` on iOS, `versionName+longVersionCode` on Android), stale OTA state is automatically cleared so the new embedded bundle boots cleanly.
