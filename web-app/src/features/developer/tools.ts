/**
 * What the developer page reads in the browser: what this site keeps in
 * storage, through the shared `client/lib/storage` helpers (`getAllKeys`,
 * `load`, `loadString`; the page clears with `clear`).
 */
import { getAllKeys, load, loadString } from '@/client/lib/storage'

export interface StoredEntry {
  key: string
  /** The value parsed as JSON, or the raw string when it is not JSON. */
  value: unknown
  /** Its key names a credential (a token, a secret): the inspector does not print it. */
  sensitive: boolean
}

const SENSITIVE_KEY = /token|secret|password|credential|jwt|session/i

/** Every key this site has saved, sorted. Browser only: on the server there is nothing. */
export async function readStorage(): Promise<StoredEntry[]> {
  const keys = [...(await getAllKeys())].sort((a, b) => a.localeCompare(b))
  return Promise.all(keys.map(readEntry))
}

async function readEntry(key: string): Promise<StoredEntry> {
  const sensitive = SENSITIVE_KEY.test(key)
  const parsed = await load<unknown>(key)
  if (parsed !== null) return { key, value: parsed, sensitive }
  // `load` answers `null` for a stored `null` and for a value that is not JSON: `loadString` tells them apart.
  const raw = await loadString(key)
  return { key, value: raw === null || raw === 'null' ? null : raw, sensitive }
}
