/**
 * The Media page's rules that the Expo screen keeps inside its view file
 * (`app/(main)/(tabs)/media.tsx`), so they cannot be imported from there:
 * the folder filters, what a delete sends, how the folders merge into one
 * list, which items the viewer pages through, the date line on a tile, and
 * the toasts for an upload run and a thumbnail backfill. They read only
 * shared modules; written here, word for word where the logic is the same,
 * until they move to `client/logic/` for both apps.
 */
import type { TFunction } from 'i18next'

import { MEDIA_APP_SETTINGS } from '@/client/features/media/mediaSettings'
import { MEDIA_PATHS, VIDEO_THUMBNAIL_PAIRING, isImageKey, isVideoKey } from '@/shared/media'
import { withVideoThumbnailKeys } from '@mrmeg/expo-media'
import type { MediaItem } from '@mrmeg/expo-media/client'
import type { BackfillVideoThumbnailResult, UploadQueueItem } from '@mrmeg/expo-media/upload-queue'

import { notify } from '~/kit'
import type { MediaTileKind } from '~/kit/MediaTile'
import type { MediaViewerItem } from '~/kit/MediaViewer'

/** Thumbnails are not a filter: they show on their videos' tiles. */
export type MediaFilter = 'all' | Exclude<keyof typeof MEDIA_PATHS, 'thumbnails'>

export const MEDIA_FILTERS: readonly MediaFilter[] = ['all', 'avatars', 'videos', 'uploads']

/**
 * What a delete sends: the keys, plus each video's thumbnail. The server also
 * deletes thumbnails with their videos (`deleteCompanions`); sending them here
 * as well keeps the pair together against a server that predates that, and a
 * thumbnail that is already gone deletes as a no-op.
 */
export function getDeletePayloadKeys(keys: readonly string[]): string[] {
  return MEDIA_APP_SETTINGS.uploads.deleteVideoThumbnailWithVideo
    ? withVideoThumbnailKeys(keys, { pairing: VIDEO_THUMBNAIL_PAIRING, isVideoKey })
    : [...keys]
}

export function fileNameOf(key: string): string {
  return key.split('/').pop() || key
}

export function tileKindOf(key: string): MediaTileKind {
  return isVideoKey(key) ? 'video' : isImageKey(key) ? 'image' : 'file'
}

/** "Dec 18, 02:30 PM", in the page's language. */
export function formatDate(isoString: string, language: string): string {
  if (!isoString) return ''
  return new Date(isoString).toLocaleDateString(language, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * The shown folders as one list. The Expo screen puts every avatar, then
 * every video, then every upload; with more pages to load, this takes them
 * page by page instead (each folder's first page, then each one's second), so
 * "Load more" adds files at the end of the grid rather than in its middle. A
 * key seen on an earlier page is not repeated: a refetch after a delete can
 * shift a page boundary under a loaded page.
 */
export function mergeFolderPages(folders: readonly (readonly (readonly MediaItem[])[])[]): MediaItem[] {
  const seen = new Set<string>()
  const merged: MediaItem[] = []
  const depth = Math.max(0, ...folders.map(pages => pages.length))
  for (let page = 0; page < depth; page += 1) {
    for (const pages of folders) {
      for (const item of pages[page] ?? []) {
        if (seen.has(item.key)) continue
        seen.add(item.key)
        merged.push(item)
      }
    }
  }
  return merged
}

/**
 * One viewer over the whole list, so paging spans the library: every image and
 * video that has a signed URL yet, a video with its thumbnail as the poster.
 */
export function buildViewerItems(
  items: readonly MediaItem[],
  urls: Record<string, string> | undefined,
  thumbnailUrls: Record<string, string> | undefined,
  thumbnailKeyByVideo: ReadonlyMap<string, string>,
): MediaViewerItem[] {
  return items.flatMap((item): MediaViewerItem[] => {
    const signedUrl = urls?.[item.key]
    if (!signedUrl) return []
    const title = fileNameOf(item.key)
    if (isVideoKey(item.key)) {
      const thumbnailKey = thumbnailKeyByVideo.get(item.key)
      const poster = thumbnailKey ? thumbnailUrls?.[thumbnailKey] : undefined
      return [{ type: 'video', key: item.key, source: signedUrl, title, poster }]
    }
    if (isImageKey(item.key)) return [{ type: 'image', key: item.key, source: signedUrl, alt: title, title }]
    return []
  })
}

/** Toasts for one drained upload run; the per-file detail is on the queue rows. */
export function notifyUploadRun(t: TFunction, { uploaded, failed }: { uploaded: UploadQueueItem[]; failed: UploadQueueItem[] }): void {
  const total = uploaded.length + failed.length
  if (total === 0) return

  if (uploaded.length === 0) {
    notify.error(t('web.media.uploads.failed', { count: failed.length }), {
      messages: failed.slice(0, 3).map(item =>
        t('web.media.uploads.failedLine', { name: item.fileName, message: item.errorMessage ?? t('web.media.uploads.failedStatus') }),
      ),
      duration: 6000,
    })
    return
  }

  if (failed.length > 0) {
    notify.warning(t('web.media.uploads.incompleteTitle'), {
      messages: [
        t('web.media.uploads.incompleteDetail', {
          uploaded: uploaded.length,
          total,
          names: failed.map(item => item.fileName).join(', '),
        }),
      ],
      duration: 6000,
    })
    return
  }

  const [only] = uploaded
  notify.success(
    uploaded.length === 1 && only !== undefined
      ? t(only.kind === 'video' ? 'web.media.uploads.uploadedVideo' : 'web.media.uploads.uploadedFile')
      : t('web.media.uploads.uploadedMany', { count: uploaded.length }),
    { duration: 3000 },
  )
}

/** Toasts for one backfill run. */
export function notifyBackfillRun(t: TFunction, results: readonly BackfillVideoThumbnailResult[]): void {
  const failed = results.filter(result => result.status === 'failed')
  const created = results.length - failed.length
  if (failed.length === 0) {
    notify.success(t('web.media.backfill.created', { count: created }), { duration: 3000 })
    return
  }
  notify.warning(t(created === 0 ? 'web.media.backfill.failedTitle' : 'web.media.backfill.someFailedTitle'), {
    messages: [
      t('web.media.backfill.partial', { created, total: results.length }),
      ...failed.slice(0, 2).map(result => (result.status === 'failed' ? result.errorMessage : '')),
    ],
    duration: 6000,
  })
}
