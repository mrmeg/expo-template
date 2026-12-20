/**
 * Loads the server's env files into `process.env`, for `vite dev` and for
 * `bun run start`. The web app and its server read the repository's `.env`
 * (the one the Expo server reads), then this directory's, later files winning.
 * A variable the process already has is left alone, so a host's own env
 * (Railway's) always wins over a file.
 */
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

export function loadEnvFiles(directories: readonly string[], mode: string): void {
  const fromFiles: Record<string, string> = {}
  for (const directory of directories) {
    for (const name of ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`]) {
      const path = join(directory, name)
      if (!isFile(path)) continue
      for (const line of readFileSync(path, 'utf8').split('\n')) {
        const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
        if (match === null) continue
        let value = match[2] as string
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1)
        }
        fromFiles[match[1] as string] = value
      }
    }
  }
  for (const [key, value] of Object.entries(fromFiles)) {
    if (process.env[key] === undefined) process.env[key] = value
  }
}
