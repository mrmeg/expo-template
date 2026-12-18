/**
 * `bun run typecheck`: type-checks this app's own files.
 *
 * `tsconfig.json` resolves imports the way `vite/template.ts` does, so the
 * compiler follows this app's files into the repository's source (`core/`,
 * `client/`, `server/`, `packages/*`) and checks that source too, against
 * this app's stricter settings and its stand-ins for React Native
 * (`src/platform/`). Those files are the Expo app's and are checked by the
 * repository's own `tsc`; what they report here is where the two setups
 * differ. This script prints a count of them and fails only for an error in a
 * file of this app.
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
    else if (line.trim() !== '' && found.length > 0) (found[found.length - 1] as string[]).push(line)
  }
  return found
}

const result = spawnSync(tsc, ['--noEmit', '--pretty', 'false', '-p', 'tsconfig.json'], { cwd: root, encoding: 'utf8' })
if (result.error) throw result.error

const own: string[][] = []
const outside: string[][] = []
for (const diagnostic of diagnostics(`${result.stdout}\n${result.stderr}`)) {
  const first = diagnostic[0] as string
  if (first.startsWith('../') || first.startsWith('node_modules/')) outside.push(diagnostic)
  else own.push(diagnostic)
}

for (const diagnostic of own) console.log(diagnostic.join('\n'))
if (all) for (const diagnostic of outside) console.log(diagnostic.join('\n'))

console.log(
  `${own.length} error${own.length === 1 ? '' : 's'} in this app's files. `
  + `${outside.length} in repository files checked with this app's settings${all || outside.length === 0 ? '' : ' (--all lists them)'}.`,
)
process.exit(own.length === 0 ? 0 : 1)
