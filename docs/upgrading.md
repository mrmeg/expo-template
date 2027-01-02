# Upgrading an App's `@mrmeg` Packages

For an app that already uses `@mrmeg/expo-ui` or `@mrmeg/expo-metro` and wants the
current release. Follow it top to bottom from the app's repo; it needs nothing from
this one. An app that has neither package, or is on Expo 55 or older, starts with the
[migration guide](migration-guide.md).

Current: `@mrmeg/expo-ui` **0.51.0** and `@mrmeg/expo-metro` **0.3.0**. A version can be
named here before npm has it, so check first: `npm view @mrmeg/expo-ui version` and
`npm view @mrmeg/expo-metro version`. If npm has an older `expo-ui` patch of the same minor
version, use that. Each half below works without the other: if npm does not have
`expo-metro` 0.3.0 yet, do only the `expo-ui` half and come back for the rest.

Upgrade in a branch of its own. The gains are on web; on iOS and Android this is a
JavaScript change. `expo-ui` alone does not make the first visit smaller: six apps came out
0 to 8 kB larger and no slower. Expect the saving from `expo-metro` and the optional steps.

## What changes with 0.51.0

For an app on `@mrmeg/expo-ui` only; the steps are below. No app code has to change for the
app to build. These are the places to look at.

**From 0.50.x**

| Look at | Why | What to do |
| --- | --- | --- |
| A `Dialog` or `AlertDialog` whose content is a component of your own that scrolls (a list, a picker, a form with its own `ScrollView`) | The kit now scrolls a dialog that is too tall, and it cannot see inside your component. Two scrollers would be nested | `scrollable={false}` on `Dialog.Content`. A `ScrollView` or `FlatList` written directly in `Content` needs nothing |
| A close button that places itself in the corner with `position: "absolute"` inside your own component | It is placed from the part that scrolls and sits about 12 px lower | `scrollable={false}`, or put the `position` in a plain `style` on a direct child of `Content` |
| A dialog, alert or drawer opened by `open`, with no `Trigger` | On a phone the screen reader's focus lands anywhere when it closes, since the system does not say what had it before. On web the kit gives it back by itself, except in Safari | `returnFocusRef={buttonRef}` on `Dialog`, `AlertDialog` or `Drawer`, with the ref of the button that opened it. Not beside a `Trigger` |
| Two buttons in a `View` with `flexDirection: "row"`, outside a dialog | They run off the screen at a large text size, as before: the kit cannot change your row | `<ButtonRow>` in place of the `View`, or `flexWrap: "wrap"` |
| `Tabs`, and the titles of `Drawer.Header`, `EmptyState` and dialogs, at a large text size | Tab labels stop growing at 1.2 times their size, those titles at 2.4 times, and a drawer's title may take two lines, at the normal text size too | Nothing. On a dialog's title your own `maxFontSizeMultiplier` wins |
| A `Button.Icon` whose `size` the app multiplies by the font scale itself | The kit now grows it, up to 1.5 times, so it grows twice | Drop the app's sum |
| Jest tests that check the size of an icon, `Checkbox` or radio, and snapshots with one | React Native's Jest setup reports a font scale of 2, so they are 1.5 times as large there | Update them, or mock `useWindowDimensions` with `fontScale: 1` |
| A layout that counts on the app being a direct child of `UIProvider`, on Android | `UIProvider` puts its children in a `View` with `flex: 1`, so TalkBack cannot read the page behind an overlay | Nothing, unless the app sits in a parent without a height |

```tsx
const deleteRef = useRef<View>(null);

<Button ref={deleteRef} text="Delete" onPress={() => setOpen(true)} />
<AlertDialog open={open} onOpenChange={setOpen} returnFocusRef={deleteRef}>…</AlertDialog>

<Dialog open={picking} onOpenChange={setPicking} returnFocusRef={pickRef}>
  <Dialog.Content scrollable={false}>
    <ContactPicker />{/* has a FlatList inside */}
  </Dialog.Content>
</Dialog>
```

Workarounds the app can drop: a dialog's own `maxHeight` with a `ScrollView` around its text,
`flexWrap` on a dialog's footer, and code that puts the focus back by hand on web.

