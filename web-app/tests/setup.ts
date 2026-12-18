/**
 * Lets a test import a module that reaches shared source: the platform
 * modules resolve to the same stand-ins the build uses (`vite/template.ts`).
 * Loaded before every test file (`bunfig.toml`).
 *
 * A file in this app already gets them through `tsconfig.json`'s `paths`. A
 * repository file is read with its own package's settings and would load the
 * real module, so each real module is replaced where it is installed.
 */
import { mock } from 'bun:test'
import { join, resolve } from 'node:path'

import { PLATFORM_MODULES } from '../vite/template'

const app = resolve(import.meta.dir, '..')
const repo = resolve(app, '..')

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
