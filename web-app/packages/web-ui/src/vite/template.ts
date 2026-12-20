/**
 * Vite plugin that lets a React DOM / TanStack Start web app import a shared
 * Expo template repository's logic unchanged (`core/`, `client/logic/`,
 * `client/lib/`, stores, auth/billing clients, translations, tokens, `server/`).
 *
 * What it handles:
 *  - `@/x` resolves into `repoRoot`, and `~/x` resolves into `sourceDir` (`<root>/src`).
 *  - Configured `@mrmeg/*` workspace packages resolve from source via `@mrmeg/source`.
 *  - Repository files with a `.web` sibling resolve to `.web`; `.native`, `.ios`,
 *    and `.android` files are never selected.
 *  - `react-native`, `expo-constants`, `expo-server`, AsyncStorage, and
 *    `@mrmeg/expo-ui/hooks` resolve to the lightweight stand-ins in `platformDir`.
 *    Any other React Native or Expo module fails the build and names the importer.
 *  - `client/features/auth/provider/clerkClient` resolves to the browser Clerk
 *    implementation (or a zero-SDK stub in production builds without Clerk).
 *  - Installed dependencies are deduped to the web app's `node_modules`.
 *  - CommonJS repository config files (like `app.identity.js`) are wrapped as ES modules.
 *  - `process.env.EXPO_OS` and `process.env.EXPO_PUBLIC_*` are statically replaced.
 */
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

export { loadEnvFiles } from './env.ts'

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

/** Default directory containing `@mrmeg/web-ui`'s built-in platform stand-ins. */
export const PLATFORM_DIR = join(PACKAGE_ROOT, 'src', 'platform')

const SOURCE_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.json']
/** A repository file's web version wins over the plain one. */
const REPO_SUFFIXES = ['.web', '']

/** Modules shared logic may import, and the file in `platformDir` that stands in for each. */
export const PLATFORM_MODULES: Record<string, string> = {
  'react-native': 'react-native.ts',
  'expo-constants': 'expo-constants.ts',
  'expo-server': 'expo-server.ts',
  '@react-native-async-storage/async-storage': 'async-storage.ts',
  // The kit's hooks are React Native's, but shared hooks read `useHydrated` from this entry.
  '@mrmeg/expo-ui/hooks': 'expo-ui-hooks.ts',
}

/** Repository files (by repo-relative path without extension) replaced with web stand-ins. */
export const PLATFORM_FILES: Record<string, string> = {
  'client/features/auth/provider/clerkClient': 'clerk-client.ts',
}

const DEFAULT_WORKSPACE_PACKAGES = ['ui', 'ops', 'media', 'email'] as const

/** A module of the React Native or Expo runtime: something only a native view can use. */
const NATIVE_MODULE = /^(react-native($|[-/])|expo($|[-/])|@expo\/|@react-native[-/]|@react-navigation\/|@rn-primitives\/|@shopify\/|@clerk\/clerk-expo)/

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

/** `base` with an extension, then `base/index` with one, trying each suffix in order. */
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

/** Matches `@expo/config`'s `getExpoSDKVersionFromPackage`: `<major>.0.0` from the installed `expo` package. */
export function readExpoSdkVersion(repoRoot: string): string | undefined {
  try {
    const requireFromRepo = createRequire(join(repoRoot, 'package.json'))
    const pkg = requireFromRepo('expo/package.json') as { version?: string }
    const major = pkg.version?.split('.')[0]
    return major ? `${major}.0.0` : undefined
  } catch {
    return undefined
  }
}

