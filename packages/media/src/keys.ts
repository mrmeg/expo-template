import {
  normalizeMediaPrefix,
  resolveContentTypeExtension,
  type MediaConfig,
  type MediaTypeConfig,
} from "./config";

export interface BuildMediaKeyOptions {
  mediaType: string;
  contentType: string;
  id: string;
  customFilename?: string;
}

export interface ResolvedMediaKey {
  key: string;
  mediaType: string;
}

export function sanitizeFilenameBase(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (/[\\/\u0000-\u001f\u007f]/.test(value)) return null;
  if (value.includes("..")) return null;

  const withoutExtension = value.replace(/\.[^.]+$/, "");
  const sanitized = withoutExtension
    .replace(/\s+/g, "-")
    .replace(/[^A-Za-z0-9._-]/g, "")
    .replace(/^[.-]+|[.-]+$/g, "");

  return sanitized || null;
}

export function isSafeObjectKey(key: string): boolean {
  if (!key || key.startsWith("/") || key.includes("\\") || key.includes("\0")) {
    return false;
  }

  const parts = key.split("/");
  return parts.every((part) => part !== "" && part !== "." && part !== "..");
}

export function joinMediaKey(prefix: string, filename: string): string {
  return `${normalizeMediaPrefix(prefix)}/${filename}`;
}

export function buildMediaKey(
  mediaTypeConfig: MediaTypeConfig,
  options: BuildMediaKeyOptions,
): string | null {
  const extension = resolveContentTypeExtension(options.contentType);
  if (!extension) return null;

  const base = options.customFilename
    ? sanitizeFilenameBase(options.customFilename)
    : sanitizeFilenameBase(options.id);

  if (!base) return null;
  return joinMediaKey(mediaTypeConfig.prefix, `${base}.${extension}`);
}

/**
 * A string usable as one owner directory. It has no dot, so it can never be
 * confused with a file name, and no slash, so it is always exactly one segment.
 */
export function isValidMediaOwner(owner: unknown): owner is string {
  return typeof owner === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(owner);
}

/** The directory that holds one owner's objects of one media type. */
export function ownerMediaPrefix(mediaTypeConfig: MediaTypeConfig, owner: string): string {
  return joinMediaKey(mediaTypeConfig.prefix, owner);
}

export function mediaTypeForKey(
  config: MediaConfig,
  key: string,
): string | null {
  if (!isSafeObjectKey(key)) return null;

  const matches = Object.entries(config.mediaTypes)
    .flatMap(([mediaType, settings]) => {
      const prefix = normalizeMediaPrefix(settings.prefix);
      return key === prefix || key.startsWith(`${prefix}/`)
        ? [{ mediaType, prefix }]
        : [];
    })
    .sort((a, b) => b.prefix.length - a.prefix.length);

  return matches[0]?.mediaType ?? null;
}

export function resolveRequestedKey(
  config: MediaConfig,
  key: string,
  path?: string,
): ResolvedMediaKey | null {
  if (typeof key !== "string" || key.trim() === "") return null;
  const fullKey = path ? joinMediaKey(path, key) : key;
  if (!isSafeObjectKey(fullKey)) return null;
  const mediaType = mediaTypeForKey(config, fullKey);
  if (!mediaType) return null;
  return { key: fullKey, mediaType };
}
