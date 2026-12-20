/**
 * Builds the Expo template's own source for NitroUI.
 *
 * The template's screens live outside this directory (`client/`, `core/`,
 * `packages/ui/src`, …) and were written for React Native and Expo Router.
 * This plugin lets the NitroUI bundle import them unchanged:
 *
 *  - `react-native` resolves to `rn/`, a subset of its API drawn with NitroUI views.
 *  - A module named in `shims/` (`expo-router`, `expo-constants`, …) resolves to that file.
 *  - `@/x` is the repository root, and `@mrmeg/<package>` is that package's source.
 *  - A repository file is replaced by the file at the same repository-relative
 *    path under `overlay/`, when one exists. That is how a kit component that
 *    needs a native piece gets its NitroUI version.
 *  - `original:<repository path>` reaches the replaced file from its overlay.
 *  - `~/x` is this directory, so an overlay can reach `rn/` and `host/`.
 *  - Repository files resolve their npm imports from this app's `node_modules`,
 *    and their platform files the way Metro does (`.ios`, `.native`, then plain).
 *  - `process.env.EXPO_OS` and `process.env.EXPO_PUBLIC_*` become literals, as
 *    Expo's Babel preset makes them.
 *  - `require('./photo.png')` and `require('./Font.ttf')` give the NitroUI asset,
 *    the way Metro gives React Native's.
 *  - `virtual:app-routes` is the route table Expo Router would build from `app/`.
 *  - `virtual:dev-sink` is the address of the development log sink (`rn/debug.ts`):
 *    the dev server's port plus ten, so two dev servers keep separate sinks.
 *  - A web data loader (`loader.ts`, `*.loader.ts`) is replaced by functions that
 *    return nothing: it runs on the server only, as in the Expo app's native bundle.
 */
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { BundlerPluginFactory } from 'nitro-ui-bundler'

const SOURCE_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.json']

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/**
 * The URL scheme that opens this app, unless `EXPO_PUBLIC_APP_SCHEME` names another. `ios/NitroUI/Info.plist`
 * (`CFBundleURLSchemes`) and `android/app/src/main/AndroidManifest.xml` (`android:scheme`) register it and must
 * change with it. It differs from the Expo app's so both can be installed on one device.
 */
const APP_SCHEME = 'templatenitro'

