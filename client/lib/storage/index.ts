import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Storage utility layer providing typed helpers over AsyncStorage.
 * Works on both native (AsyncStorage) and web (localStorage polyfill).
 */

/**
 * Loads a raw string value from storage without JSON parsing.
 * Useful when keys store plain strings (e.g. theme preference or SDK tokens).
 * @param key - The storage key
 * @returns The stored string or null if not found/error
 */
export async function loadString(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Loads a JSON-serialized value from storage.
 * @param key - The storage key
 * @returns The parsed value or null if not found/parse error
 */
export async function load<T>(key: string): Promise<T | null> {
  const raw = await loadString(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Clears all keys from storage.
 * Use with caution - this removes everything.
 */
export async function clear(): Promise<void> {
  try {
    await AsyncStorage.clear();
  } catch {
    // Silently ignore errors
  }
}

/**
 * Gets all keys in storage.
 * @returns Array of storage keys
 */
export async function getAllKeys(): Promise<readonly string[]> {
  try {
    return await AsyncStorage.getAllKeys();
  } catch {
    return [];
  }
}
