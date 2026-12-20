/**
 * Lets a test import a module that reaches shared source: the platform
 * modules resolve to the same stand-ins the build uses (`vite/template.ts`).
 * Loaded before every test file (`bunfig.toml`).
 *
 * A file in this app already gets them through `tsconfig.json`'s `paths`. A
 * repository file is read with its own package's settings and would load the
 * real module, so each real module is replaced where it is installed.
 */
import { plugin } from 'bun'
import { mock } from 'bun:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

import { PLATFORM_MODULES } from '../vite/template'

const app = resolve(import.meta.dir, '..')
const repo = resolve(app, '..')

// Match Vite's build-time `__EXPO_SDK_VERSION__` define so tests importing `expo-constants` see the same value.
try {
  const pkg = createRequire(join(repo, 'package.json'))('expo/package.json') as { version?: string }
  const major = pkg.version?.split('.')[0]
  ;(globalThis as Record<string, unknown>).__EXPO_SDK_VERSION__ = major ? `${major}.0.0` : undefined
} catch {
  ;(globalThis as Record<string, unknown>).__EXPO_SDK_VERSION__ = undefined
}

for (const [name, file] of Object.entries(PLATFORM_MODULES)) {
  let installed: string
  try {
    installed = Bun.resolveSync(name, repo)
  } catch {
    continue
  }
  // A workspace package resolves to its own source, which is the stand-in's subject, not something to replace.
  if (!installed.includes('/node_modules/')) continue
  mock.module(installed, () => require(join(app, 'src/platform', file)) as Record<string, unknown>)
}

// Repository files outside `web-app/` do not see `web-app/tsconfig.json`'s paths,
// so workspace subpaths they import resolve against `packages/*/dist` (unbuilt in a
// fresh worktree) unless pointed at source here, matching `vite/template.ts`.
const uiStatePath = JSON.stringify(join(repo, 'packages/ui/src/state/index.ts'))
const uiConstantsPath = JSON.stringify(join(repo, 'packages/ui/src/constants/index.ts'))

plugin({
  name: 'expo-ui-workspace-source',
  setup(build) {
    build.onLoad({ filter: /\/client\/.*\.ts$/ }, (args) => {
      const code = readFileSync(args.path, 'utf8')
      const contents = code.includes('@mrmeg/expo-ui/')
        ? code
            .replaceAll('"@mrmeg/expo-ui/state"', uiStatePath)
            .replaceAll('\'@mrmeg/expo-ui/state\'', uiStatePath)
            .replaceAll('"@mrmeg/expo-ui/constants"', uiConstantsPath)
            .replaceAll('\'@mrmeg/expo-ui/constants\'', uiConstantsPath)
        : code
      return { contents, loader: 'ts' }
    })
  },
})
