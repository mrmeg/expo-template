/**
 * Framework-free media library rules shared by Expo (`app/(main)/(tabs)/media.tsx`),
 * NitroUI, and Web (`web-app/src/features/media/MediaLibrary.tsx`):
 * folder filters, delete companion-key expansion, folder-page merging,
 * viewer-item construction, date formatting, and upload/backfill run summaries.
 */
import { MEDIA_APP_SETTINGS } from "@/client/features/media/mediaSettings";
import { MEDIA_PATHS, VIDEO_THUMBNAIL_PAIRING, isImageKey, isVideoKey } from "@/shared/media";
import { withVideoThumbnailKeys } from "@mrmeg/expo-media";
import type { MediaItem } from "@mrmeg/expo-media/client";
import type { BackfillVideoThumbnailResult, UploadQueueItem } from "@mrmeg/expo-media/upload-queue";

/** Thumbnails are not a filter: they show on their videos' tiles. */
export type MediaFilter = "all" | Exclude<keyof typeof MEDIA_PATHS, "thumbnails">;

export const MEDIA_FILTERS: readonly MediaFilter[] = ["all", "avatars", "videos", "uploads"];

export const MEDIA_FILTER_OPTIONS: readonly { key: MediaFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "avatars", label: "Avatars" },
  { key: "videos", label: "Videos" },
  { key: "uploads", label: "Uploads" },
];

export type MediaTileKind = "image" | "video" | "file";

/**
 * What a delete sends: the keys, plus each video's thumbnail. The server also
 * deletes thumbnails with their videos (`deleteCompanions`); sending them here
 * as well keeps the pair together against a server that predates that, and a
 * thumbnail that is already gone deletes as a no-op.
 */
export function getDeletePayloadKeys(keys: readonly string[]): string[] {
  return MEDIA_APP_SETTINGS.uploads.deleteVideoThumbnailWithVideo
    ? withVideoThumbnailKeys(keys, { pairing: VIDEO_THUMBNAIL_PAIRING, isVideoKey })
    : [...keys];
}

export function fileNameOf(key: string): string {
  return key.split("/").pop() || key;
}

export function tileKindOf(key: string): MediaTileKind {
  return isVideoKey(key) ? "video" : isImageKey(key) ? "image" : "file";
}

/** "Dec 18, 02:30 PM", in the given locale (or the runtime's default). */
export function formatMediaDate(isoString: string, locale?: string): string {
  if (!isoString) return "";
  return new Date(isoString).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Merges loaded folder pages into one list, page by page (each folder's first
 * page, then each one's second), so "Load more" adds files at the end of the
 * grid rather than in its middle. A key seen on an earlier page is not
 * repeated: a refetch after a delete can shift a page boundary under a loaded
 * page.
 */
export function mergeFolderPages(
  folders: readonly (readonly (readonly MediaItem[])[])[],
): MediaItem[] {
  const seen = new Set<string>();
  const merged: MediaItem[] = [];
  const depth = Math.max(0, ...folders.map((pages) => pages.length));
  for (let page = 0; page < depth; page += 1) {
    for (const pages of folders) {
      for (const item of pages[page] ?? []) {
        if (seen.has(item.key)) continue;
        seen.add(item.key);
        merged.push(item);
      }
    }
  }
  return merged;
}

/** Maps each video's key to its paired stored thumbnail key, when one exists. */
export function buildThumbnailKeyMap(
  pairedVideos: readonly { video: { key: string }; thumbnail?: { key: string } }[] | undefined,
): Map<string, string> {
  return new Map(
    (pairedVideos ?? []).flatMap((paired) =>
      paired.thumbnail ? [[paired.video.key, paired.thumbnail.key] as const] : [],
    ),
  );
}

/** Platform-neutral viewer entry built from signed media and thumbnail URLs. */
export type MediaViewerEntry =
  | {
      type: "image";
      key: string;
      uri: string;
      alt: string;
      title: string;
    }
  | {
      type: "video";
      key: string;
      uri: string;
      title: string;
      posterUri?: string;
      thumbnailKey?: string;
    };

/**
 * One viewer list over every image and video that has a signed URL yet,
 * pairing each video with its thumbnail URL when available.
 */
export function buildViewerEntries(
  items: readonly MediaItem[],
  urls: Record<string, string> | undefined,
  thumbnailUrls: Record<string, string> | undefined,
  thumbnailKeyByVideo: ReadonlyMap<string, string>,
): MediaViewerEntry[] {
  return items.flatMap((item): MediaViewerEntry[] => {
    const signedUrl = urls?.[item.key];
    if (!signedUrl) return [];
    const title = fileNameOf(item.key);
    if (isVideoKey(item.key)) {
      const thumbnailKey = thumbnailKeyByVideo.get(item.key);
      const posterUri = thumbnailKey ? thumbnailUrls?.[thumbnailKey] : undefined;
      return [{ type: "video", key: item.key, uri: signedUrl, title, posterUri, thumbnailKey }];
    }
    if (isImageKey(item.key)) {
      return [{ type: "image", key: item.key, uri: signedUrl, alt: title, title }];
    }
    return [];
  });
}

export type UploadRunOutcome =
  | { kind: "empty" }
  | { kind: "allFailed"; failed: UploadQueueItem[] }
  | { kind: "partial"; uploaded: UploadQueueItem[]; failed: UploadQueueItem[]; total: number }
  | { kind: "allSucceeded"; uploaded: UploadQueueItem[] };

export function summarizeUploadRun({
  uploaded,
  failed,
}: {
  uploaded: UploadQueueItem[];
  failed: UploadQueueItem[];
}): UploadRunOutcome {
  const total = uploaded.length + failed.length;
  if (total === 0) return { kind: "empty" };
  if (uploaded.length === 0) return { kind: "allFailed", failed };
  if (failed.length > 0) return { kind: "partial", uploaded, failed, total };
  return { kind: "allSucceeded", uploaded };
}

export type BackfillRunOutcome =
  | { kind: "allSucceeded"; created: number; total: number }
  | { kind: "partialOrFailed"; created: number; total: number; failedMessages: string[] };

export function summarizeBackfillRun(
  results: readonly BackfillVideoThumbnailResult[],
): BackfillRunOutcome {
  const failed = results.filter((result) => result.status === "failed");
  const created = results.length - failed.length;
  if (failed.length === 0) {
    return { kind: "allSucceeded", created, total: results.length };
  }
  return {
    kind: "partialOrFailed",
    created,
    total: results.length,
    failedMessages: failed
      .slice(0, 2)
      .map((result) => (result.status === "failed" ? result.errorMessage : "")),
  };
}
