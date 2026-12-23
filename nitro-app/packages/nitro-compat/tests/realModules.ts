/**
 * Loads this package's real `src/` modules for a test, with what they import from outside the
 * package (NitroUI, the native module) replaced by the test's stand-ins.
 *
 * The modules are bundled in memory and run as one script. So a test's stand-ins never meet the
 * `mock.module` entries another test file registers in the same `bun test` process, and each call
 * gets its own copy of every module, with its own module state.
 */
import { existsSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import * as React from 'react'
import * as ReactJsxDevRuntime from 'react/jsx-dev-runtime'
import * as ReactJsxRuntime from 'react/jsx-runtime'

const SRC = resolve(import.meta.dir, '..', 'src')
const REGISTRY = '__nitroCompatRealModules__'
const EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js']

type Exports = Record<string, unknown>

export interface RealModulesOptions {
  /**
   * What each import gets in place of the real module. A key is the module's name as it is
   * imported (`nitro-ui-renderer`), or `~/<path>` for a file of this package however it is reached.
   */
  standIns?: Record<string, Exports>
  /** Module names that resolve to a file: `~/<path>` for one of this package, or an absolute path. */
  aliases?: Record<string, string>
}

/** The test process's own React, so hooks in the loaded modules run under the test's renderer. */
const SHARED: Record<string, Exports> = {
  react: { ...React, default: React },
  'react/jsx-runtime': { ...ReactJsxRuntime },
  'react/jsx-dev-runtime': { ...ReactJsxDevRuntime },
}

let loads = 0

function sourceFile(base: string): string | undefined {
  if (existsSync(base) && statSync(base).isFile()) return base
  for (const extension of EXTENSIONS) {
    if (existsSync(base + extension)) return base + extension
  }
  for (const extension of EXTENSIONS) {
    const index = join(base, `index${extension}`)
    if (existsSync(index)) return index
  }
  return undefined
}

function fileOf(target: string): string {
  const file = sourceFile(target.startsWith('~/') ? join(SRC, target.slice(2)) : target)
  if (file === undefined) throw new Error(`No source file for ${target}`)
  return file
}

/**
 * `entries` names the modules to load, each `~/<path>` or an absolute path. The result has the
 * same keys, each holding that module's exports.
 */
export async function loadRealModules<Loaded extends Record<string, unknown>>(
  entries: { [Name in keyof Loaded]: string },
  options: RealModulesOptions = {},
): Promise<Loaded> {
  const id = `load${loads++}`
  const standIns: Record<string, Exports> = { ...SHARED, ...options.standIns }
  const standInFiles = new Map<string, string>()
  for (const key of Object.keys(standIns)) {
    if (key.startsWith('~/')) standInFiles.set(fileOf(key), key)
  }
  const aliases = new Map(Object.entries(options.aliases ?? {}).map(([name, target]) => [name, fileOf(target)]))

  const registry = ((globalThis as Record<string, unknown>)[REGISTRY] ??= {}) as Record<string, { standIns: Record<string, Exports>; loaded?: unknown }>
  registry[id] = { standIns: standIns }
  const slot = `globalThis[${JSON.stringify(REGISTRY)}][${JSON.stringify(id)}]`

  const names = Object.keys(entries)
  const entrySource = [
    ...names.map((name, index) => `import * as entry${index} from ${JSON.stringify(fileOf(entries[name] as string))};`),
    `${slot}.loaded = { ${names.map((name, index) => `${JSON.stringify(name)}: entry${index}`).join(', ')} };`,
  ].join('\n')

  const entryPath = join(import.meta.dir, `__real_modules_${id}.ts`)
  const result = await Bun.build({
    entrypoints: [entryPath],
    target: 'bun',
    format: 'iife',
    plugins: [
      {
        name: 'real-modules',
        setup(build) {
          build.onResolve({ filter: /.*/ }, args => {
            if (args.path === entryPath) return { path: args.path, namespace: 'real-modules-entry' }
            if (args.path in standIns) return { path: args.path, namespace: 'real-modules-stand-in' }
            const alias = aliases.get(args.path)
            if (alias !== undefined) return { path: alias }
            let file: string | undefined
            if (args.path.startsWith('~/')) file = sourceFile(join(SRC, args.path.slice(2)))
            else if (args.path.startsWith('.') && args.importer.startsWith(SRC)) file = sourceFile(resolve(dirname(args.importer), args.path))
            if (file === undefined) return undefined
            const standIn = standInFiles.get(file)
            return standIn === undefined ? { path: file } : { path: standIn, namespace: 'real-modules-stand-in' }
          })
          build.onLoad({ filter: /.*/, namespace: 'real-modules-entry' }, () => ({ contents: entrySource, loader: 'ts' }))
          build.onLoad({ filter: /.*/, namespace: 'real-modules-stand-in' }, args => {
            const from = `${slot}.standIns[${JSON.stringify(args.path)}]`
            const lines = Object.keys(standIns[args.path] as Exports).map(name =>
              name === 'default' ? `export default ${from}.default;` : `export const ${name} = ${from}[${JSON.stringify(name)}];`,
            )
            return { contents: lines.join('\n'), loader: 'js' }
          })
        },
      },
    ],
  })
  if (!result.success) throw new Error(`Could not bundle ${names.join(', ')}: ${result.logs.map(log => log.message).join('\n')}`)

  new Function(await result.outputs[0]!.text())()
  return registry[id]!.loaded as Loaded
}
