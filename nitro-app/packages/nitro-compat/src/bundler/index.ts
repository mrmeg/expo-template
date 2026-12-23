/**
 * Reusable Rolldown bundler plugin factory for running an Expo / React Native
 * app's source tree on NitroUI.
 *
 * A consuming NitroUI app writes a thin `bundler/template.ts`:
 *
 *   import { createNitroCompatPlugin, DEFAULT_PLAIN_FILES, DEFAULT_TEMPLATE_PATCHES } from '@mrmeg/nitro-compat/bundler'
 *   export default createNitroCompatPlugin({
 *     scheme: 'myapp',
 *     workspacePackages: ['ui', 'ops', 'media'],
 *     plainFiles: DEFAULT_PLAIN_FILES,
 *     patches: DEFAULT_TEMPLATE_PATCHES,
 *   })
 */
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BundlerPluginFactory } from 'nitro-ui-bundler'

const SOURCE_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.json']
const ROUTES_ID = 'virtual:app-routes'
const SINK_ID = 'virtual:dev-sink'
const RENDERER_INTERNAL_PREFIX = 'nitro-ui-renderer-internal/'
const ASSET_REQUIRE = /\brequire\(\s*(["'])([^"']+\.(?:png|jpe?g|webp|svg|ttf|otf|mp4|m4v|mov|webm|m4a|mp3|wav|aac))\1\s*\)/g
const FONT_FILE = /\.(ttf|otf)$/
const MEDIA_FILE = /\.(mp4|m4v|mov|webm|m4a|mp3|wav|aac)$/i
const ROUTE_FILE = /\.(tsx|ts|jsx|js)$/
const PLATFORM_SUFFIX = /\.(ios|android|native|web)$/

export interface SourcePatch {
  file: string
  find: string
  replace: string
}

export interface NitroCompatPluginOptions {
  /** Path to the Expo repository root relative to the NitroUI app root (default: `'..'`). */
  repoRoot?: string
  /** Fallback custom URL scheme when `EXPO_PUBLIC_APP_SCHEME` is unset. */
  scheme?: string
  /** Workspace package folder names under `<repoRoot>/packages/` whose `@mrmeg/source` exports should be resolved directly. */
  workspacePackages?: readonly string[]
  /** Repository-relative module paths (without extension) whose `.ios`/`.android`/`.native` variants should be skipped in favor of the plain file. */
  plainFiles?: Iterable<string>
  /** Exact source replacements verified at bundle time. */
  patches?: readonly SourcePatch[]
  /** Optional app-local directory of additional shims checked before `@mrmeg/nitro-compat`'s built-in shims. */
  extraShimsDir?: string
  /** Optional app-local directory of additional overlays checked before `@mrmeg/nitro-compat`'s built-in overlays. */
  extraOverlayDir?: string
  /** Override the `app/` routes directory relative to `repoRoot` (default: `'app'`). */
  appDir?: string
  /**
   * Packages whose source sits outside `<repoRoot>/packages/`: a kit the app's repository installs
   * from npm but this app builds from a checkout of its source. `dir` is the package directory
   * (holding its `package.json`), absolute or relative to the NitroUI app root. Its files stand at
   * `as` (default `packages/<directory name>`) for overlays, `plainFiles`, `patches` and
   * `original:`, so the built-in overlays for `packages/ui/...` apply to that checkout too.
   * Its `@mrmeg/source` exports win over a same-named package under `<repoRoot>/packages/`.
   */
  sourcePackages?: readonly SourcePackage[]
}

export interface SourcePackage {
  /** The package directory, absolute or relative to the NitroUI app root. */
  dir: string
  /** The repository path its files stand at. Defaults to `packages/<directory name>`. */
  as?: string
}

/**
 * Default repository files in `expo-template` whose `.ios`/`.android`/`.native`
 * siblings depend on `@expo/ui` or Reanimated worklets and should use the plain file instead.
 */
export const DEFAULT_PLAIN_FILES: readonly string[] = [
  'client/lib/navigation/nativeHeaderScroll',
  'client/components/ScreenGlow',
  'packages/ui/src/hooks/useCollapse',
  'packages/ui/src/components/nativeTextField',
  'packages/ui/src/components/nativeSegmentedControl',
]

/**
 * Default source patches for `@mrmeg/expo-ui` controls that branch on `Platform.OS !== "web"`
 * to select `@expo/ui` controls or screen-scoped window insets.
 *
 * The eight overlays read `useOverlayInsets`, not `react-native-safe-area-context`'s hook: they
 * cover the window, so insets an app sets for its screens' content must not reach them. They read
 * it where they are opened, outside `WindowPortal`, which clears set insets only for its children.
 * The Drawer's rail stands in the page, so it keeps the library's hook.
 */
export const DEFAULT_TEMPLATE_PATCHES: readonly SourcePatch[] = [
  {
    file: 'packages/ui/src/components/TextInput.tsx',
    find: 'if (Platform.OS !== "web") {\n    return <NativeTextInput {...props} />;',
    replace: 'if (false) {\n    return <NativeTextInput {...props} />;',
  },
  {
    file: 'packages/ui/src/components/SegmentedControl.tsx',
    find: 'if (Platform.OS === "web" || size === "lg") {',
    replace: 'if (true) {',
  },
  ...['Dialog', 'MediaViewer', 'BottomSheet', 'Notification'].map(name => ({
    file: `packages/ui/src/components/${name}.tsx`,
    find: 'import { useWindowInsets } from "../hooks/useWindowInsets";',
    replace: 'import { useOverlayInsets as useWindowInsets } from "~/rn/portal";',
  })),
  ...['Select', 'Popover', 'DropdownMenu'].map(name => ({
    file: `packages/ui/src/components/${name}.tsx`,
    find: 'import { useSafeAreaInsets } from "react-native-safe-area-context";',
    replace: 'import { useOverlayInsets as useSafeAreaInsets } from "~/rn/portal";',
  })),
  {
    file: 'packages/ui/src/components/Drawer.tsx',
    find: 'import { useSafeAreaInsets } from "react-native-safe-area-context";',
    replace: 'import { useSafeAreaInsets } from "react-native-safe-area-context";\nimport { useOverlayInsets } from "~/rn/portal";',
  },
  {
    file: 'packages/ui/src/components/Drawer.tsx',
    find: 'const insets = useSafeAreaInsets();\n  // Under reduce motion every open, close and swipe-release move takes 0 ms.',
    replace: 'const insets = useOverlayInsets();\n  // Under reduce motion every open, close and swipe-release move takes 0 ms.',
  },
]

const RENDERER_INTERNAL_PATHS: Record<string, string> = {
  ViewRegistry: 'src/ViewRegistry.ts',
  RendererContext: 'src/contexts/RendererContext.ts',
}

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

function isLoaderFile(path: string): boolean {
  const name = basename(path)
  return name === 'loader.ts' || name.endsWith('.loader.ts')
}

/** Reads `KEY=value` lines the way Expo does for `EXPO_PUBLIC_` keys. Later files win. */
export function readPublicEnv(root: string, mode: string, defaultScheme: string): Record<string, string> {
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
  if (!values.EXPO_PUBLIC_APP_SCHEME?.trim()) values.EXPO_PUBLIC_APP_SCHEME = defaultScheme
  return values
}

/** Every route file under `app/`, as Expo Router names it: `(main)/(demos)/components/[id]`. */
function findRoutes(appDirectory: string): string[] {
  const names = new Set<string>()
  function walk(directory: string, prefix: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (prefix === '' && entry.name === 'api') continue
        // Expo Router never makes a route of a test.
        if (entry.name === '__tests__') continue
        walk(join(directory, entry.name), `${prefix}${entry.name}/`)
        continue
      }
      if (!ROUTE_FILE.test(entry.name)) continue
      const stem = entry.name.replace(ROUTE_FILE, '')
      if (stem.endsWith('.web') || stem.endsWith('+api') || /\.(test|spec)$/.test(stem)) continue
      const name = stem.replace(PLATFORM_SUFFIX, '')
      if (name.startsWith('_layout') || name === '+html' || name === '+middleware' || name === '+native-intent') continue
      names.add(`${prefix}${name}`)
    }
  }
  walk(appDirectory, '')
  return [...names].sort()
}

const COMPAT_SRC_ROOT = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'))

export function createNitroCompatPlugin(config: NitroCompatPluginOptions = {}): BundlerPluginFactory {
  const defaultScheme = config.scheme ?? 'templatenitro'
  const plainFiles = new Set(config.plainFiles ?? DEFAULT_PLAIN_FILES)
  const patchList = config.patches ?? DEFAULT_TEMPLATE_PATCHES
  const workspacePackageDirs = config.workspacePackages ?? ['ui', 'ops', 'media', 'purchases', 'analytics']

  return ({ root, platform, mode }) => {
    const repo = resolve(root, config.repoRoot ?? '..')
    const compatRnRoot = join(COMPAT_SRC_ROOT, 'rn')
    const compatShimsRoot = join(COMPAT_SRC_ROOT, 'shims')
    const compatOverlayRoot = join(COMPAT_SRC_ROOT, 'overlay')
    const extraShimsRoot = config.extraShimsDir ? resolve(root, config.extraShimsDir) : undefined
    const extraOverlayRoot = config.extraOverlayDir ? resolve(root, config.extraOverlayDir) : undefined
    const appPackage = join(root, 'package.json')
    const appRequire = createRequire(appPackage)
    const rendererDir = realpathSync(dirname(appRequire.resolve('nitro-ui-renderer/package.json')))
    const publicEnv = readPublicEnv(root, mode, defaultScheme)
    const platformSuffixes = platform === undefined ? ['.native', ''] : [`.${platform}`, '.native', '']
    const sourcePackages = (config.sourcePackages ?? []).map(entry => {
      const directory = realpathSync(resolve(root, entry.dir))
      return { directory, as: (entry.as ?? `packages/${basename(directory)}`).replace(/\/+$/, '') }
    })

    function insideSourcePackage(path: string): boolean {
      return sourcePackages.some(({ directory }) => path === directory || path.startsWith(directory + sep))
    }

    /** The repository path a file stands at: under its external package's `as`, or relative to the repository. */
    function repoKey(path: string): string {
      for (const { directory, as } of sourcePackages) {
        if (path === directory || path.startsWith(directory + sep)) return join(as, relative(directory, path))
      }
      return relative(repo, path)
    }

    /** The file a repository path names: inside an external package when the path starts with its `as`. */
    function repoPath(key: string): string {
      for (const { directory, as } of sourcePackages) {
        if (key === as || key.startsWith(`${as}/`)) return join(directory, key.slice(as.length))
      }
      return join(repo, key)
    }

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

    // Packages the app installs from a folder outside its own (workspaces elsewhere on disk, such as
    // these packages linked from a template checkout). Their own imports resolve from this app's
    // install, as if they sat in its node_modules, so the bundle holds one copy of each module.
    const linkedRoots: string[] = []
    const appManifest = JSON.parse(readFileSync(appPackage, 'utf8')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }
    for (const name of Object.keys({ ...appManifest.dependencies, ...appManifest.devDependencies })) {
      let directory: string
      try {
        directory = realpathSync(dirname(appRequire.resolve(`${name}/package.json`)))
      } catch {
        continue
      }
      if (directory !== root && !directory.startsWith(root + sep) && !directory.includes(`${sep}node_modules${sep}`)) linkedRoots.push(directory)
    }

    function insideLinked(path: string): boolean {
      return linkedRoots.some(directory => path === directory || path.startsWith(directory + sep))
    }

    function insideApp(path: string): boolean {
      return (
        path === root
        || path.startsWith(root + sep)
        || path === COMPAT_SRC_ROOT
        || path.startsWith(COMPAT_SRC_ROOT + sep)
        || insideLinked(path)
      )
    }

    function insideRepoSource(path: string): boolean {
      if (path.includes(`${sep}node_modules${sep}`)) return false
      return insideSourcePackage(path) || (path.startsWith(repo + sep) && !insideApp(path))
    }

    const overlayRoots = [extraOverlayRoot, compatOverlayRoot].filter((d): d is string => d !== undefined && isDirectory(d))
    const shimRoots = [extraShimsRoot, compatShimsRoot].filter((d): d is string => d !== undefined && isDirectory(d))

    function resolveRepoBase(base: string, useOverlay: boolean): string | undefined {
      const repoRelative = repoKey(base)
      if (useOverlay) {
        const platOnly = ['', ...platformSuffixes.filter(suffix => suffix !== '' && suffix !== '.native')]
        for (const ovRoot of overlayRoots) {
          const overlay = resolveFile(join(ovRoot, repoRelative), platOnly)
          if (overlay !== undefined) return overlay
        }
      }
      return resolveFile(base, plainFiles.has(repoRelative) ? [''] : platformSuffixes)
    }

    function overlayRootOf(path: string): string | undefined {
      for (const ovRoot of overlayRoots) {
        if (path.startsWith(ovRoot + sep)) return ovRoot
      }
      return undefined
    }

    const patches = new Map<string, SourcePatch[]>()
    for (const patch of patchList) {
      const path = repoPath(patch.file)
      patches.set(path, [...(patches.get(path) ?? []), patch])
    }

    const workspacePackages = new Map<string, { directory: string; exports: Record<string, unknown> }>()
    for (const directory of workspacePackageDirs) {
      const packageDirectory = join(repo, 'packages', directory)
      const manifestPath = join(packageDirectory, 'package.json')
      if (!isFile(manifestPath)) continue
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { name: string; exports: Record<string, unknown> }
      workspacePackages.set(manifest.name, { directory: packageDirectory, exports: manifest.exports })
    }
    for (const { directory } of sourcePackages) {
      const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')) as { name: string; exports: Record<string, unknown> }
      workspacePackages.set(manifest.name, { directory, exports: manifest.exports })
    }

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
        if (typeof target === 'object' && target !== null) target = (target as Record<string, unknown>).default
        if (typeof target !== 'string') return undefined
        return join(directory, target.replace('*', wildcard).replace(/\.(tsx|ts|jsx|js|cjs)$/, ''))
      }
      return undefined
    }

    function shimFor(source: string): string | undefined {
      if (source.startsWith('.') || isAbsolute(source)) return undefined
      const suffixes = ['', ...platformSuffixes.slice(0, 1)]
      for (const shRoot of shimRoots) {
        const hit = resolveFile(join(shRoot, source), suffixes)
        if (hit !== undefined) return hit
      }
      return undefined
    }

    const uncompiledRoots = [
      compatRnRoot,
      compatShimsRoot,
      compatOverlayRoot,
      ...(extraShimsRoot ? [extraShimsRoot] : []),
      ...(extraOverlayRoot ? [extraOverlayRoot] : []),
    ]

    return {
      name: 'mrmeg-nitro-compat',

      options(options) {
        return { ...options, tsconfig: join(root, 'tsconfig.json') }
      },

      resolveId(source, importer) {
        if (source.startsWith('\0')) return null
        if (source === ROUTES_ID) return `\0${ROUTES_ID}`
        if (source === SINK_ID) return `\0${SINK_ID}`

        if (source.startsWith(RENDERER_INTERNAL_PREFIX)) {
          const key = source.slice(RENDERER_INTERNAL_PREFIX.length)
          const rel = RENDERER_INTERNAL_PATHS[key]
          if (rel === undefined) this.error(`Unknown nitro-ui-renderer internal module: ${source}`)
          return realpathSync(join(rendererDir, rel))
        }

        if (source.startsWith('original:')) {
          const base = repoPath(source.slice('original:'.length))
          const file = resolveRepoBase(base, false)
          if (file === undefined) this.error(`${source} names no repository file.`)
          return file
        }

        if (source === 'react-native') return join(compatRnRoot, 'index.ts')
        if (source.startsWith('react-native/')) {
          this.error(`${source} reaches inside react-native, which the NitroUI host does not provide (imported by ${importer}).`)
        }

        const shim = shimFor(source)
        if (shim !== undefined) return shim

        if (source.startsWith('.') && source.includes('node_modules/') && importer !== undefined) {
          const file = resolveFile(resolve(dirname(importer.split('?')[0] as string), source), [''])
          if (file === undefined) this.error(`${source} names no file (imported by ${importer}).`)
          return realpathSync(file)
        }

        if (source.startsWith('.') && importer !== undefined && importer.split('?')[0]?.endsWith('.mjs') === true) {
          const sibling = `${resolve(dirname(importer.split('?')[0] as string), source)}.mjs`
          if (isFile(sibling)) return sibling
        }

        // `~/rn/*`, `~/shims/*`, `~/overlay/*` resolve inside `@mrmeg/nitro-compat/src`; any other `~/` resolves in the app root.
        if (source.startsWith('~/')) {
          const rel = source.slice(2)
          const platOnly = platformSuffixes.filter(suffix => suffix !== '.native')
          const inCompat = resolveFile(join(COMPAT_SRC_ROOT, rel), platOnly)
          if (inCompat !== undefined) return inCompat
          const inApp = resolveFile(join(root, rel), platOnly)
          if (inApp !== undefined) return inApp
          this.error(`${source} names no file in @mrmeg/nitro-compat or the NitroUI app (imported by ${importer}).`)
        }

        if (source.startsWith('@mrmeg/nitro-compat/')) {
          const rel = source.slice('@mrmeg/nitro-compat/'.length)
          const file = resolveFile(join(COMPAT_SRC_ROOT, rel), platformSuffixes.filter(suffix => suffix !== '.native'))
          if (file !== undefined) return file
        }

        if (source.startsWith('@/')) {
          const file = resolveRepoBase(join(repo, source.slice(2)), true)
          if (file === undefined) this.error(`${source} names no repository file (imported by ${importer}).`)
          return file
        }

        if (source.startsWith('@mrmeg/')) {
          const workspace = workspaceBase(source)
          if (workspace !== undefined) {
            const file = resolveRepoBase(workspace, true)
            if (file === undefined) this.error(`${source} names no source file (imported by ${importer}).`)
            return file
          }
        }

        if (importer === undefined) return null
        const importerPath = importer.split('?')[0] as string
        if (!isAbsolute(importerPath)) return null

        const ovRoot = overlayRootOf(importerPath)
        const standsAt = ovRoot !== undefined ? repoPath(relative(ovRoot, importerPath)) : importerPath

        if (source.startsWith('.')) {
          if (ovRoot === undefined && !insideRepoSource(importerPath)) return null
          const base = resolve(dirname(standsAt), source)
          if (insideApp(base)) return null
          const overlayOfItself = ovRoot !== undefined && resolveRepoBase(base, true) === importerPath
          const file = resolveRepoBase(base, !overlayOfItself)
          if (file === undefined) this.error(`${source} names no file (imported by ${importerPath}).`)
          return file
        }

        // `#name` is the importing package's own `imports` map, which only it can resolve.
        if (source.startsWith('#')) return null
        if (insideRepoSource(importerPath) || importerPath.startsWith(COMPAT_SRC_ROOT + sep) || insideLinked(importerPath)) {
          return this.resolve(source, appPackage, { skipSelf: true }).then(resolved => {
            if (resolved !== null && isAbsolute(resolved.id) && !insideApp(resolved.id)) {
              this.error(
                `${source} is not installed in the NitroUI app and has no shim (imported by ${importerPath}). `
                + `It resolved to ${resolved.id}. Add it to package.json if it runs without React Native, or add a shim.`,
              )
            }
            return resolved
          })
        }
        return null
      },

      load(id) {
        if (id === `\0${ROUTES_ID}`) {
          const appDirectory = join(repo, config.appDir ?? 'app')
          this.addWatchFile(appDirectory)
          const names = findRoutes(appDirectory)
          const lines = names.map(name => `  { name: ${JSON.stringify(name)}, load: () => import(${JSON.stringify(`@/app/${name}`)}) },`)
          return { code: `export default [\n${lines.join('\n')}\n]\n`, moduleType: 'js' }
        }
        if (id === `\0${SINK_ID}`) {
          const port = Number(new URL(process.env.NITRO_DEV_SERVER_URL ?? 'http://localhost:8081').port) + 10
          return { code: `export default ${JSON.stringify(`http://localhost:${port}`)}\n`, moduleType: 'js' }
        }
        const path = id.split('?')[0] as string
        if (path.includes('/node_modules/@rn-primitives/') && /\.m?js$/.test(path)) {
          return { code: readFileSync(path, 'utf8'), moduleType: 'jsx' }
        }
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
          if (id.includes('/node_modules/') && !id.includes('/@expo-google-fonts/')) return null
          let replaced = code
          for (const patch of patches.get(id.split('?')[0] as string) ?? []) {
            if (!replaced.includes(patch.find)) {
              this.error(`The patch for ${id} no longer applies: ${JSON.stringify(patch.find)} is not in the file.`)
            }
            replaced = replaced.replace(patch.find, patch.replace)
          }
          replaced = replaced
            .replace(/process\.env\.EXPO_OS\b/g, JSON.stringify(platform ?? 'ios'))
            .replace(/process\.env\.(EXPO_PUBLIC_[A-Z0-9_]+)\b/g, (_match, key: string) => {
              const value = publicEnv[key]
              return value === undefined ? 'undefined' : JSON.stringify(value)
            })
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
          const file = id.split('?')[0] as string
          if (uncompiledRoots.some(directory => file.startsWith(directory + sep)) && /\.[jt]sx?$/.test(file) && !/^\s*['"]use no memo['"]/.test(replaced)) {
            replaced = `'use no memo';${replaced}`
          }
          return replaced === code ? null : { code: replaced, map: null }
        },
      },
    }
  }
}

export default createNitroCompatPlugin
