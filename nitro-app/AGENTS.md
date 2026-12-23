# NitroUI app

Before working on this app, run `bun run nitro-ui upgrade --json` to check whether an SDK upgrade needs native project changes. When migrations are pending, read the skill and guides returned by that command. Apply them within the user's requested scope, or report the pending work. Do not mark migrations complete until their native changes have been validated.

Use the [nitro-ui skill](.agents/skills/nitro-ui/SKILL.md) to find and read the SDK guides and package documentation relevant to the task.

Use [nitro-ui-migrate-react-native](.agents/skills/nitro-ui-migrate-react-native/SKILL.md) when porting an existing React Native or Expo app from source.

Use [nitro-ui-performance](.agents/skills/nitro-ui-performance/SKILL.md) when adding remote images, reviewing a feature for performance, or profiling the app.

`ios/` and `android/` are permanent, user-owned native projects. Native app settings and delegate customizations belong in those projects. Local Nitro modules live in `Modules/`, with their specs, Swift and Kotlin implementations, and native build manifests. `.nitro/` contains disposable build metadata and links to those sources. Run `bun run nitro-ui prepare` after changing module configuration or specs; do not edit generated files in `.nitro/`.

When NitroUI seems to be missing a feature, prop, or API, start with [nitro-ui-missing-api](.agents/skills/nitro-ui-missing-api/SKILL.md). For app-specific native functionality, use [nitro-ui-native-code](.agents/skills/nitro-ui-native-code/SKILL.md) to create or extend an app-local module or native view. The CLI scaffolds modules with `bun run nitro-ui module FeatureName`.

## This app

The Expo template's own source (`../client`, `../core`, `../packages/ui/src`, `../app`) running on NitroUI. [`README.md`](README.md) has the layout, how an import resolves, what differs from the Expo app, and the findings. Read it first.

### Where a change goes

Never edit the repository's source to suit NitroUI: the Expo app runs the same files. When a screen needs something this host lacks, the fix is here, in this order:

1. **`rn/`** when React Native has the prop or API and `rn/` drops or lacks it.
2. **`shims/<module>`** when the source imports a module with no NitroUI build. The file's path is the module's name.
3. **`overlay/<repository path>`** when a repository file needs a different implementation. Import the original as `original:<repository path>` to reuse its types or parts.
4. **`PATCHES` in `bundler/template.ts`** when one line of a file picks a control that does not exist here. Name the exact text; the build fails when it is gone.
5. **`Modules/Host`** when the platform can do it and NitroUI exposes no API. Change the spec (`src/*.nitro.ts`), run `bun run nitro-ui prepare`, implement it in Swift and Kotlin, add a test in `tests/`, rebuild both apps.
6. **`patches/`** only when the bug is inside a NitroUI package and nothing above can work around it. `bun patch <package>`, edit, `bun patch --commit`, then delete `node_modules/<package>` and run `bun install`: the commit leaves a real directory there whose imports no longer resolve. Rebuild both apps, and say in the README what the patch changes and why.

What cannot be drawn is dropped through `noteUnsupported(name, detail)` (`rn/unsupported.ts`), once per name, so the log lists every difference. Do not drop a prop silently.

### Rules that came from a bug

- **One copy of each module.** A file reached by a path into `node_modules` resolves to its real path, and an `.mjs` file's `./x` means `./x.mjs` (`bundler/template.ts`). Two copies of a context or store draw nothing and throw nothing.
- **No React state per frame.** It starves Suspense and a lazy screen never resolves. Write to the view with `rn/direct.ts`.
- **Log through `console` only after `guardConsole()`**, and never log a React element, a navigation object or a view: NitroUI serialises it whole and the process runs out of memory.
- **`rn/`, `shims/` and `overlay/` opt out of the React Compiler** by folder. Code there may read refs during render; code in `src/` may not.
- **Taps go through `tapRecognizer` in `rn/press.ts`.** A raw `TapGestureRecognizer` on Android fires together with every recogniser above it.
- **A `TextInput` needs `height: NaN` in its layout** to size by its text. NitroUI's default is 44 points.
- **An overlay that covers the window reads the window's insets**, not the screen's: `useOverlayInsets` (`rn/portal.tsx`) from the component that opens it, and `react-native-safe-area-context`'s hook inside `WindowPortal`. Outside the portal that hook answers with insets an app has set for its screens (`SafeAreaInsetsContext.Provider`), which are not the overlay's.
- **Android layout is rounded to whole pixels**: compare sizes with a one-pixel tolerance.
- **NitroUI is pinned to 0.6.1.** `rn/host.ts` and `rn/portal.tsx` import renderer files by path, and `patches/` names the version. Read those before raising it, and drop a patch once NitroUI has the fix.
- **The keyboard inset is measured from the bottom safe area**, not from the window's edge. Use `getKeyboardTop()` (`rn/window.ts`) for where the keyboard starts.
- **Blur a field only while it has focus.** On Android `blur()` puts the keyboard away whichever field has it, so blurring the field the Next key just left closes the keyboard under the next one.
- **One change to the native stack at a time.** On iOS a `push`, `replace` or `back` made while the stack is still showing its first screen, or finishing another transition, is undone and can leave the window blank. `shims/expo-router/hold.ts` holds calls until the first screen is up and keeps held ones apart. A new call that changes the stack's screens goes through it (`go`, `hold.submit`), not straight to `navigationRef.dispatch`.
- **A pan recogniser asks once whether the drag is wanted**, with almost no travel. `PanResponder` answers from the drag's direction (`claimState` in `rn/View.tsx`); a rule that needs real distance must not be added beside it.

### Running and checking

- `bun run typecheck` and `bun run test` before a commit. Type errors in repository files are counted, not failed: they are where `rn/` declares less than React Native.
- Check a visual change on **both** an iOS simulator and an Android device. The two differ in touches, insets, rounding and chrome.
- Start the log sink (`bun scripts/log-sink.ts <file>`) and drive the app with its commands (`push <route>`, `replace`, `back`, `top`, `theme`): README, "The log sink and dev commands". Read the file for `[error]` lines after each check.
- Build and launch with `NITRO_DEV_SERVER_URL` set to the dev server's address. The app remembers the address it was launched with, and without it looks on port 8081.
- A fresh install opens onboarding, and the sink's commands land on it: press Skip first.
- **On an Android emulator, `agent-device open` selects its own input method**, and no on-screen keyboard appears. After it, run `adb shell ime set com.google.android.inputmethod.latin/com.android.inputmethod.latin.LatinIME`, do not use `agent-device type` or `keyboard`, and read the keyboard's state from `adb shell dumpsys input_method` (`mInputShown`). A hardware Enter is not the keyboard's Next key: press the key on the screen.
- On iOS, `agent-device open --relaunch` has launched the app with the link of an earlier `--launch-url` in the same session, so the app opened on that route.
- **Before trusting an Android result, delete the dev client's saved bundle and relaunch**: `adb shell am force-stop <package>`, then `adb shell run-as <package> rm -rf cache/NitroUIDev/Bundles cache/NitroUIDev/Downloads`. The client has kept running an old bundle with nothing logged.
- Restart the dev server after editing `bundler/template.ts` or `.env`, and after deleting a file.
- Rebuild the native app after any Swift, Kotlin or native-project change.
