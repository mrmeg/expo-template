/**
 * `AsyncStorage` on MMKV. MMKV is synchronous; the promises keep the callers
 * unchanged. The store is unencrypted, like AsyncStorage's.
 */
import { MMKV } from 'nitro-mmkv'

const store = new MMKV({ id: 'async-storage' })

type Callback<Value> = ((error: Error | null, value?: Value) => void) | undefined

async function settle<Value>(read: () => Value, callback?: Callback<Value>): Promise<Value> {
  try {
    const value = read()
    callback?.(null, value)
    return value
  } catch (error) {
    callback?.(error as Error)
    throw error
  }
}

const AsyncStorage = {
  getItem: (key: string, callback?: Callback<string | null>) => settle(() => store.getString(key) ?? null, callback),
  setItem: (key: string, value: string, callback?: Callback<void>) => settle(() => store.set(key, value), callback),
  removeItem: (key: string, callback?: Callback<void>) => settle(() => void store.remove(key), callback),
  mergeItem: (key: string, value: string, callback?: Callback<void>) => settle(() => {
    const current = store.getString(key)
    const merged = current === undefined ? JSON.parse(value) : { ...JSON.parse(current), ...JSON.parse(value) }
    store.set(key, JSON.stringify(merged))
  }, callback),
  clear: (callback?: Callback<void>) => settle(() => store.clearAll(), callback),
  getAllKeys: (callback?: Callback<string[]>) => settle(() => store.getAllKeys(), callback),
  multiGet: (keys: readonly string[]) => settle(() => keys.map(key => [key, store.getString(key) ?? null] as [string, string | null])),
  multiSet: (pairs: readonly (readonly [string, string])[]) => settle(() => {
    for (const [key, value] of pairs) store.set(key, value)
  }),
  multiRemove: (keys: readonly string[]) => settle(() => {
    for (const key of keys) store.remove(key)
  }),
  flushGetRequests() {},
}

/** The same store, read without a promise, for code that needs a value before the first render. */
export const syncStorage = {
  getItem: (key: string): string | null => store.getString(key) ?? null,
  setItem: (key: string, value: string): void => store.set(key, value),
  removeItem: (key: string): void => void store.remove(key),
}

export default AsyncStorage
