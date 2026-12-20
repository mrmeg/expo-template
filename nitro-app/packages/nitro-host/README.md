# @mrmeg/nitro-host

Native iOS (Swift) and Android (Kotlin) host module for NitroUI 0.6.1, supplying platform APIs and views that React Native and Expo apps expect underneath `@mrmeg/nitro-compat`.

## Capabilities

- **Accessibility:** label, role, state, hint, and test id on any NitroUI view.
- **Text styling:** `letterSpacing`, italic, underline, strikethrough, and rich attributed nested runs (`NSAttributedString` on iOS, `SpannableStringBuilder` on Android).
- **Text input:** keyboard type, return key, capitalization, autofill, secure entry, font/color/alignment, submit callback, and iOS tap claim.
- **Scrolling & refresh:** programmatic `scrollTo`, content offset, keyboard dismiss mode, iOS 26 scroll-edge toggle, and native pull-to-refresh (`UIRefreshControl` on iOS, Material refresh indicator on Android).
- **Navigation chrome:** window tint, Android tab bar colors, Android status bar icon appearance (`light` / `dark` / `auto`), and native left/right header buttons (`UIBarButtonItem` / Android `Toolbar`).
- **Media:** `PHPickerViewController` / Android Photo Picker, disk file stat/read/write/delete, streaming PUT uploads with progress and cancellation, orientation-aware image probing/resizing/HEIC conversion, video thumbnail extraction, and native `AVPlayer` / Media3 `ExoPlayer` video and audio playback.
- **Embedded WebView:** `WKWebView` on iOS and `android.webkit.WebView` on Android with `window.ReactNativeWebView.postMessage`, navigation events, and imperative controls.
- **System & lifecycle:** alerts, haptics, clipboard, keychain/Keystore secure store, app state & incoming URL events, preferred device locales, `PassthroughView` (`box-none`), and native uncaught exception crash persistence.

## Setup

Add `@mrmeg/nitro-host` to a NitroUI app's `dependencies` and run `bun run nitro-ui prepare`. Nitrogen generates the Swift/Kotlin/C++ glue and autolinks the Swift package and Android library automatically.

To forward deep links on iOS, pass launch and runtime URLs through `Thread.main.threadDictionary["AppHost.initialURL"]` and `NotificationCenter.default.post(name: Notification.Name("AppHost.openURL"), ...)` in `SceneDelegate.swift`.
