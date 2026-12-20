/**
 * Web-specific adapters over the shared media library logic in
 * `client/logic/media/library.ts`: shapes viewer items for `@mrmeg/web-ui`'s
 * `MediaViewer` and displays localized toasts for upload and backfill runs.
 */
import type { TFunction } from 'i18next'

import {
  buildViewerEntries,
  summarizeBackfillRun,
  summarizeUploadRun,
} from '@/client/logic/media/library'
import type { MediaItem } from '@mrmeg/expo-media/client'
import type { BackfillVideoThumbnailResult, UploadQueueItem } from '@mrmeg/expo-media/upload-queue'
import { notify } from '@mrmeg/web-ui'
import type { MediaViewerItem } from '@mrmeg/web-ui/kit/MediaViewer'

export {
  MEDIA_FILTERS,
  buildThumbnailKeyMap,
  fileNameOf,
  formatMediaDate as formatDate,
  getDeletePayloadKeys,
  mergeFolderPages,
  tileKindOf,
  type MediaFilter,
} from '@/client/logic/media/library'

/** Maps shared viewer entries onto `@mrmeg/web-ui`'s `MediaViewerItem` shape. */
export function buildViewerItems(
  items: readonly MediaItem[],
  urls: Record<string, string> | undefined,
  thumbnailUrls: Record<string, string> | undefined,
  thumbnailKeyByVideo: ReadonlyMap<string, string>,
): MediaViewerItem[] {
  return buildViewerEntries(items, urls, thumbnailUrls, thumbnailKeyByVideo).map(
    (entry): MediaViewerItem =>
      entry.type === 'video'
        ? { type: 'video', key: entry.key, source: entry.uri, title: entry.title, poster: entry.posterUri }
        : { type: 'image', key: entry.key, source: entry.uri, alt: entry.alt, title: entry.title },
  )
}

/** Toasts for one drained upload run; the per-file detail is on the queue rows. */
export function notifyUploadRun(t: TFunction, summary: { uploaded: UploadQueueItem[]; failed: UploadQueueItem[] }): void {
  const outcome = summarizeUploadRun(summary)
  if (outcome.kind === 'empty') return

  if (outcome.kind === 'allFailed') {
    notify.error(t('web.media.uploads.failed', { count: outcome.failed.length }), {
      messages: outcome.failed.slice(0, 3).map(item =>
        t('web.media.uploads.failedLine', { name: item.fileName, message: item.errorMessage ?? t('web.media.uploads.failedStatus') }),
      ),
      duration: 6000,
    })
    return
  }

  if (outcome.kind === 'partial') {
    notify.warning(t('web.media.uploads.incompleteTitle'), {
      messages: [
        t('web.media.uploads.incompleteDetail', {
          uploaded: outcome.uploaded.length,
          total: outcome.total,
          names: outcome.failed.map(item => item.fileName).join(', '),
        }),
      ],
      duration: 6000,
    })
    return
  }

  const [only] = outcome.uploaded
  notify.success(
    outcome.uploaded.length === 1 && only !== undefined
      ? t(only.kind === 'video' ? 'web.media.uploads.uploadedVideo' : 'web.media.uploads.uploadedFile')
      : t('web.media.uploads.uploadedMany', { count: outcome.uploaded.length }),
    { duration: 3000 },
  )
}

/** Toasts for one backfill run. */
export function notifyBackfillRun(t: TFunction, results: readonly BackfillVideoThumbnailResult[]): void {
  const outcome = summarizeBackfillRun(results)
  if (outcome.kind === 'allSucceeded') {
    notify.success(t('web.media.backfill.created', { count: outcome.created }), { duration: 3000 })
    return
  }
  notify.warning(t(outcome.created === 0 ? 'web.media.backfill.failedTitle' : 'web.media.backfill.someFailedTitle'), {
    messages: [
      t('web.media.backfill.partial', { created: outcome.created, total: outcome.total }),
      ...outcome.failedMessages,
    ],
    duration: 6000,
  })
}
