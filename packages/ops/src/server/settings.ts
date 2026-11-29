/**
 * The settings the package itself reads from `ops_settings`, and the version
 * comparison behind the minimum-version gate. Imports nothing, so the HTTP
 * adapter can use it without loading the runtime.
 */

/** `{ ios?: "1.4.0", android?: "1.3.2" }`: below it, the HTTP adapter refuses `update_required`. */
export const MINIMUM_APP_VERSION = "minimum_app_version";
/** `{ ios?: "https://apps.apple.com/…", android?: "https://play.google.com/…" }`: where each platform updates. */
export const UPDATE_URL = "update_url";

/** Settings the package reads: each value is an object of platform to string. */
const PER_PLATFORM_KEYS = new Set([MINIMUM_APP_VERSION, UPDATE_URL]);

const SETTING_KEY = /^[a-z][a-z0-9_.:-]{0,199}$/;

export function assertSettingKey(key: string): void {
  if (typeof key !== "string" || !SETTING_KEY.test(key)) {
    throw new Error(`@mrmeg/ops: setting key "${key}" must be 1 to 200 lowercase letters, digits, _ . : or -, starting with a letter`);
  }
}

/** Reject a malformed value for a key the package reads, so a bad setting fails at `settings.set`, not at the gate. */
export function assertSettingValue(key: string, value: unknown): void {
  if (value === undefined) throw new Error(`@mrmeg/ops: setting "${key}" needs a value (null to clear it)`);
  if (!PER_PLATFORM_KEYS.has(key) || value === null) return;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`@mrmeg/ops: setting "${key}" is an object of platform to string, like { "ios": "…", "android": "…" }`);
  }
  for (const [platform, entry] of Object.entries(value as Record<string, unknown>)) {
    if (typeof entry !== "string" || !entry.trim()) throw new Error(`@mrmeg/ops: setting "${key}.${platform}" must be a non-empty string`);
    if (key === MINIMUM_APP_VERSION && parseVersion(entry) === null) {
      throw new Error(`@mrmeg/ops: setting "${key}.${platform}" must be a dotted version like "1.4.0" (got "${entry}")`);
    }
  }
}

/** The entry of a per-platform setting for one platform, or null. */
export function platformEntry(value: unknown, platform: string | undefined): string | null {
  if (!platform || value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const entry = (value as Record<string, unknown>)[platform.trim().toLowerCase()];
  return typeof entry === "string" && entry.trim() ? entry : null;
}

/**
 * The numeric parts of a dotted version: `"1.4.0"` is `[1, 4, 0]`. Only the
 * leading digits-and-dots count, so `"1.4.0-beta.2"` and `"1.4.0 (52)"` are
 * `[1, 4, 0]`. Null when it starts with no number.
 */
export function parseVersion(version: string | null | undefined): number[] | null {
  if (typeof version !== "string") return null;
  const match = /^\s*v?(\d+(?:\.\d+)*)/.exec(version);
  if (!match) return null;
  return match[1]!.split(".").map((part) => Number(part));
}

/** Negative when `a` is below `b`; a missing part counts as 0 (`1.4` equals `1.4.0`). */
export function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
