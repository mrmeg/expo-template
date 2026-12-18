/**
 * `@react-native-async-storage/async-storage`, over the browser's
 * `localStorage`. Shared stores import it to persist on a phone and most
 * already write `localStorage` themselves on the web, so this exists for the
 * import to resolve and for the few helpers that call it directly
 * (`client/lib/storage`). It reads and writes the same keys the Expo web
 * build does.
 *
 * Every method is async and never throws on the server or in a browser that
 * refuses storage: a read finds nothing and a write is dropped.
 */
function storage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    // Storage is blocked (a sandboxed frame, some private modes).
    return undefined
  }
}

function attempt<T>(run: (store: Storage) => T, fallback: T): T {
  const store = storage()
  if (store === undefined) return fallback
  try {
    return run(store)
  } catch {
    return fallback
  }
}

const AsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return attempt(store => store.getItem(key), null)
  },
  async setItem(key: string, value: string): Promise<void> {
    attempt(store => store.setItem(key, value), undefined)
  },
  async removeItem(key: string): Promise<void> {
    attempt(store => store.removeItem(key), undefined)
  },
  async clear(): Promise<void> {
    attempt(store => store.clear(), undefined)
  },
  async getAllKeys(): Promise<readonly string[]> {
    return attempt(store => Object.keys(store), [])
  },
  async multiGet(keys: readonly string[]): Promise<readonly [string, string | null][]> {
    return keys.map(key => [key, attempt(store => store.getItem(key), null)])
  },
  async multiSet(pairs: readonly (readonly [string, string])[]): Promise<void> {
    for (const [key, value] of pairs) attempt(store => store.setItem(key, value), undefined)
  },
  async multiRemove(keys: readonly string[]): Promise<void> {
    for (const key of keys) attempt(store => store.removeItem(key), undefined)
  },
}

export default AsyncStorage
