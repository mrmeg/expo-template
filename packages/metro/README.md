# @mrmeg/expo-metro

The Metro bundle optimizations Expo apps keep copying from this template,
as one tested package so they stop drifting:

- **Tree shaking on every build.** Sets `EXPO_UNSTABLE_TREE_SHAKING` and
  `EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH` when `metro.config.js` loads. Expo reads
  both after loading that file, so `expo export`, `export:embed` (Xcode, Gradle,
  EAS) and `eas update` all tree-shake with no `.env`.
- **Zod locale stub.** `export * as locales` in zod's core, mini, and classic
  entries keeps every language pack (~280 kB raw on web) however the app imports
  zod. The resolver rule resolves zod's own `../locales/index` import to an empty
  module in client bundles.
- **Export check.** `expo-export-check` fails CI when a finished export no longer
  holds code the app needs ([below](#check-the-export)).

**Status:** on npm. Plain CommonJS with `index.d.ts`, no build step, no
dependencies, MIT-licensed ([`LICENSE`](LICENSE)). What these
optimizations save, and what tree shaking breaks, is measured in
[`docs/bundle-analysis.md`](../../docs/bundle-analysis.md).

## Install

```sh
bun add -d @mrmeg/expo-metro
```

Node only: it runs while Metro loads `metro.config.js`. Never import it from
`app/`, `client/`, or app code that ships in a bundle. `expo` is an optional peer
(`>=52`): the package never requires it, but the env flags mean nothing without
Expo's CLI.

Upgrading an app that already has it: [`docs/upgrading.md`](https://raw.githubusercontent.com/mrmeg/expo-template/main/docs/upgrading.md).

## Usage

```js
// metro.config.js
const { getDefaultConfig } = require("expo/metro-config");
const { withBundleOptimizations } = require("@mrmeg/expo-metro");

const config = getDefaultConfig(__dirname);

module.exports = withBundleOptimizations(config, {
  treeShaking: true, // default
  zodLocaleStub: true, // default
});
```

| Option | Default | Effect |
|--------|---------|--------|
| `treeShaking` | `true` | Set both env flags to `"1"` when unset. `false` leaves them alone, for apps that set them only in web build scripts so native output and OTA fingerprints stay unchanged. |
| `zodLocaleStub` | `true` | Stub zod's locale barrel in client bundles. `node` and `react-server` bundles keep it. |

An unknown option name or a non-boolean value throws.

### Opting out

Set a flag to `0` in the process environment before Metro starts:

```sh
EXPO_UNSTABLE_TREE_SHAKING=0 EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH=0 bun run build
```

The flags are set when `withBundleOptimizations` runs, which is during config
load. That is early enough for Expo, but it means a `=0` opt-out has to be in the
environment already: a value that only a dotenv file defines is loaded after the
config and is too late. Only an unset flag is changed, so `0` (or any value) that
is already there wins.

### Composing with other wrappers

`withBundleOptimizations` wraps whatever `config.resolver.resolveRequest` is when
it runs, calling it (or `context.resolveRequest`) for every request it does not
answer, and returns a new config with every other key intact. The Sentry and
Reanimated wrappers do the same, so the order does not matter:

```js
module.exports = wrapWithReanimatedMetroConfig(
  withSentryFeedbackResolver(
    withSentryResolver(withBundleOptimizations(config), false),
    false
  )
);
```

If your own `resolveRequest` replaces `config.resolver.resolveRequest` after this
runs, call the previous one from it, as the template's `metro.config.js` does.

### Predicates

The rules are exported so an app with its own resolver can compose them:

```js
const { isZodLocaleBarrelImport } = require("@mrmeg/expo-metro");

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    isZodLocaleBarrelImport({
      moduleName,
      originModulePath: context.originModulePath,
      environment: context.customResolverOptions?.environment,
    })
  ) {
    return { type: "empty" };
  }
  return context.resolveRequest(context, moduleName, platform);
};
```

Also exported: `isServerEnvironment(environment)`, `packageOfModulePath(filePath)`
and `TREE_SHAKING_ENV`.

## See through barrels

Tree shaking keeps every export of a barrel that a CommonJS module requires, since
`require()` can reach any of them, and it is global: an export used by any route stays
alive in the barrel, so a barrel the first chunk imports brings all of it along.
`expo-router` ships CommonJS, which holds react-native-web's whole index and the router's
own tab views, toolbars and previews for an app that uses only `Stack`. A Babel plugin
points those reads at the module that defines each export:

```js
// babel.config.js
const barrelImports = require("@mrmeg/expo-metro/barrel-imports");

module.exports = function (api) {
  const rewriteBarrels = api.caller(barrelImports.shouldRewriteBarrels);
  return {
    presets: ["babel-preset-expo"],
    plugins: rewriteBarrels ? [barrelImports] : [],
  };
};
```

`shouldRewriteBarrels` accepts web production client bundles only. Native has no
splitting, servers send nothing to a browser, and dev keeps the stock graph.

| Form | Becomes |
|------|---------|
| `_reactnative().View`, `rn.View` from `require("react-native")` | `require("react-native-web/dist/exports/View").default` |
| `screens.featureFlags` from `require("react-native-screens")` | `require("react-native-screens/lib/module/flags").featureFlags` |
| `import { Stack } from "expo-router"` | `import { default as Stack } from "expo-router/build/layouts/StackClient"` |
| Inside `expo-router`: a relative `require` of a pure re-export file | A `require` of the module that defines the name |

A binding with any other use (passed around, a computed read, a name with no target)
stays on the barrel, and a relative file counts as a barrel only if its top level does
nothing but declare re-exports. When the plugin is unsure it ships too much instead of
breaking. The `import { Stack } from "expo-router"` rows need `expo-router` 58; on SDK 56
and 57 only the `react-native` and `react-native-screens` rows apply.

Pass `{ packages: [...] }` to follow barrels in other packages that ship compiled
CommonJS; the default is `["expo-router"]`. Check such a package first: a file its barrel
re-exports no longer runs unless something imports it, so one that others rely on for a
side effect (a registration, a polyfill) would be skipped.

Metro's transform cache does not see this plugin. After adding or changing it, delete
the cache (`/tmp/metro-cache`) or run the export with `--clear`.

## What tree shaking breaks

Tree shaking drops an export nothing imports, so side effects that depend on an
import being kept can disappear, and the zod stub makes `z.locales.*` empty
(import a language pack from `zod/locales` instead; default English messages are
unaffected). `expo start`, Jest and `tsc` all keep the dropped code, so only the
production export shows the loss. Seen in real apps:

- a polyfill imported as `import "intl-pluralrules"`
- a web module imported only so that it registers itself
- Sentry's browser tracing, reached by name through the `@sentry/react` barrel:
  errors still arrived, spans stopped

The reasoning and measurements are in
[`docs/bundle-analysis.md`](../../docs/bundle-analysis.md).

## Check the export

`expo-export-check` reads a finished `expo export` folder and a list of strings
that must be in its client JavaScript, and exits 1 naming each one that is not.
It needs no build of its own: run it after the export CI already makes.

```json
{
  "web": [
    { "name": "Sentry browser tracing", "marker": "auto.pageload.browser" }
  ],
  "ios": [
    {
      "name": "Plural rules polyfill",
      "marker": "Not a valid plural type",
      "fix": "`require` intl-pluralrules inside a function that runs, not as a bare import."
    }
  ]
}
```

```sh
expo export -p web --output-dir dist
expo-export-check                      # dist, export-checks.json
expo-export-check out --config ci/checks.json
expo-export-check dist --platform web  # only the web checks, for a web-only job
```

| Key | Meaning |
|-----|---------|
| `name` | What the app loses without it |
| `marker` | Text from a string literal inside the module that must ship |
| `fix` | Optional. What to do when it is missing, printed instead of the general advice |

Each platform is searched on its own, so a web hit cannot satisfy an iOS check.
Only `_expo/static/js/<platform>/` is read (`.js` and Hermes `.hbc`), under
`client/` when the export has server output. Server bundles, source maps,
precompressed copies, HTML and files from `public/` never count.

It also exits 1 when it cannot tell: no JavaScript for a listed platform, no
checks, invalid JSON, an unknown key, or a file it cannot read.

### Choosing a marker

A marker has to disappear when its module does:

1. Open the module that does the work, not the package's index, and take a string
   literal from it: an error message, an event name, a storage key. Minifying
   renames identifiers and keeps string contents.
2. Avoid text inside a debug-only branch, which production builds remove, and the
   package's name, which can appear elsewhere.
3. Search the export for it: `grep -rlF --include='*.js' "auto.pageload.browser" dist/client/_expo/static/js/web`.
   Every file listed should be one that holds that module. The command prints the
   file too.
4. **See it fail.** Remove the import, or write it the way that broke, export
   again and run the check. If it still passes, either the text is also somewhere
   else or its module still ships; both ways, this marker does not guard against
   that mistake.

The command refuses markers that make this unreliable: under 8 characters,
non-ASCII text, quotes and backslashes (a build rewrites them), and bare
identifiers. `browserTracingIntegration` is the trap: the call
`Sentry.browserTracingIntegration()` keeps that name after the module is gone.

There is no "must be absent" check, because a misspelled one would pass forever.

A found marker proves the code shipped, not that it runs. The Sentry check above
catches the tracing integration leaving the bundle, not tracing that ships and
sends nothing.

### From code

```js
const { checkExport } = require("@mrmeg/expo-metro/export-check");

const { ok, results } = checkExport({
  exportDir: "dist",
  checks: { web: [{ name: "Sentry browser tracing", marker: "auto.pageload.browser" }] },
});
```

`results` lists every check with the `files` that hold its marker. Whatever makes
the command unable to tell throws here.

## Tests

```sh
bun run pkg metro test           # jest packages/metro
bun run pkg metro typecheck      # tsc -p packages/metro/tsconfig.json
bun run pkg metro consumer-smoke # packs the tarball, installs it in a temp project
```

The tests cover the env flags (set, keep a `0`, `treeShaking: false`), the
resolver (fallback, an existing resolver, composition with the real Sentry and
Reanimated wrappers in several orders), each side of the zod rule, and the export
check against small export folders, mostly what must make it fail.

## Release

Same path as the other workspace packages, driven by
[`scripts/release-package.mjs`](../../scripts/release-package.mjs):

```sh
bun run pkg metro typecheck
bun run pkg metro test
bun run pkg metro build           # requires both entry points, the load smoke
bun run pkg metro pack            # bun pm pack --dry-run
bun run pkg metro consumer-smoke
bun run pkg metro release -- --patch --publish
```

Without `--publish`, `release` is a dry run.
[`.github/workflows/publish-packages.yml`](../../.github/workflows/publish-packages.yml)
runs the same release in CI. A push to `main` never makes a package's first
publish, so the first release is a manual run (`package=metro`, `version=0.1.0`)
and needs an `NPM_TOKEN` secret with publish rights; after that, configure npm
trusted publishing with workflow filename `publish-packages.yml`.