**From 0.47.x**, all of the above, and:

| Look at | Why | What to do |
| --- | --- | --- |
| `client/icons.json` | 0.48.0 takes Lucide 1.93: 12 icons have a new name and some look a little different | `bunx expo-ui-icons`, and commit what it writes ([step 2.3](#2-mrmegexpo-ui)) |
| A text field near the bottom of a screen on Android, inside the kit's `KeyboardAvoidingView` or `UIProvider` | The default went from `height` to `padding` (0.49.0) | Open the keyboard there once |
| A test that looks for a labeled web `Select` as a `button` | It is a `combobox` (0.49.0) | Change the query |
| The app's own Space key handler on a radio or toggle item, on web | The kit answers Space itself (0.48.0), so it is pressed twice | Remove the app's |
| A `SelectTrigger` without a label | It warns in development (0.49.0) | `accessibilityLabel` with the field's name |
| Menus and dialogs that stay open when the screen changes | They did before too; there is now a call for it | `closeFloatingOverlays()` ([step 2.4](#2-mrmegexpo-ui)) |
| A translated app | New strings: `alert.ok`, `errorBoundary.title`, `.description` and `.retry` (0.48.0) | Add them |
| A `SelectValue` with its own `size` or `style`, on web | They had no effect there and now do (0.49.0) | Look at it once |
| A test that spies on `AccessibilityInfo.announceForAccessibility` for a `TextInput` error or an `UploadQueue` row | The kit calls `announceForAccessibilityWithOptions` (0.48.0) | Spy on that |
| `onOpenChange` on a `Drawer` or `BottomSheet` without `open` | It was never called and now is (0.50.0) | Read what it does |

## 1. Before you start

- Record the first visit to two or three routes, with an empty cache: kB downloaded,
  number of requests, and the time until the page responds on a slow-phone profile.
- Native app with `expo-updates`: save `bunx @expo/fingerprint fingerprint:generate`
  for both platforms.

## 2. `@mrmeg/expo-ui`

1. Set the range to `^0.51.0` and install. Below 1.0 a caret stops at the minor version,
   so `^0.50.0` never picks up 0.51. Then read the lockfile's diff: the install can also
   move a native module, such as `expo-glass-effect` (`expo-router` asks for it with a
   caret). That changes the native fingerprint, so put the old version back, or plan a
   build instead of an over-the-air update.
2. Coming from below 0.48.0, read [Older versions](#older-versions) from your version up.
3. If the app has a `client/icons.json`, run `bunx expo-ui-icons`, and `bunx expo-ui-icons tabs`
   if that file lists `tabIcons`, and commit what they write. It rejects a renamed icon and
   gives the new name. Coming from below 0.48.0, Lucide also redrew about 480 of its icons
   under the same names, so `expo-ui-icons --check` (often `icons:check` in CI) fails until
   you have done this, and some icons look slightly different after. Without that file the
   command fails and there is nothing to do.
4. For an app with menus, popovers, selects, tooltips or dialogs: close open ones when the
   screen changes. Skip this if the app already closes all of them when the path changes.
   Render this before the navigator in the root layout, inside the providers:

   ```tsx
   import { useEffect } from "react";
   import { usePathname } from "expo-router";
   import { closeFloatingOverlays } from "@mrmeg/expo-ui/lib/floatingOverlays";

   function CloseOverlaysOnNavigate() {
     const pathname = usePathname();
     useEffect(() => closeFloatingOverlays({ dialogs: true }), [pathname]);
     return null;
   }
   ```

   `dialogs` is new in 0.50.0. Leave it out if a dialog in the app holds text that must
   survive a change of screen, or keeps a dialog up on purpose while the path changes: without
   it, dialogs stay open as before. An app that closed single menus by giving them a new `key`
   drops that.
5. Give each `SelectTrigger` an `accessibilityLabel` that names its field. It warns in
   development without one.
6. An app that must open its first menu or dialog offline on web calls `preloadOverlays()` from
   `@mrmeg/expo-ui/lib` once the app has started. The code for menus and dialogs now loads
   when the page is idle, or on first use for a visitor who saves data, not as the page
   renders.
7. Run `bunx expo-ui-agents` in the folder of the app's `package.json`, so its `AGENTS.md`
   names the installed versions and says that the app's own rules win. It creates that file if there is none. In a monorepo that
   keeps one `AGENTS.md` at the root, skip this step: the command would add a second file, it
   finds only packages in the app's own `node_modules`, and with `--file` pointed at the root
   the doc paths it writes do not work from there.

Optional, and only when you touch the screen anyway: 0.50.0 adds
`<EmptyState align="leading" />` for a state in place of a list. Nothing moves by itself.

Look for these, which can change a test or a screen:

- `Toggle`, and `outline` or `chip` items of a `ToggleGroup`, in an app with its own
  `primary`: a label that was hard to read is a shade darker or lighter. Drop a label color
  the app set only for that.
- `Screen` with `scroll`, on iOS and Android: a button now works on the first tap while the
  keyboard is up. Drop a `keyboardShouldPersistTaps: "handled"` the app passes for that: with it,
  Android still loses the first tap after a Back swipe hid the keyboard in a sheet.
- A `ScrollView` of the app's own around a `BottomSheet`: give it
  `keyboardShouldPersistTaps="always"`. `"handled"` loses the same tap.
- An `onOpenChange` on a `Drawer` or `BottomSheet` that has no `open`: it was never called and
  now is. Look at what it does.
- A `Dialog` without a description that warns on web: `aria-describedby={undefined}` on
  `Dialog.Content` now silences it.
- A test that finds a labeled web `Select` as a `button`: it is a `combobox`.
- A test that spies on `announceForAccessibility`.
- The app's own Space key handler on or around a radio or a toggle group item, on web: the
  kit now answers Space itself, so the control is pressed twice. Remove the app's.
- An app that translates the kit's strings: new since 0.47.0 are `alert.ok`,
  `errorBoundary.title`, `errorBoundary.description` and `errorBoundary.retry`. Compare the
  app's list with [all the keys](../packages/ui/README.md#translation-keys) too: a missing
  one shows in English without a warning, and older ones such as `input.required` are easy
  to have missed.
- The app's own `event.preventDefault()` in `onOpenAutoFocus`, on a popover whose trigger
  holds a search field: drop it. The kit now leaves the focus in the field, and while that
  line is there Tab does not go from the field into the results.
- The kit's own `KeyboardAvoidingView` on Android (from `@mrmeg/expo-ui`, and the one inside
  `UIProvider`), and no other: the default `behavior` went from `height` to `padding`, as on
  iOS. Check a screen with a text field near the bottom on Android. A bottom padding in the `style` of one that sets no `behavior`, or in
  `keyboardAvoidingProps`, is now replaced by the keyboard's, so put it on a child.
  Look at where each one is imported from: this does not apply to a `KeyboardAvoidingView`
  from `react-native` or `react-native-keyboard-controller`. Leave those as they are; without
  a `behavior` they do nothing.
- A `size` or `style` on `SelectValue`: web used to drop both and now applies them.
- `disabled` on `Select` itself: it had no effect and now works.
- A check in `onValueChange` for a disabled tab: web no longer opens one, so drop it.

## 3. `@mrmeg/expo-metro`

1. Set it to `^0.3.0` in `devDependencies` and install.
2. Wrap the config in `metro.config.js`, and give each checkout its own cache. Without the
   second line a build can reuse another worktree's cache and lose its data loaders
   without an error:

   ```js
   const { getDefaultConfig } = require("expo/metro-config");
   const { withBundleOptimizations } = require("@mrmeg/expo-metro");

   const config = withBundleOptimizations(getDefaultConfig(__dirname));
   config.cacheVersion = [config.cacheVersion, __dirname].filter(Boolean).join(":");

   module.exports = config;
   ```

   Keep the app's own resolvers and the Sentry and Reanimated wrappers; the order does not
   matter. Then delete a zod locale resolver the app copied from this template.
3. Add the import optimizer to `babel.config.js`, next to the plugins the app already has:

   ```js
   const barrelImports = require("@mrmeg/expo-metro/barrel-imports");

   module.exports = function (api) {
     const rewriteBarrels = api.caller(barrelImports.shouldRewriteBarrels);
     return {
       presets: ["babel-preset-expo"],
       plugins: rewriteBarrels ? [barrelImports] : [],
     };
   };
   ```

   Replace an `api.cache(true)`: Babel refuses it together with `api.caller`. The plugin
   only acts on production web bundles. On Expo 56 and 57 it shortens the `react-native`
   and `react-native-screens` imports; the `expo-router` ones need 58.
4. Clear Metro's cache once: `bunx expo export --platform web --clear`.
5. Tree shaking is new to an app that did not set the flags before, and applies to native
   builds too. It can drop code that is imported only for its side effect (a polyfill, a
   module that registers itself), and only a production export shows that. Read
   [What tree shaking breaks](../packages/metro/README.md#what-tree-shaking-breaks), then
   add `expo-export-check` for what the app relies on. `{ treeShaking: false }` keeps the
   app as it was.

## 4. Optional, copied from the template

Worth it when a web first visit matters:

- **Layouts in the first file.** `entry.js`, `entry.web.js` and `"main": "entry"`. List
  only the layouts every page draws
  ([why](bundle-analysis.md#layouts-in-the-entry)).
- **A small brand font on web**, preloaded and cut to the characters in use:
  [Your own typeface](brand.md#your-own-typeface).
- **Words and buttons on a slow phone.** For a server-rendered app
  (`unstable_useServerRendering`). See in one minute whether the app needs it: open the
  production site in Chrome DevTools as a phone, set Network to "Slow 4G" and CPU to "4x
  slowdown", and reload. Is the page blank, or a spinner, for more than a second? Tap a
  button as soon as you see it: does nothing happen, then or later?
  - *Blank page:* the first screen is drawn only in the browser. Draw its heading and first
    sentence in the first pass
    ([what causes it](server-guide.md#first-words-and-early-taps)), and copy
    `scripts/check-server-html.ts` into CI so it stays that way. For a page behind sign-in, copy
    `AuthGate.tsx`, `signInScreen.ts`, `sessionHint.ts`, `shared/ssrSession.ts`, the sign-in
    part of `entry.web.js`, and the two places that call `rememberSignedIn`.
  - *Lost tap:* copy [`client/lib/earlyTaps.ts`](../client/lib/earlyTaps.ts) and its test. In
    `app/+html.tsx` add `EARLY_TAP_CSS` to the global `<style>` and
    `<script>{EARLY_TAP_SCRIPT}</script>` at the end of `<head>`. Buttons and fields now look switched
    off until they work, and links need nothing. Spread `keepsEarlyTap` on the controls that only
    open or navigate, such as the menu button, so their early tap counts. Leave it off any that
    pay, delete, send or save. Remove an early-tap script the app already has: two would press twice.

## 5. Check it

- Typecheck, lint and the full test suite.
- The production web build in a browser, not `expo start`: open a menu, a `Select` and a
  dialog, change the screen with a menu open, and look for console errors.
- A release build on iOS and Android, if the app ships them: the same, plus a text field
  above the keyboard on Android.
- The first-visit numbers from step 1. The template's home page went from 721 to 429 kB
  with all of the above. Your numbers depend on what else the app loads.

**Native fingerprint.** Neither package has native code, and `metro.config.js`,
`babel.config.js`, `main` and web fonts are not inputs, so the change can go out as an
over-the-air update. These do change it: a script added to or edited in `package.json`
(unless the app's `fingerprint.config.js` skips scripts), an upgraded native peer, the app
config, and `.gitignore`. Compare with the value from step 1 before publishing an update.

## Older versions

Newest first. Read up from the version after the one the app has;
[the changelog](../packages/ui/CHANGELOG.md) has every detail. From below 0.35.0, first
follow the "Consumer migration" sections of the
[migration guide](migration-guide.md#consumer-migration-to-0350).

- **0.48.0** needs no code change unless the app uses one of the 12 icon names Lucide 1.93 renamed (`link-2` is `link-horizontal`, `bike` is `person-cycling`; the 0.48.0 changelog lists them, and `expo-ui-icons` rejects an old name and gives the new one), so run `bunx expo-ui-icons` after upgrading: on a server-rendered web route `Tabs`, `Accordion` and `Collapsible` link each trigger to its panel and can come out of a `Hydrated` gate (a trigger's `aria-controls` is now written once the panel it names has mounted, so a test that read it in server-rendered HTML, on a closed trigger or on an unselected tab finds none; an `id`, `aria-controls` or `aria-labelledby` you pass is kept), an `Icon` straight inside `Glass` is painted over the tint on web, and the gap under a `CardHeader` no longer depends on what the server rendered first, so drop a `View` wrapper or a `paddingBottom` an app added for either, and unselected `Toggle` / `ToggleGroup` edges, a loading `Button`'s spinner, a `TextInput`'s focus ring corners, the soft focus halo and the toast's warning glyph now hold their contrast, so drop an edge color, spinner, ring, `focusRing: "offset"` or darker `warning` an app added only for that.
- **0.47.0** needs no code change: on web, menus, selects, popovers, dialogs and toasts opened from a `BottomSheet` now show on top of it and Escape closes a sheet before the `Drawer` under it (drop any workaround an app has for either), and a `Badge` or compact `ThemeSelector` under a centered parent is now centered, so look at the ones that were meant to sit at the start.
- **0.46.0** needs no code change, but on iOS the app's own Dark or Light choice now reaches the native tab bar, `Slider`, keyboard and alerts, so set `statusBarStyle` on the root `Stack` for the clock (the `StatusBar` doc has the lines), pass `"system"` rather than copying `useColorScheme()` into the theme store, and expect a `Button` under a centered parent to be centered. `Button` has one more `View` around it, so a test that reads the style of the button's parent finds that one.
- **0.45.0** removes `SectionHeader`'s `eyebrow` prop (move a label that carried information into `title` or `description`, or onto the data it names) and changes how screens look in the places its changelog entry lists: 48 dp touch targets on Android, a focus ring that is dark in light mode on web, no hairline border on light-mode overlays, headings that stop growing at 58 pt, and a default `ErrorBoundary` fallback.
- **0.44.0** was never published and ships inside 0.45.0: native `TextInput` now applies `style`, `focusedStyle`, `leftElement`, `rightElement`, `clearable` and the underlined and filled variants, which iOS and Android used to drop, so look at every native field that passes them (an app that draws its own leading icon and also passes `leftElement` shows two), and an iPhone field in a bundled Allo preset renders in Allo.
- **0.43.0** drops the muted tile behind `ItemMedia` and `EmptyState` icons (pass `tile` to keep it) and makes `useStaggeredEntrance` fade without sliding unless it gets `type: "fadeSlideUp"`.
- **0.42.0** needs no change.
- **0.41.0** makes `trash` a built-in icon and the default `deleteIcon` of `MediaTile` and `MediaSelectionBar` (was `x`; a `deleteIcon` the app passes is unchanged, an app's own registered `trash` still wins, and `deleteIcon="x"` keeps the old glyph).
- **0.40.0** makes `react-native-reanimated` a required peer (imported only from the package's `.native` files; install it with `npx expo install react-native-reanimated react-native-worklets` at your SDK's version), animates overlays out and `Accordion` / `Collapsible` height, and needs three things from the app: `setupFiles: ["@mrmeg/expo-ui/jest-setup"]` in the Jest config (from 0.42.0; replaces the manual `jest.mock("react-native-reanimated", …)` stub, because Reanimated 4.7 throws on import under Jest — see the package README's Motion section), the worklets Babel plugin kept if the app has its own Babel config, and, recommended, the three `reanimated.staticFeatureFlags` in the app's `package.json` followed by a native rebuild (the steps are in [the changelog](../packages/ui/CHANGELOG.md), `[0.40.0]`, "Upgrading").
- **0.39.0** makes Allo (its sharp cut, Allo Sharp) the default sans in place of Geist and drops the `@expo-google-fonts/geist` dependency: swap a self-hosted `mrmeg-expo-ui-geist` block in `+html.tsx` for the Allo one ([Phase 2](migration-guide.md#phase-2--server-web-output) of the migration guide), replace any raw `"Geist_…"` font family with `StyledText` / `useFontStyle`, re-check tight single-line layouts, and to stay on Geist add `@expo-google-fonts/geist` and pass `useResources({ sans: "geist", sansFonts })` (the steps are in [the changelog](../packages/ui/CHANGELOG.md), `[0.39.0]`, "Upgrading").
- **0.38.0** redraws `Notification` as one compact row on the overlay surface (a notification with only `messages` shows the first as its title, so drop titles like "Success"; a toast that dismisses itself is swiped away on iOS and Android and has a close button only when persistent or on web).
- **0.37.0** moves to Lucide 1.72, which renames 21 icons (`circle-alert` → `circle-exclamation-point`, `triangle-alert` → `triangle-exclamation-point`; the package changelog lists the rest): rename them in `client/icons.json`, run `eslint --fix` for the `name` / `icon` attributes, then `bunx expo-ui-icons`.
- **0.36.0** adds a contrast setting (`standard` / `more`, following the OS by default; an app with its own `+html.tsx` boot script also stamps `data-contrast` in the same `try` as `data-theme`: `var c=localStorage.getItem("user-contrast-preference");root.dataset.contrast=(c==="more"||(c!=="standard"&&matchMedia("(prefers-contrast:more)").matches))?"more":"standard"`, otherwise the first frame paints at standard contrast).
- **0.35.0** makes the Refined look (Geist, neutral greys, radius 8 controls) the default, and `applyLook(classicLook)` keeps the old one (see [Consumer migration to 0.35.0](migration-guide.md#consumer-migration-to-0350)).

## Template changes to carry into an existing app

### Sign-in with the app's own face (needs `@mrmeg/expo-ui` 0.51.0)

One layout for every step, a panel that says what an account is for, and a prompt over the
current screen: a dialog on wide web, a sheet elsewhere. A kit update alone brings only the
full-width code field. An app that never took the template's forms can take just that:
`<InputOTP fullWidth label="…" />`.

1. Take `client/features/auth/` with `signInFace.tsx`, `signInPrompt.ts` and
   `components/`, `client/features/app/SignInPromptHost.tsx` and its line in
   `RootLayout.tsx`, and the `auth`, `errors` and `signInFace` strings.
2. Give it the app's face in `client/features/auth/signInFace.tsx`: the logo, and the panel.
   `SIGN_IN_VISUAL` is gone from `firstRun.tsx`; what it held goes in `SignInPanel`, and
   `<AuthScreen visual>` is no longer a prop.
3. Where a button needs an account, call `openSignIn("Sign in to keep your list")` instead of
   sending the person to another page. The prompt closes by itself once they are signed in.
4. The last digit of a code now submits it, so drop a test step that also presses the button.

### Working without signal (`@mrmeg/ops` 0.3.0)

For an app on operations whose people use it where signal is weak. What each part does is in the
[server guide](server-guide.md#offline). It adds a native module (`expo-network`), so it ships in
a build.

1. Add `expo-network`, `@tanstack/react-query-persist-client` and
   `@tanstack/query-async-storage-persister` (the version of your `react-query`), and give
   `createOpsClient` a `timeoutMs`.
2. Take `client/lib/connectivity.ts` and `.native.ts`, `client/features/offline/`,
   `client/logic/offline/writes.ts`, `lastUser.ts` and `lastUser.native.ts` with the changes to
   `authStore.ts`, `useRereadSession.ts`, and their lines in `RootLayout.tsx`, `useAppStartup.ts`
   and `queryClient.ts`. Add the `/sync-issues` route, the settings row and the `offline` strings.
3. Give `meta: { persist: false }` to every query that must not stay on the phone: signed URLs,
   other people's private data.
4. Choose the writes that may wait and list them in `writes.ts`. A write to something others can
   change too needs `expectedVersion` (see `core/tasks/operations.ts`). Payments never wait.

### Events counted on the server (`@mrmeg/expo-analytics`)

For an app on `@mrmeg/ops` with a database. See [Analytics](server-guide.md#analytics).

1. Copy `core/analytics/`, `server/analytics/`, `app/api/analytics/` and
   `client/lib/analytics/`, and put your own events in the two maps.
2. List `analyticsTrack` in `server/ops/registry.ts`, and call `track(ctx, ...)` in each
   handler that changes something.
3. Call `startAnalytics` and `trackRoute` as `RootLayout.tsx` and `RouteIdentityObserver.tsx`
   do. In `authStore.ts`, call `resetAnalytics` before the auth provider signs out,
   and `setAnalyticsUser` when the signed-in person changes or is known to be gone, an expired
   session included. Take the auth clients' `getCurrentUser` too: it rejects when it cannot read
   the session, so being offline is not taken for signing out. Events with an owner go out only
   with a token whose `sub` is that user id, as Cognito's and Clerk's are.
4. Take `scripts/db.ts` and run `bun run db:install` on each deployment before the new server
   takes traffic. Take `ANALYTICS_LIMIT` in `server/rateLimits.js` and `server/http/rateLimit.ts`,
   and the pruning in `server/ops/runtime.ts`. Set `EXPO_PUBLIC_ANALYTICS_ENABLED=true` where the app is built.

### Emails that follow the app's design (`@mrmeg/email` 0.2.0)

`client/config/brandColors.ts` is now `shared/config/brandTheme.ts`, with corners and font
names beside the colors, and `server/email/brand.ts` builds the email brand from it.

1. Move your colors into `brandColors` in the new file, and change the import in
   `app/+html.tsx`, `client/features/app/appStyleStore.ts`, `scripts/init.ts` and the tests.
2. Take `emailThemeFromKit({ … })` in `server/email/brand.ts`, keeping your own edits.
3. Follow the package's [changelog](../packages/email/CHANGELOG.md), look at
   `bun run email:preview`, then store the Cognito emails again with `bun run auth:emails`.

### Media ownership (`@mrmeg/expo-media` 0.8.0)

Before this change, any signed-in user could read, list and delete every user's media:
the template's handlers checked only that someone was signed in. They now pass
`owner: (auth) => auth.userId`, so files live at `<type>/<userId>/<file>` and each user
reaches only their own. An app that shares files between users must choose a wider owner on
the server first ([Ownership](../packages/media/README.md#ownership)).

It changes live data, so the order matters. Try it on a staging bucket first. The script
only prints until it is given `--apply` or `--delete-originals`.

1. Take `@mrmeg/expo-media` 0.8.0, `owner` in `server/media/handlers.ts`, `sourcePrefixes` in
   `shared/media.ts`, `client/features/app/useClearCacheOnUserChange.ts` and its call in
   `RootLayout.tsx`, and `scripts/migrate-media-owners.ts` with its `media:migrate` script.
2. Export `key,userId` from the app's database to a CSV, run
   `bun run media:migrate --owners owners.csv`, read the plan, and run it again with
   `--apply`. It copies. `bun run media:migrate` alone lists the files with no known owner,
   which nobody will be able to reach.
3. Deploy, and run `--apply` again for what was uploaded in between. It prints
   `oldKey,newKey`: update the keys the database stores right away, since old keys answer
   403 from this deploy on.
4. App builds from before this change cannot delete videos (they also name a thumbnail key
   that is now refused) or show video thumbnails, so raise the minimum version with it.
5. When the app works on the new keys, run `--delete-originals`. Signed URLs handed out
   before stay valid until they expire. The copies are recorded under `.media-owners/` in the
   bucket, which can go once the originals have.

### Billing links by verified email

A Stripe customer found by email is linked only when the sign-in provider says the address is
verified. Before, someone could sign up with another person's address and reach their
billing. Take `server/api/billing/` and the auth verifiers together.

- **Clerk:** the token does not say whether an address is verified until you add it. In the
  Clerk dashboard, under Sessions, Customize session token, add
  `"email": "{{user.primary_email_address}}"` and `"email_verified": "{{user.email_verified}}"`.
  The second says the user has a verified address, not which one, so keep email verification
  on at sign-up. Without these claims, an existing customer who is not linked yet gets a
  new Stripe customer.
- **Cognito:** the app sends the access token, which holds no email, so nobody was linked by
  email and nothing changes. An app that sends ID tokens gets the check.

### Clerk accepts session tokens only

The API refuses every Clerk token that is not a session token, JWT templates included. If the
app calls `getToken({ template: "…" })`, move that template's claims to the session token
(the same dashboard page) and call `getToken()`. Set `CLERK_AUTHORIZED_PARTIES` to your web
origins so a token issued for another site is refused.
