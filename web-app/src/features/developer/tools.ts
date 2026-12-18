/**
 * What the developer page reads in the browser: what this site keeps in
 * storage, through the Expo screen's own helpers (`client/lib/storage`:
 * `getAllKeys` and `load`; the page clears with its `clear`). They read
 * AsyncStorage, which on the web is `localStorage`
 * (`src/platform/async-storage.ts`).
 *
 * One read the helpers do not cover: `load` parses JSON and answers `null`
 * for a value that is not JSON, and some values here are plain strings (the
 * theme preference is `dark`, not `"dark"`; an auth SDK's tokens). For those
 * this reads the raw string from the same AsyncStorage. A raw getter in
 * `client/lib/storage` would make that read shared too.
 */
import { getAllKeys, load } from '@/client/lib/storage'

import AsyncStorage from '~/platform/async-storage'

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
  // `load` answers `null` for a stored `null` and for a value that is not JSON: the raw string tells them apart.
  const raw = await AsyncStorage.getItem(key)
  return { key, value: raw === null || raw === 'null' ? null : raw, sensitive }
}
