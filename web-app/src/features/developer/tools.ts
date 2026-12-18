/**
 * What the developer page reads in the browser: what this site keeps in
 * `localStorage`.
 *
 * The Expo screen reads storage through `client/lib/storage`, which wraps
 * AsyncStorage; that module imports `@react-native-async-storage/*` and cannot
 * load here. On the web AsyncStorage is `localStorage`, so this reads it
 * directly, with the same JSON parsing (`load()` parses each value).
 */

export interface StoredEntry {
  key: string
  /** The value parsed as JSON, or the raw string when it is not JSON. */
  value: unknown
  /** The raw value's length, for a value shown hidden. */
  length: number
  /** Its key names a credential (a token, a secret): the inspector does not print it. */
  sensitive: boolean
}

const SENSITIVE_KEY = /token|secret|password|credential|jwt|session/i

/** Every key this origin has in `localStorage`, sorted. Browser only. */
export function readStorage(): StoredEntry[] {
  const entries: StoredEntry[] = []
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (key === null) continue
      const raw = localStorage.getItem(key) ?? ''
      let value: unknown = raw
      try {
        value = JSON.parse(raw)
      } catch {
        // Not JSON: show the string.
      }
      entries.push({ key, value, length: raw.length, sensitive: SENSITIVE_KEY.test(key) })
    }
  } catch {
    // Storage is blocked (a privacy setting): nothing to show.
  }
  return entries.sort((a, b) => a.key.localeCompare(b.key))
}

export function clearStorage(): void {
  try {
    localStorage.clear()
  } catch {
    // Storage is blocked: there is nothing to clear.
  }
}
