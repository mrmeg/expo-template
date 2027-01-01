export const DEFAULT_ANDROID_CHANNEL = "notifications";
export const PASSIVE_ANDROID_CHANNEL = "notifications-passive";

/** Expo category identifiers cannot contain colons or hyphens. */
export function categoryIdFor(kind: string): string {
  return kind.replace(/[_-]/g, (character) => character === "_" ? "_5f" : "_2d");
}