/** Reads `KEY=value` lines the way Expo does for `EXPO_PUBLIC_` keys. Later files win. */
function readPublicEnv(root: string, mode: string): Record<string, string> {
  const values: Record<string, string> = {}
  for (const name of ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`]) {
    const path = join(root, name)
    if (!isFile(path)) continue
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const match = /^\s*(EXPO_PUBLIC_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
      if (match === null) continue
      const key = match[1] as string
      let value = match[2] as string
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1)
      }
      values[key] = value
    }
  }
  // The scheme the native projects register. A blank value counts as unset, as it does in the Expo app.
  if (!values.EXPO_PUBLIC_APP_SCHEME?.trim()) values.EXPO_PUBLIC_APP_SCHEME = APP_SCHEME
  return values
}

/**
 * Repository files whose `.ios`, `.android` and `.native` versions are passed over
 * for the plain one. Each native version depends on a React Native library with no
 * NitroUI build, and the plain file does the same job with views.
 */
const PLAIN_FILES = new Set([
  // Reanimated worklets drive the Expo app's own header; here the navigation bar is UIKit's or Android's.
  'client/lib/navigation/nativeHeaderScroll',
  'client/components/ScreenGlow',
  // Reanimated shared values; the plain file transitions `height`, which `overlay/.../MotionView` animates.
  'packages/ui/src/hooks/useCollapse',
  // `@expo/ui` SwiftUI and Compose controls.
  'packages/ui/src/components/nativeTextField',
  'packages/ui/src/components/nativeSegmentedControl',
])

/**
 * Edits made to a repository file as it is bundled, where the code picks a
 * native control by `Platform.OS !== "web"` and the control does not exist on
 * NitroUI. The build fails when `find` is no longer in the file, so a change
 * upstream cannot silently undo one.
 */
const PATCHES: { file: string; find: string; replace: string }[] = [
  {
    // The `@expo/ui` text field. The other implementation is the kit's own chrome around `TextInput`.
    file: 'packages/ui/src/components/TextInput.tsx',
    find: 'if (Platform.OS !== "web") {\n    return <NativeTextInput {...props} />;',
    replace: 'if (false) {\n    return <NativeTextInput {...props} />;',
  },
  {
    // The `@expo/ui` segmented control. The other implementation is drawn with views.
    file: 'packages/ui/src/components/SegmentedControl.tsx',
    find: 'if (Platform.OS === "web" || size === "lg") {',
    replace: 'if (true) {',
  },
  // What these draw covers the window, while the hook runs in the screen that opened them. The kit's
  // `useWindowInsets` answers for the closest view controller here (the screen, under its bars), so
  // they read the window's insets from the safe-area shim instead.
  ...['Dialog', 'MediaViewer', 'BottomSheet', 'Notification'].map(name => ({
    file: `packages/ui/src/components/${name}.tsx`,
    find: 'import { useWindowInsets } from "../hooks/useWindowInsets";',
    replace: 'import { useSafeAreaInsets as useWindowInsets } from "react-native-safe-area-context";',
  })),
]

const ROUTES_ID = 'virtual:app-routes'
const SINK_ID = 'virtual:dev-sink'
/** Folders of this app whose files opt out of the React Compiler. */
const UNCOMPILED = ['rn', 'shims', 'overlay']
const ASSET_REQUIRE = /\brequire\(\s*(["'])([^"']+\.(?:png|jpe?g|webp|svg|ttf|otf|mp4|m4v|mov|webm|m4a|mp3|wav|aac))\1\s*\)/g
const FONT_FILE = /\.(ttf|otf)$/
const MEDIA_FILE = /\.(mp4|m4v|mov|webm|m4a|mp3|wav|aac)$/i
const ROUTE_FILE = /\.(tsx|ts|jsx|js)$/
const PLATFORM_SUFFIX = /\.(ios|android|native|web)$/

function isLoaderFile(path: string): boolean {
  const name = basename(path)
  return name === 'loader.ts' || name.endsWith('.loader.ts')
}

/** Every route file under `app/`, as Expo Router names it: `(main)/(demos)/components/[id]`. */
function findRoutes(appDirectory: string): string[] {
  const names = new Set<string>()
  function walk(directory: string, prefix: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        // API routes run on the server.
        if (prefix === '' && entry.name === 'api') continue
        walk(join(directory, entry.name), `${prefix}${entry.name}/`)
        continue
      }
      if (!ROUTE_FILE.test(entry.name)) continue
      const stem = entry.name.replace(ROUTE_FILE, '')
      if (stem.endsWith('.web') || stem.endsWith('+api')) continue
      const name = stem.replace(PLATFORM_SUFFIX, '')
      // Layouts, the HTML document and middleware belong to Expo Router; `src/App.tsx` is this app's shell.
      if (name.startsWith('_layout') || name === '+html' || name === '+middleware' || name === '+native-intent') continue
      names.add(`${prefix}${name}`)
    }
  }
  walk(appDirectory, '')
  return [...names].sort()
}

const template: BundlerPluginFactory = ({ root, platform, mode }) => {
  const repo = resolve(root, '..')
  const overlayRoot = join(root, 'overlay')
  const shimsRoot = join(root, 'shims')
  const appPackage = join(root, 'package.json')
  const publicEnv = readPublicEnv(root, mode)
  const platformSuffixes = platform === undefined ? ['.native', ''] : [`.${platform}`, '.native', '']

  /** `base` with an extension, then `base/index` with one, trying platform files first. */
  function resolveFile(base: string, suffixes: readonly string[]): string | undefined {
    if (isFile(base)) return base
    for (const suffix of suffixes) {
      for (const extension of SOURCE_EXTENSIONS) {
        const candidate = `${base}${suffix}${extension}`
        if (isFile(candidate)) return candidate
      }
    }
    if (isDirectory(base)) {
      for (const suffix of suffixes) {
        for (const extension of SOURCE_EXTENSIONS) {
          const candidate = join(base, `index${suffix}${extension}`)
          if (isFile(candidate)) return candidate
        }
      }
    }
    return undefined
  }

  function insideApp(path: string): boolean {
    return path === root || path.startsWith(root + sep)
  }

  function insideRepoSource(path: string): boolean {
    return path.startsWith(repo + sep) && !insideApp(path) && !path.includes(`${sep}node_modules${sep}`)
  }

  /** The overlay for a repository path without an extension, or the repository file itself. */
  function resolveRepoBase(base: string, useOverlay: boolean): string | undefined {
    const repoRelative = relative(repo, base)
    if (useOverlay) {
      const overlay = resolveFile(join(overlayRoot, repoRelative), ['', ...platformSuffixes.filter(suffix => suffix !== '' && suffix !== '.native')])
      if (overlay !== undefined) return overlay
    }
    return resolveFile(base, PLAIN_FILES.has(repoRelative) ? [''] : platformSuffixes)
  }

  const patches = new Map<string, { find: string; replace: string }[]>()
  for (const patch of PATCHES) {
    const path = join(repo, patch.file)
    patches.set(path, [...(patches.get(path) ?? []), patch])
  }

  /**
   * The repository's own packages, read from source. Each `package.json` names its
   * source files under the `@mrmeg/source` export condition, which is what the
   * Expo app's Metro config reads too.
   */
  const workspacePackages = new Map<string, { directory: string; exports: Record<string, unknown> }>()
  for (const directory of ['ui', 'ops', 'media', 'purchases', 'analytics']) {
    const packageDirectory = join(repo, 'packages', directory)
    const manifest = JSON.parse(readFileSync(join(packageDirectory, 'package.json'), 'utf8')) as { name: string; exports: Record<string, unknown> }
    workspacePackages.set(manifest.name, { directory: packageDirectory, exports: manifest.exports })
  }

  /** `@mrmeg/expo-ui/components/Button` → `packages/ui/src/components/Button`, without its extension. */
  function workspaceBase(source: string): string | undefined {
    for (const [name, { directory, exports }] of workspacePackages) {
      if (source !== name && !source.startsWith(`${name}/`)) continue
      const subpath = source === name ? '.' : `.${source.slice(name.length)}`
      let entry = exports[subpath]
      let wildcard = ''
      if (entry === undefined) {
        for (const pattern in exports) {
          const star = pattern.indexOf('*')
          if (star === -1) continue
          const prefix = pattern.slice(0, star)
          const suffix = pattern.slice(star + 1)
          if (subpath.startsWith(prefix) && subpath.endsWith(suffix) && subpath.length > prefix.length + suffix.length) {
            entry = exports[pattern]
            wildcard = subpath.slice(prefix.length, subpath.length - suffix.length)
            break
          }
        }
      }
      let target = typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>)['@mrmeg/source'] : undefined
      // A source entry split by platform: the plain file, since platform files are chosen below.
      if (typeof target === 'object' && target !== null) target = (target as Record<string, unknown>).default
      if (typeof target !== 'string') return undefined
      return join(directory, target.replace('*', wildcard).replace(/\.(tsx|ts|jsx|js|cjs)$/, ''))
    }
    return undefined
  }

  /** The shim of a package name. A relative import never names one (`../x` would reach out of `shims/`). */
  function shimFor(source: string): string | undefined {
    if (source.startsWith('.') || isAbsolute(source)) return undefined
    return resolveFile(join(shimsRoot, source), ['', ...platformSuffixes.slice(0, 1)])
  }

  return {
    name: 'expo-template-on-nitro-ui',

    // Rolldown otherwise reads the nearest tsconfig of each file, which for repository
    // source is the Expo app's (it extends a file only the Expo install has).
    options(options) {
      return { ...options, tsconfig: join(root, 'tsconfig.json') }
    },

    resolveId(source, importer) {
      if (source.startsWith('\0')) return null
      if (source === ROUTES_ID) return `\0${ROUTES_ID}`
      if (source === SINK_ID) return `\0${SINK_ID}`

      if (source.startsWith('original:')) {
        const base = join(repo, source.slice('original:'.length))
        const file = resolveRepoBase(base, false)
        if (file === undefined) this.error(`${source} names no repository file.`)
        return file
      }

      if (source === 'react-native') return join(root, 'rn/index.ts')
      if (source.startsWith('react-native/')) {
        this.error(`${source} reaches inside react-native, which the NitroUI host does not provide (imported by ${importer}).`)
      }

      const shim = shimFor(source)
      if (shim !== undefined) return shim

      // `rn/host.ts` and `rn/portal.tsx` reach renderer files its package does not export, by path.
      // An isolated install links `node_modules/<name>` into a store, and the package's own imports
      // name the store's copy: without the real path here the bundle holds each of those files twice.
      if (source.startsWith('.') && source.includes('node_modules/') && importer !== undefined) {
        const file = resolveFile(resolve(dirname(importer.split('?')[0] as string), source), [''])
        if (file === undefined) this.error(`${source} names no file (imported by ${importer}).`)
        return realpathSync(file)
      }

      // An `.mjs` file's `./x` means `./x.mjs`. Rolldown tries `./x.js` first, which in a package published
      // both ways is the CommonJS build; that build `require`s its dependencies, so the app would hold both
      // builds of them (two `@rn-primitives/portal` stores: a menu rendered into a host that nothing draws).
      if (source.startsWith('.') && importer !== undefined && importer.split('?')[0]?.endsWith('.mjs') === true) {
        const sibling = `${resolve(dirname(importer.split('?')[0] as string), source)}.mjs`
        if (isFile(sibling)) return sibling
      }

      // `~/rn/style` is this app's own source, from anywhere (an overlay file has no stable relative path to it).
      if (source.startsWith('~/')) {
        const file = resolveFile(join(root, source.slice(2)), platformSuffixes.filter(suffix => suffix !== '.native'))
        if (file === undefined) this.error(`${source} names no file in the NitroUI app (imported by ${importer}).`)
        return file
      }

      if (source.startsWith('@/')) {
        const file = resolveRepoBase(join(repo, source.slice(2)), true)
        if (file === undefined) this.error(`${source} names no repository file (imported by ${importer}).`)
        return file
      }

      if (source.startsWith('@mrmeg/')) {
        const workspace = workspaceBase(source)
        const file = workspace === undefined ? undefined : resolveRepoBase(workspace, true)
        if (file === undefined) this.error(`${source} names no source file (imported by ${importer}).`)
        return file
      }

      if (importer === undefined) return null
      const importerPath = importer.split('?')[0] as string
      if (!isAbsolute(importerPath)) return null

      // An overlay file stands where the file it replaces stood, so its relative imports start there.
      const underOverlay = importerPath.startsWith(overlayRoot + sep)
      const standsAt = underOverlay ? join(repo, relative(overlayRoot, importerPath)) : importerPath

      if (source.startsWith('.')) {
        if (!underOverlay && !insideRepoSource(importerPath)) return null
        const base = resolve(dirname(standsAt), source)
        if (insideApp(base)) return null
        // An overlay importing the very file it replaces gets the original.
        const overlayOfItself = underOverlay && resolveRepoBase(base, true) === importerPath
        const file = resolveRepoBase(base, !overlayOfItself)
        if (file === undefined) this.error(`${source} names no file (imported by ${importerPath}).`)
        return file
      }

      // npm packages imported from repository source come from this app's install.
      if (insideRepoSource(importerPath)) {
        return this.resolve(source, appPackage, { skipSelf: true }).then(resolved => {
          // Resolution walks up, and above this directory is the Expo app's install: packages built for
          // React Native. One of those in the bundle would be a second copy of React, or code that
          // needs native modules this host does not have.
          if (resolved !== null && isAbsolute(resolved.id) && !insideApp(resolved.id)) {
            this.error(
              `${source} is not installed in the NitroUI app and has no shim (imported by ${importerPath}). `
              + `It resolved to ${resolved.id}. Add it to nitro-app/package.json if it runs without React Native, or write shims/${source}.`,
            )
          }
          return resolved
        })
      }
      return null
    },

    load(id) {
      if (id === `\0${ROUTES_ID}`) {
        const appDirectory = join(repo, 'app')
        this.addWatchFile(appDirectory)
        const names = findRoutes(appDirectory)
        // `import()` keeps a screen's module from running until the screen opens.
        const lines = names.map(name => `  { name: ${JSON.stringify(name)}, load: () => import(${JSON.stringify(`@/app/${name}`)}) },`)
        return { code: `export default [\n${lines.join('\n')}\n]\n`, moduleType: 'js' }
      }
      if (id === `\0${SINK_ID}`) {
        const port = Number(new URL(process.env.NITRO_DEV_SERVER_URL ?? 'http://localhost:8081').port) + 10
        return { code: `export default ${JSON.stringify(`http://localhost:${port}`)}\n`, moduleType: 'js' }
      }
      const path = id.split('?')[0] as string
      // These packages publish JSX in `.js` and `.mjs` files.
      if (path.includes('/node_modules/@rn-primitives/') && /\.m?js$/.test(path)) {
        return { code: readFileSync(path, 'utf8'), moduleType: 'jsx' }
      }
      // Bundled video and audio files from `assets/media/` are copied into each app's native bundle
      // during Xcode/Gradle builds and resolved by `Modules/Host`'s `MediaSourceResolver`.
      if (/\.(mp4|m4v|mov|webm|m4a|mp3|wav|aac)$/i.test(path)) {
        return { code: `export default ${JSON.stringify(`bundled-media:${basename(path)}`)}\n`, moduleType: 'js' }
      }
      if (insideRepoSource(path) && isLoaderFile(path)) {
        const source = readFileSync(path, 'utf8')
        const names = [...source.matchAll(/^export\s+(?:const|async\s+function|function)\s+([A-Za-z0-9_$]+)/gm)].map(match => match[1] as string)
        const lines = names.map(name => `export const ${name} = async () => undefined`)
        return { code: `${lines.join('\n')}\n`, moduleType: 'js' }
      }
      return null
    },

    transform: {
      handler(code, id) {
        // Expo's font packages are the one npm source that requires an asset.
        if (id.includes('/node_modules/') && !id.includes('/@expo-google-fonts/')) return null
        let replaced = code
        for (const patch of patches.get(id.split('?')[0] as string) ?? []) {
          if (!replaced.includes(patch.find)) this.error(`The patch for ${id} no longer applies: ${JSON.stringify(patch.find)} is not in the file. Update PATCHES in bundler/template.ts.`)
          replaced = replaced.replace(patch.find, patch.replace)
        }
        replaced = replaced
          .replace(/process\.env\.EXPO_OS\b/g, JSON.stringify(platform ?? 'ios'))
          .replace(/process\.env\.(EXPO_PUBLIC_[A-Z0-9_]+)\b/g, (_match, key: string) => {
            const value = publicEnv[key]
            return value === undefined ? 'undefined' : JSON.stringify(value)
          })
        // Metro's `require` of an asset returns the asset: an ES import does the same here. An
        // image becomes the number React Native code expects (`rn/assets.ts`); a font stays NitroUI's.
        const assets: string[] = []
        let images = false
        replaced = replaced.replace(ASSET_REQUIRE, (_match, _quote: string, path: string) => {
          let index = assets.indexOf(path)
          if (index === -1) index = assets.push(path) - 1
          if (FONT_FILE.test(path) || MEDIA_FILE.test(path)) return `__asset${index}`
          images = true
          return `__assetId(__asset${index})`
        })
        if (assets.length > 0) {
          const imports = assets.map((path, index) => `import __asset${index} from ${JSON.stringify(path)};`)
          if (images) imports.push(`import { registerAsset as __assetId } from '~/rn/assets';`)
          replaced = `${imports.join('')}${replaced}`
        }
        // The compatibility layer reads animated values, refs and native frames while it renders,
        // and the React Compiler would cache those reads. The repo's own code stays compiled.
        const file = id.split('?')[0] as string
        if (UNCOMPILED.some(directory => file.startsWith(join(root, directory) + '/')) && /\.[jt]sx?$/.test(file) && !/^\s*['"]use no memo['"]/.test(replaced)) {
          replaced = `'use no memo';${replaced}`
        }
        return replaced === code ? null : { code: replaced, map: null }
      },
    },
  }
}

export default template
