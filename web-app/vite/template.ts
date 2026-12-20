/**
 * Lets the web app import the template's shared source unchanged.
 *
 * The web app draws with DOM elements and its own kit (`src/kit`). What it
 * shares with the Expo and NitroUI apps is everything that is not a view:
 * `core/`, `client/logic/`, the operations client, the stores, the auth and
 * billing clients, the translations, the tokens, and all of `server/`. Those
 * files live outside this directory and were written for the Expo app's
 * resolver, so this plugin resolves their imports the same way:
 *
 *  - `@/x` is the repository root, and `~/x` is this app's `src/`.
 *  - `@mrmeg/<package>` is that package's source (its `@mrmeg/source` export).
 *  - A repository file with a `.web` sibling resolves to the sibling, as Metro
 *    does for the Expo web build. `.native`, `.ios` and `.android` files are
 *    never chosen.
 *  - `react-native`, `expo-constants`, `expo-server`, AsyncStorage and the
 *    kit's hooks entry resolve to the small files in `src/platform/`, which
 *    carry only what shared logic reads (`Platform.OS`, the app version, the
 *    request's headers, storage over `localStorage`, `useHydrated`). Any other React Native or Expo module is a view
 *    dependency: importing one fails the build and names the importer, so a
 *    view can never be shared by accident.
 *  - The Clerk client is `@clerk/clerk-expo`'s; `src/platform/clerk-client.ts`
 *    implements `AuthClient` with Clerk's headless browser SDK, and in
 *    production builds where Clerk is not selected `clerk-client-stub.ts`
 *    replaces it so Cognito-only and auth-off builds carry no Clerk code.
 *  - A package this app installs resolves from this app's `node_modules`
 *    whoever imports it (`resolve.dedupe`), so a repository file and an app
 *    file hold one React, one query client, one zod. A package this app does
 *    not install (the server's own: `drizzle-orm`, `stripe`, …) resolves from
 *    the repository's install, as it does for the Expo server.
 *  - A repository file written as CommonJS for Node (`app.identity.js`, which
 *    Expo's config loader requires) is wrapped as an ES module with the same
 *    named exports, since Vite runs source files as ES modules only.
 *  - `process.env.EXPO_OS` and `process.env.EXPO_PUBLIC_*` become literals, as
 *    Expo's Babel preset makes them, in the server build and the browser's
 *    alike, so both render from the same values.
 */
import { readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { Plugin } from 'vite'

const SOURCE_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.json']
/** A repository file's web version wins over the plain one. */
const REPO_SUFFIXES = ['.web', '']

/** Modules shared logic may import, and the file in `src/platform/` that stands in for each. */
export const PLATFORM_MODULES: Record<string, string> = {
  'react-native': 'react-native.ts',
  'expo-constants': 'expo-constants.ts',
  'expo-server': 'expo-server.ts',
  '@react-native-async-storage/async-storage': 'async-storage.ts',
  // The kit's hooks are React Native's, but shared hooks read `useHydrated` from this entry.
  '@mrmeg/expo-ui/hooks': 'expo-ui-hooks.ts',
}

/** Repository files (by path, without the extension) that only a native SDK can run, and what stands in for each. */
const PLATFORM_FILES: Record<string, string> = {
  'client/features/auth/provider/clerkClient': 'clerk-client.ts',
}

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

export function template(options: { root: string; mode: string; publicEnv?: Record<string, string> }): Plugin {
  const root = options.root
  const repo = resolve(root, '..')
  const source = join(root, 'src')
  const platform = join(source, 'platform')
  const publicEnv = options.publicEnv ?? readPublicEnv([repo, root], options.mode)
  const omitClerk = options.mode === 'production' && !isClerkSelected(publicEnv)

  /** The stand-in for a resolved repository file, or the file itself. */
  function standIn(file: string): string {
    const key = relative(repo, file).replace(/\.[a-z]+$/, '').split(sep).join('/')
    if (key === 'client/features/auth/provider/clerkClient') {
      return join(platform, omitClerk ? 'clerk-client-stub.ts' : 'clerk-client.ts')
    }
    const replacement = PLATFORM_FILES[key]
    return replacement === undefined ? file : join(platform, replacement)
  }

  function insideApp(path: string): boolean {
    return path === root || path.startsWith(root + sep)
  }

  /** A file of the repository's own source: not this app, and not an installed package. */
  function insideRepoSource(path: string): boolean {
    return path.startsWith(repo + sep) && !insideApp(path) && !path.includes(`${sep}node_modules${sep}`)
  }

  /**
   * The repository's own packages, read from source. Each `package.json` names its
   * source files under the `@mrmeg/source` export condition, which is what the
   * Expo app's Metro config reads too.
   */
  const workspacePackages = new Map<string, { directory: string; exports: Record<string, unknown> }>()
  for (const directory of ['ui', 'ops', 'media', 'email']) {
    const packageDirectory = join(repo, 'packages', directory)
    const manifest = JSON.parse(readFileSync(join(packageDirectory, 'package.json'), 'utf8')) as { name: string; exports: Record<string, unknown> }
    workspacePackages.set(manifest.name, { directory: packageDirectory, exports: manifest.exports })
  }

  /** `@mrmeg/ops/client` → `packages/ops/src/client/index`, without its extension. */
  function workspaceBase(specifier: string): string | undefined {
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
      if (typeof target !== 'string') return undefined
      return join(directory, target.replace('*', wildcard).replace(/\.(tsx|ts|jsx|js|cjs)$/, ''))
    }
    return undefined
  }

  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }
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
        && (insideRepoSource(importerPath) || (insideApp(importerPath) && !importerPath.includes(`${sep}node_modules${sep}`)))

      const stand = PLATFORM_MODULES[specifier]
      if (stand !== undefined && fromSource) return join(platform, stand)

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
        const base = workspaceBase(specifier)
        const file = base === undefined ? undefined : resolveFile(base, REPO_SUFFIXES)
        if (file === undefined) this.error(`${specifier} names no source file (imported by ${importer}).`)
        return file + query
      }

      if (!fromSource || importerPath === undefined) return null

      if (NATIVE_MODULE.test(specifier)) {
        this.error(
          `${specifier} is a React Native or Expo module, imported by ${relative(repo, importerPath)}. `
          + 'The web app shares logic, not views: import the logic it needs from a file that has no view dependency, '
          + 'or write the web version in web-app/src.',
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
