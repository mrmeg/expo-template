import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { loadEnvFiles } from './env.ts'
import { template } from './vite/template.ts'

const root = dirname(fileURLToPath(import.meta.url))
const repo = resolve(root, '..')

/** Matches `@expo/config`'s `getExpoSDKVersionFromPackage`: `<major>.0.0` from the installed `expo` package. */
function readExpoSdkVersion(repoRoot: string): string | undefined {
  try {
    const requireFromRepo = createRequire(join(repoRoot, 'package.json'))
    const pkg = requireFromRepo('expo/package.json') as { version?: string }
    const major = pkg.version?.split('.')[0]
    return major ? `${major}.0.0` : undefined
  } catch {
    return undefined
  }
}

const expoSdkVersion = readExpoSdkVersion(repo)

export default defineConfig(({ mode }) => {
  // The server's own settings (DATABASE_URL, Stripe, …) for the dev server's in-process routes and loaders.
  loadEnvFiles([repo, root], mode)

  return {
    root,
    // The repository's public files: the self-hosted fonts the kit's tokens name, and the email assets.
    publicDir: resolve(repo, 'public'),
    server: { port: 3100, fs: { allow: [repo] } },
    // Two dev servers on one checkout (two agents, two ports) each need their own dependency cache.
    ...(process.env.WEB_APP_VITE_CACHE ? { cacheDir: resolve(root, process.env.WEB_APP_VITE_CACHE) } : {}),
    define: {
      __DEV__: JSON.stringify(mode !== 'production'),
      __EXPO_SDK_VERSION__: JSON.stringify(expoSdkVersion),
    },
    plugins: [
      template({ root, mode }),
      tanstackStart(),
      // React's plugin must come after Start's.
      viteReact(),
    ],
  }
})