/** Reads `KEY=value` lines the way Expo does for `EXPO_PUBLIC_` keys. Later files win, and the process's own env wins over files. */
export function readPublicEnv(directories: readonly string[], mode: string): Record<string, string> {
  const values: Record<string, string> = {}
  for (const directory of directories) {
    for (const name of ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`]) {
      const path = join(directory, name)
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
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith('EXPO_PUBLIC_') && value !== undefined) values[key] = value
  }
  return values
}

const PUBLIC_ENV = /\bprocess\.env\.(EXPO_PUBLIC_[A-Z0-9_]+|EXPO_OS)\b/g

/**
 * Matches `getAuthProvider() === 'clerk'` in `client/features/auth/provider/index.ts`.
 * Cognito wins when both are set unless `EXPO_PUBLIC_AUTH_PROVIDER=clerk`.
 */
export function isClerkSelected(env: Record<string, string | undefined>): boolean {
  const clerkConfigured = Boolean(env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim())
  const cognitoConfigured = Boolean(env.EXPO_PUBLIC_USER_POOL_ID?.trim()) && Boolean(env.EXPO_PUBLIC_USER_POOL_CLIENT_ID?.trim())
  const explicit = env.EXPO_PUBLIC_AUTH_PROVIDER
  if (explicit === 'clerk') return clerkConfigured
  if (explicit === 'cognito') return false
  if (cognitoConfigured) return false
  return clerkConfigured
}

export interface WebTemplatePluginOptions {
  /** Root directory of the web app (where `src/` and `package.json` live). */
  root: string
  /** Vite build mode (`development`, `production`, `test`). */
  mode: string
  /** Root directory of the shared repository. Defaults to `resolve(root, '..')`. */
  repoRoot?: string
  /** Directory for `~/` imports. Defaults to `join(root, 'src')`. */
  sourceDir?: string
  /** Directory containing platform stand-in files. Defaults to `@mrmeg/web-ui`'s built-in `src/platform`. */
  platformDir?: string
  /** Extra or overridden platform module stand-ins (specifier -> filename in `platformDir` or absolute path). */
  platformModules?: Record<string, string>
  /** Extra or overridden repo file stand-ins (repo-relative path without extension -> filename or absolute path). */
  platformFiles?: Record<string, string>
  /**
   * Workspace package directories under `<repoRoot>/packages/<entry>` (or absolute paths)
   * resolved from source via `@mrmeg/source`. Non-existent directories are skipped.
   * Defaults to `['ui', 'ops', 'media', 'email']`.
   *
   * An absolute directory may sit outside `repoRoot`, such as the template's
   * `packages/ui` checked out beside another app. Its files are read as the
   * repository's own source: `.web` siblings win, the platform stand-ins apply,
   * and a native module it imports is refused.
   */
  workspacePackages?: readonly string[]
  /** Explicit `EXPO_PUBLIC_*` env map (defaults to reading `.env*` from `[repoRoot, root]` + `process.env`). */
  publicEnv?: Record<string, string>
  /** Serve the same-origin FFmpeg worker in `vite dev` from `<repoRoot>/server/ffmpegWorker.js` if present. @default true */
  ffmpegWorker?: boolean
}

export function createWebTemplatePlugin(options: WebTemplatePluginOptions): Plugin {
  const root = options.root
  const repo = options.repoRoot ?? resolve(root, '..')
  const source = options.sourceDir ?? join(root, 'src')
  const platform = options.platformDir ?? PLATFORM_DIR
  const platformModules = { ...PLATFORM_MODULES, ...options.platformModules }
  const platformFiles = { ...PLATFORM_FILES, ...options.platformFiles }
  const publicEnv = options.publicEnv ?? readPublicEnv([repo, root], options.mode)
  const omitClerk = options.mode === 'production' && !isClerkSelected(publicEnv)
  const serveFfmpegWorker = options.ffmpegWorker ?? true

  function platformPath(target: string): string {
    return isAbsolute(target) ? target : join(platform, target)
  }

  /** The stand-in for a resolved repository file, or the file itself. */
  function standIn(file: string): string {
    const key = relative(repo, file).replace(/\.[a-z]+$/, '').split(sep).join('/')
    if (key === 'client/features/auth/provider/clerkClient' && options.platformFiles?.[key] === undefined) {
      return join(platform, omitClerk ? 'clerk-client-stub.ts' : 'clerk-client.ts')
    }
    const replacement = platformFiles[key]
    return replacement === undefined ? file : platformPath(replacement)
  }

  function insideApp(path: string): boolean {
    return path === root || path.startsWith(root + sep)
  }

  function insidePackage(path: string): boolean {
    return path === PACKAGE_ROOT || path.startsWith(PACKAGE_ROOT + sep)
  }

  /** A file of a source package that lives outside the repository (an absolute `workspacePackages` entry). */
  function insideExternalPackage(path: string): boolean {
    for (const directory of externalPackageDirectories) {
      if (path === directory || path.startsWith(directory + sep)) return true
    }
    return false
  }

  /** A file of the repository's own source: not this app, not `@mrmeg/web-ui`, and not an installed package. */
  function insideRepoSource(path: string): boolean {
    if (path.includes(`${sep}node_modules${sep}`)) return false
    if (insideExternalPackage(path)) return true
    return path.startsWith(repo + sep) && !insideApp(path) && !insidePackage(path)
  }

  /**
   * The repository's own packages, read from source via `@mrmeg/source`.
   * Directories that do not exist are skipped so consumer apps installing
   * `@mrmeg/*` from npm work without a local `packages/` tree.
   */
  const workspacePackages = new Map<string, { directory: string; exports: Record<string, unknown> }>()
  /** Real paths of the absolute entries outside `repo`: Vite hands importers over by their real path. */
  const externalPackageDirectories: string[] = []
  for (const entry of options.workspacePackages ?? DEFAULT_WORKSPACE_PACKAGES) {
    const manifestPath = join(isAbsolute(entry) ? entry : join(repo, 'packages', entry), 'package.json')
    if (!isFile(manifestPath)) continue
    const packageDirectory = realpathSync(dirname(manifestPath))
    if (isAbsolute(entry) && !packageDirectory.startsWith(realpathSync(repo) + sep)) {
      externalPackageDirectories.push(packageDirectory)
    }
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { name: string; exports?: Record<string, unknown> }
    if (manifest.exports) {
      workspacePackages.set(manifest.name, { directory: packageDirectory, exports: manifest.exports })
    }
  }

  /** `@mrmeg/ops/client` -> `packages/ops/src/client/index`, without its extension. */
  function workspaceBase(specifier: string): { matchedPackage: boolean; base?: string } {
    for (const [name, { directory, exports }] of workspacePackages) {
      if (specifier !== name && !specifier.startsWith(`${name}/`)) continue
      const subpath = specifier === name ? '.' : `.${specifier.slice(name.length)}`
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
      // A source entry split by platform: the plain file, since the web version is chosen below.
      if (typeof target === 'object' && target !== null) target = (target as Record<string, unknown>).default
      if (typeof target !== 'string') return { matchedPackage: true, base: undefined }
      return {
        matchedPackage: true,
        base: join(directory, target.replace('*', wildcard).replace(/\.(tsx|ts|jsx|js|cjs)$/, '')),
      }
    }
    return { matchedPackage: false }
  }

  const manifestPath = join(root, 'package.json')
  const manifest = isFile(manifestPath)
    ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        dependencies?: Record<string, string>
        devDependencies?: Record<string, string>
      })
    : {}
  const installed = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })

  return {
    name: 'expo-template-on-the-web',
    enforce: 'pre',

    config() {
      return {
        resolve: { dedupe: installed },
        // The server build leaves an installed package's import for the runtime to load, before any plugin
        // sees it. These are never loaded as installed: this plugin resolves each one, or refuses it.
        ssr: { noExternal: [NATIVE_MODULE, /^@mrmeg\//] },
      }
    },

    configureServer(server) {
      if (!serveFfmpegWorker) return
      const workerScript = join(repo, 'server', 'ffmpegWorker.js')
      if (!isFile(workerScript)) return
      // Same-origin FFmpeg worker for web video conversion, matching Metro's
      // middleware in `metro.config.js` and `server/ffmpegWorker.js`.
      const requireFromRepo = createRequire(join(repo, 'package.json'))
      const { FFMPEG_WORKER_URL, loadFfmpegWorker } = requireFromRepo('./server/ffmpegWorker.js') as {
        FFMPEG_WORKER_URL: string
        loadFfmpegWorker: (baseDir: string) => { contents: string } | null
      }
      const worker = loadFfmpegWorker(repo)
      if (!worker) return
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split('?')[0]
        if (pathname === FFMPEG_WORKER_URL) {
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
          res.setHeader('Cache-Control', 'no-cache')
          res.end(req.method === 'HEAD' ? undefined : worker.contents)
          return
        }
        next()
      })
    },

    resolveId(request, importer) {
      if (request.startsWith('\0') || request.startsWith('virtual:') || request.startsWith('node:')) return null
      // `global.css?url`: the query rides along to whatever the path resolves to.
      const queryStart = request.indexOf('?')
      const specifier = queryStart === -1 ? request : request.slice(0, queryStart)
      const query = queryStart === -1 ? '' : request.slice(queryStart)
      const importerPath = importer?.split('?')[0]
      const fromSource = importerPath !== undefined && isAbsolute(importerPath)
        && (
          insideRepoSource(importerPath)
          || insidePackage(importerPath)
          || (insideApp(importerPath) && !importerPath.includes(`${sep}node_modules${sep}`))
        )

      const stand = platformModules[specifier]
      if (stand !== undefined && fromSource) return platformPath(stand)

      if (specifier.startsWith('~/')) {
        const file = resolveFile(join(source, specifier.slice(2)), [''])
        if (file === undefined) this.error(`${specifier} names no file in the web app (imported by ${importer}).`)
        return file + query
      }

      if (specifier.startsWith('@/')) {
        const file = resolveFile(join(repo, specifier.slice(2)), REPO_SUFFIXES)
        if (file === undefined) this.error(`${specifier} names no repository file (imported by ${importer}).`)
        return standIn(file as string) + query
      }

      if (specifier.startsWith('@mrmeg/')) {
        const resolved = workspaceBase(specifier)
        if (resolved.matchedPackage) {
          const file = resolved.base === undefined ? undefined : resolveFile(resolved.base, REPO_SUFFIXES)
          if (file === undefined) this.error(`${specifier} names no source file (imported by ${importer}).`)
          return file + query
        }
        // Leave other `@mrmeg/*` packages (like `@mrmeg/web-ui` or npm-installed packages) to Vite.
        return null
      }

      if (!fromSource || importerPath === undefined) return null

      if (NATIVE_MODULE.test(specifier)) {
        this.error(
          `${specifier} is a React Native or Expo module, imported by ${relative(repo, importerPath)}. `
          + 'The web app shares logic, not views: import the logic it needs from a file that has no view dependency, '
          + 'or write the web version in the web app.',
        )
      }

      if (!insideRepoSource(importerPath)) return null

      // A repository file's relative import: its `.web` sibling first, as in the Expo web build.
      if (specifier.startsWith('.')) {
        const file = resolveFile(resolve(dirname(importerPath), specifier), REPO_SUFFIXES)
        return file === undefined ? null : standIn(file) + query
      }
      return null
    },

    transform(code, id) {
      const path = id.split('?')[0] as string
      if (path.includes(`${sep}node_modules${sep}`) || !/\.(tsx?|jsx?)$/.test(path)) return null

      // A CommonJS file of the repository: the same module, with its exports named for ES importers.
      if (path.endsWith('.js') && insideRepoSource(path) && /\bmodule\.exports\b/.test(code)) {
        if (/\brequire\(/.test(code)) this.error(`${relative(repo, path)} is CommonJS and requires other modules, which the web app cannot load.`)
        const names = Object.keys(createRequire(path)(path) as Record<string, unknown>).filter(name => /^[A-Za-z_$][\w$]*$/.test(name))
        return {
          code: [
            'const module = { exports: {} };',
            `(function (module, exports) {\n${code}\n})(module, module.exports);`,
            'export default module.exports;',
            ...names.map(name => `export const ${name} = module.exports[${JSON.stringify(name)}];`),
          ].join('\n'),
          map: null,
        }
      }

      if (!code.includes('process.env.EXPO_')) return null
      const replaced = code.replace(PUBLIC_ENV, (_match, key: string) => {
        if (key === 'EXPO_OS') return '"web"'
        const value = publicEnv[key]
        return value === undefined ? 'undefined' : JSON.stringify(value)
      })
      return replaced === code ? null : { code: replaced, map: null }
    },
  }
}

/** Alias kept for callers importing `template`. */
export const template = createWebTemplatePlugin
