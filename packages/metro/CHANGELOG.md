# Changelog

All notable changes to `@mrmeg/expo-metro` are documented here. This project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **`@mrmeg/expo-metro/barrel-imports`**, a Babel plugin that points imports of a
  barrel at the module defining each export, for barrels tree shaking cannot see
  through: `react-native` and `react-native-screens` read from CommonJS,
  `expo-router`'s public entry, and pure re-export files inside `expo-router`. A
  binding with any use other than a plain named read stays on the barrel.
  `shouldRewriteBarrels` selects web production client bundles for `api.caller`.
- `webAnimatedModule` (default unset) resolves react-native-web's `Animated` to the
  module you name, in every web bundle. `"@mrmeg/expo-ui/animated-lite"` is about a tenth
  of the size. `isWebAnimatedImport` is the predicate.

## [0.2.0]

### Added

- **`expo-export-check`**, a command that fails when tree shaking removed code
  the app needs from a finished `expo export`. `export-checks.json` lists, per
  platform, a name and a string that must be in the client JavaScript (`.js` or
  Hermes `.hbc`). It exits 1 naming each missing one and what to do, and also
  when it cannot tell: a wrong or empty folder, no checks, an unreadable file, or
  a marker that could match something other than its module.
- `checkExport` from `@mrmeg/expo-metro/export-check`, the same check as a
  function.

## [0.1.0]

### Added

- **`withBundleOptimizations(config, options)`**, the Metro bundle optimizations
  the template and the apps built from it kept copying:
  - `treeShaking` (default `true`) sets `EXPO_UNSTABLE_TREE_SHAKING` and
    `EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH` to `"1"` when unset, so `expo export`,
    `export:embed` and `eas update` tree-shake with no env. A `0` already in
    the environment opts out; `false` leaves both flags alone.
  - `zodLocaleStub` (default `true`) resolves zod's own `../locales/index.{js,cjs}`
    import to an empty module in client bundles, dropping every language pack
    (~280 kB raw on web) that `export * as locales` keeps.
- The resolver wraps whatever `config.resolver.resolveRequest` is when it runs
  and falls back to `context.resolveRequest`, so it composes with the Sentry and
  Reanimated wrappers in either order. It returns a new config and keeps every
  other key.
- The pure predicates `isZodLocaleBarrelImport`, `isServerEnvironment` and
  `packageOfModulePath`, and the `TREE_SHAKING_ENV` names, for apps that compose
  their own resolver.
- `index.d.ts`, an `exports` map, an optional `expo` peer dependency
  (`>=52.0.0`), `engines.node >= 18.18`, and `LICENSE` (MIT). No dependencies.
