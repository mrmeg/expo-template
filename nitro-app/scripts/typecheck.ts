/**
 * `bun run typecheck`: type-checks this app's own files.
 *
 * `tsconfig.json` resolves imports the way `bundler/template.ts` does, so the
 * compiler follows this app's files into the repository's source (`client/`,
 * `packages/ui/src`, …) and checks that source against `rn/` and `shims/`
 * instead of React Native. Those files are the Expo app's, written for React
 * Native's types and checked by the repository's own `tsc`; what they report
 * here is where `rn/` declares less than React Native does. This script prints
 * a count of them and fails only for an error in a file of this app.
 *
 * `--all` prints the repository's errors too.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const tsc = join(root, 'node_modules', '.bin', 'tsc')
const all = process.argv.includes('--all')

/** One diagnostic and the lines that continue it. */
function diagnostics(output: string): string[][] {
  const found: string[][] = []
  for (const line of output.split('\n')) {
    if (/^\S.*\(\d+,\d+\): error TS\d+:/.test(line) || /^error TS\d+:/.test(line)) found.push([line])
    else if (line.trim() !== '' && found.length > 0) found[found.length - 1]!.push(line)
  }
  return found
}

function run(project: string): { own: string[][]; outside: string[][] } {
  const result = spawnSync(tsc, ['--noEmit', '--pretty', 'false', '-p', project], { cwd: root, encoding: 'utf8' })
  if (result.error) throw result.error
  const own: string[][] = []
  const outside: string[][] = []
  for (const diagnostic of diagnostics(`${result.stdout}\n${result.stderr}`)) {
    const first = diagnostic[0]!
    if (first.startsWith('../') || first.startsWith('node_modules/')) outside.push(diagnostic)
    else own.push(diagnostic)
  }
  return { own, outside }
}

const app = run('tsconfig.json')
const bundler = run('bundler/tsconfig.json')
const own = [...app.own, ...bundler.own]

for (const diagnostic of own) console.log(diagnostic.join('\n'))
if (all) for (const diagnostic of app.outside) console.log(diagnostic.join('\n'))

const outside = app.outside.length
console.log(
  `${own.length} error${own.length === 1 ? '' : 's'} in this app's files. `
  + `${outside} in repository files checked against rn/ and shims/${all || outside === 0 ? '' : ' (--all lists them)'}.`,
)
process.exit(own.length === 0 ? 0 : 1)
