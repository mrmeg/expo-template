export const DEFAULT_ANDROID_CHANNEL = "notifications";
export const PASSIVE_ANDROID_CHANNEL = "notifications-passive";

/** Expo category identifiers cannot contain colons or hyphens. */
export function categoryIdFor(kind: string): string {
  return kind.replace(/[_-]/g, (character) => character === "_" ? "_5f" : "_2d");
}

const TAG_PREFIX = "expo-platform/";

/**
 * Android's tag for one notification. It names the recipient, because what
 * Firebase draws while the app is in the background keeps the tag and not the
 * data, and the app must still be able to take it away from the next person.
 */
export function notificationTag(recipientId: string, key: string): string {
  return `${TAG_PREFIX}${encodeURIComponent(recipientId)}/${key}`;
}

/** Whose a presented notification is, by its identifier; null when that doesn't say. */
export function taggedRecipient(identifier: string): string | null {
  // How the native module names one it did not draw itself. The scheme is its
  // package name, left out because the consumer check keeps that out of web bundles.
  const drawn = /^[\w-]+:\/\/foreign_notifications\?(?:.*&)?tag=([^&]*)/.exec(identifier);
  try {
    const tag = drawn ? decodeURIComponent(drawn[1]!) : identifier;
    return tag.startsWith(TAG_PREFIX) ? decodeURIComponent(tag.slice(TAG_PREFIX.length).split("/", 1)[0]!) : null;
  } catch {
    return null;
  }
}
