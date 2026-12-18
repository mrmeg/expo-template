/**
 * The media library: the Expo screen (`app/(main)/(tabs)/media.tsx`) on the
 * DOM, drawn once the loader says storage is configured.
 *
 * The data and the upload pipeline are the Expo app's, imported unchanged:
 * the shared media client and its React Query hooks (`usePairedVideoList`,
 * `useSignedUrls`, `useMediaUpload`, `useMediaDelete`,
 * `useMediaDeleteBatch`), the upload queue and thumbnail backfill
 * (`@mrmeg/expo-media/upload-queue`, which processes each file with
 * `@mrmeg/expo-media/processing`), the compression store and the upload
 * policy (`client/features/media/`), and the kit's `useKeySelection`.
 *
 * Written here, because the Expo screen keeps it in its view or its picker
 * does not load: the folder paging (`useMediaFolderPages`), files from an
 * input and a drop instead of `expo-image-picker` (`fileAssets.ts`,
 * `useFileDrop.ts`), and the rules in `library.ts`.
 *
 * States follow the Expo screen's order, read off the list queries' errors:
 * not configured, then signed out or access denied, then an error with a
 * retry, then loading, then empty or the grid.
 */
import { useQueryClient } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { getAuthProvider } from '@/client/features/auth/provider'
import { useAuthStore, type AuthState } from '@/client/features/auth/stores/authStore'
import { useMediaDelete, useMediaDeleteBatch } from '@/client/features/media/hooks/useMediaDelete'
import { formatBytes } from '@/client/features/media/hooks/useMediaList'
import { useMediaUpload } from '@/client/features/media/hooks/useMediaUpload'
import { usePairedVideoList } from '@/client/features/media/hooks/usePairedVideoList'
import { useSignedUrls } from '@/client/features/media/hooks/useSignedUrls'
import { isMediaOriginUnconfigured } from '@/client/features/media/mediaClient'
import { MEDIA_APP_SETTINGS, resolveMediaUploadPolicy } from '@/client/features/media/mediaSettings'
import { useCompressionStore } from '@/client/features/media/stores/compressionStore'
import { logDev } from '@/client/lib/devtools'
import { MEDIA_CONTENT_TYPE_ALLOWLIST, VIDEO_THUMBNAIL_PAIRING, isImageKey, isVideoKey, type MediaType } from '@/shared/media'
import { useHydrated } from '@mrmeg/expo-ui/hooks'
import { useKeySelection } from '@mrmeg/expo-ui/hooks/useKeySelection'
import { isMediaError, type MediaItem } from '@mrmeg/expo-media/client'
import { useUploadQueue, useVideoThumbnailBackfill } from '@mrmeg/expo-media/upload-queue'

import { Alert, Button, Icon, IconButton, notify, Page, PageHeader, SegmentedControl, Text } from '~/kit'
import { MediaGrid } from '~/kit/MediaGrid'
import { MediaSelectionBar } from '~/kit/MediaSelectionBar'
import { MediaTile } from '~/kit/MediaTile'
import { MediaViewer, type MediaViewerItem } from '~/kit/MediaViewer'
import { UploadQueue, type UploadQueueEntry } from '~/kit/UploadQueue'

import { fileToPickedAsset } from './fileAssets'
import {
  MEDIA_FILTERS,
  buildViewerItems,
  fileNameOf,
  formatDate,
  getDeletePayloadKeys,
  mergeFolderPages,
  notifyBackfillRun,
  notifyUploadRun,
  tileKindOf,
  type MediaFilter,
} from './library'
import styles from './MediaPage.module.css'
import {
  MEDIA_GRID_MAX_WIDTH,
  MediaDeniedState,
  MediaDisabledState,
  MediaEmptyState,
  MediaErrorState,
  MediaSignedOutState,
  MediaSkeleton,
} from './MediaStates'
import { useFileDrop } from './useFileDrop'
import { useMediaFolderPages } from './useMediaFolderPages'

const NO_VIEWER_ITEMS: MediaViewerItem[] = []
const NO_PAGES: readonly (readonly MediaItem[])[] = []

/**
 * Upload rows drawn above the grid. A 20-file pick would otherwise push the
 * grid off a phone screen; the rest are counted in the queue's footer.
 */
const MAX_VISIBLE_UPLOADS = 3

/** The app's glyphs for the kit's media components, whose built-in defaults are generic. */
const QUEUE_KIND_ICONS = { image: 'image', video: 'video' } as const

/** What the file input offers. A drop takes any file; the queue refuses what the server would. */
const ACCEPT = 'image/*,video/*'

/** What a delete confirmation says: the files go for good, and a video takes its thumbnail with it. */
function deleteConfirmMessage(t: TFunction, keys: readonly string[]): string {
  const message = t('web.media.confirm.message', { count: keys.length })
  return keys.some(isVideoKey) ? `${message} ${t('web.media.confirm.videoNote')}` : message
}

/** The media query keys' namespace (`queryKeyNamespace` in `client/features/media/mediaClient.ts`). */
const MEDIA_QUERY_KEY = ['media'] as const

/**
 * The media lists are keyed by folder, not by user, so a sign-in or sign-out
 * on this page (or in another tab) would leave the last person's files
 * showing. Each settled change of the session resets them.
 */
function useResetMediaOnSessionChange(authState: AuthState) {
  const queryClient = useQueryClient()
  const settled = useRef<AuthState | null>(null)
  useEffect(() => {
    if (authState === 'loading') return
    const before = settled.current
    settled.current = authState
    if (before !== null && before !== authState) void queryClient.resetQueries({ queryKey: MEDIA_QUERY_KEY })
  }, [authState, queryClient])
}

export function MediaLibrary() {
  const { t, i18n } = useTranslation()
  const language = i18n.language

  // The server draws the page before the session is known, and the session is
  // read after hydration, so nothing is asked until both are settled.
  const hydrated = useHydrated()
  const authConfigured = getAuthProvider() !== null
  const authState = useAuthStore(store => store.state)
  const sessionKnown = !authConfigured || authState !== 'loading'
  const ready = hydrated && sessionKnown && !isMediaOriginUnconfigured
  useResetMediaOnSessionChange(authState)

  const [filter, setFilter] = useState<MediaFilter>('all')
  // What the viewer was opened with: the items as they were at that moment, and the one pressed. Frozen for the
  // whole visit: every refetch re-signs the URLs, and a `Video` handed a new source restarts what it is playing.
  // `open` is separate so closing keeps the items for the viewer's own exit.
  const [viewer, setViewer] = useState<{ items: MediaViewerItem[]; start: number; open: boolean } | null>(null)

  const isAvatarsActive = filter === 'all' || filter === 'avatars'
  const isVideosActive = filter === 'all' || filter === 'videos'
  const isUploadsActive = filter === 'all' || filter === 'uploads'

  const avatars = useMediaFolderPages({ mediaType: 'avatars', enabled: ready && isAvatarsActive })
  // Videos come joined to their thumbnails by ID, so the thumbnails themselves
  // never show as files of their own. One page of each, as on the Expo screen.
  const videosQuery = usePairedVideoList({
    videoMediaType: 'videos',
    thumbnailMediaType: 'thumbnails',
    pairing: VIDEO_THUMBNAIL_PAIRING,
    enabled: ready && isVideosActive,
  })
  const uploads = useMediaFolderPages({ mediaType: 'uploads', enabled: ready && isUploadsActive })

  const pairedVideos = videosQuery.data?.videos
  const videoItems = useMemo(() => pairedVideos?.map(paired => paired.video), [pairedVideos])
  // Each video's stored thumbnail key, for the ones that have one.
  const thumbnailKeyByVideo = useMemo(
    () => new Map((pairedVideos ?? []).flatMap(paired => (paired.thumbnail ? [[paired.video.key, paired.thumbnail.key] as const] : []))),
    [pairedVideos],
  )

  // A disabled query is pending too: until `ready`, the page shows the skeleton the server drew.
  const videosPending = videosQuery.data === undefined && !videosQuery.error
  const isLoading
    = !ready
      || (isAvatarsActive && avatars.isPending)
      || (isVideosActive && videosPending)
      || (isUploadsActive && uploads.isPending)
  const isRefetching
    = (isAvatarsActive && avatars.isRefetching)
      || (isVideosActive && videosQuery.isRefetching)
      || (isUploadsActive && uploads.isRefetching)
  const error
    = (isAvatarsActive ? avatars.error : null)
      ?? (isVideosActive ? videosQuery.error : null)
      ?? (isUploadsActive ? uploads.error : null)
      ?? null

  const refetchAvatars = avatars.refetch
  const refetchVideos = videosQuery.refetch
  const refetchUploads = uploads.refetch
  const refetch = useCallback(() => {
    if (isAvatarsActive) refetchAvatars()
    if (isVideosActive) void refetchVideos()
    if (isUploadsActive) refetchUploads()
  }, [isAvatarsActive, isVideosActive, isUploadsActive, refetchAvatars, refetchVideos, refetchUploads])

  // Paging. Videos are read one page deep, as `usePairedVideoList` reads them.
  const hasMore = (isAvatarsActive && avatars.hasMore) || (isUploadsActive && uploads.hasMore)
  const loadingMore = (isAvatarsActive && avatars.loadingMore) || (isUploadsActive && uploads.loadingMore)
  const moreError = (isAvatarsActive ? avatars.moreError : null) ?? (isUploadsActive ? uploads.moreError : null) ?? null
  const loadMoreAvatars = avatars.loadMore
  const loadMoreUploads = uploads.loadMore
  const loadMore = useCallback(() => {
    if (isAvatarsActive) loadMoreAvatars()
    if (isUploadsActive) loadMoreUploads()
  }, [isAvatarsActive, isUploadsActive, loadMoreAvatars, loadMoreUploads])

  const avatarPages = avatars.pages
  const uploadPages = uploads.pages
  const mediaItems = useMemo(
    () => mergeFolderPages([
      isAvatarsActive ? avatarPages : NO_PAGES,
      isVideosActive && videoItems ? [videoItems] : NO_PAGES,
      isUploadsActive ? uploadPages : NO_PAGES,
    ]),
    [isAvatarsActive, isVideosActive, isUploadsActive, avatarPages, videoItems, uploadPages],
  )

  const mediaDisabled = isMediaError(error) && error.problem.kind === 'disabled'
  const mediaAccessError
    = isMediaError(error) && (error.problem.kind === 'unauthorized' || error.problem.kind === 'forbidden') ? error : null
  const missingEnvVars = isMediaError(error) && error.problem.kind === 'disabled' ? error.problem.missing : undefined
  const fetchError = !mediaDisabled && !mediaAccessError && error ? error : null

  const { mutateAsync: deleteFile, isPending: isDeleting } = useMediaDelete()
  const { mutateAsync: deleteFiles, isPending: isDeletingBatch } = useMediaDeleteBatch()
  // The mutation invalidates the list queries after every upload, so new files
  // appear without a manual refetch.
  const { mutateAsync: uploadFile } = useMediaUpload()
  const getCompressionConfig = useCompressionStore(state => state.getConfig)

  // Each file is processed and uploaded inside the queue, so its row appears
  // the moment it is picked. Options are read at each step, so the inline
  // `resolve` always sees the current filter.
  const queue = useUploadQueue<MediaType>({
    upload: uploadFile,
    allowlist: MEDIA_CONTENT_TYPE_ALLOWLIST,
    concurrency: MEDIA_APP_SETTINGS.processing.concurrency,
    // The upload policy is resolved per asset and before processing, so a
    // mixed selection compresses images, leaves videos alone, and the Avatars
    // filter gets the avatar preset and prefix.
    resolve: (asset) => {
      const { policy } = resolveMediaUploadPolicy({ type: asset.kind, mimeType: asset.contentType }, filter)
      return { mediaType: policy.mediaType, compression: getCompressionConfig(policy.compression) }
    },
    // Thumbnails take their video's ID (`thumbnails/<ID>.jpg`), which is the
    // queue's default and `VIDEO_THUMBNAIL_PAIRING`.
    videoThumbnail: MEDIA_APP_SETTINGS.uploads.uploadVideoThumbnails ? { mediaType: 'thumbnails' } : false,
    onItemSettled: (item) => {
      if (item.status === 'failed') logDev(`Upload failed for ${item.fileName}: ${String(item.error)}`)
      else logDev(`Uploaded ${item.fileName} -> ${item.key} [${item.processed?.applied.join(', ')}]`)
    },
    onSettled: (summary) => {
      notifyUploadRun(t, summary)
      // Uploaded rows have done their job once the toast and the grid show the
      // files; failed rows stay for retry or remove.
      queue.clearFinished()
    },
  })

  const visibleKeys = useMemo(() => mediaItems.map(item => item.key), [mediaItems])
  const selection = useKeySelection(visibleKeys)
  const { selected: selectedKeys, toggle: toggleSelectedKey, remove: deselectKeys, clear: clearSelection } = selection
  const isDeleteBusy = isDeleting || isDeletingBatch
  const uploadsEnabled = ready && !mediaDisabled && !mediaAccessError

  // --- Upload: a file input and a drop on the page ------------------------------
  const inputRef = useRef<HTMLInputElement>(null)
  const addToQueue = queue.add
  const addFiles = useCallback((files: readonly File[]) => {
    // The Expo picker stops at the limit itself; a browser hands over whatever was chosen or dropped.
    const limit = MEDIA_APP_SETTINGS.uploads.selectionLimit
    const taken = limit > 0 ? files.slice(0, limit) : files
    if (taken.length < files.length) {
      notify.warning(t('web.media.tooMany', { count: limit }), { messages: [t('web.media.tooManyDetail', { count: limit })], duration: 6000 })
    }
    addToQueue(taken.map(fileToPickedAsset))
  }, [addToQueue, t])
  const openPicker = useCallback(() => inputRef.current?.click(), [])
  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? [])
    // Cleared, so choosing the same file again is a change.
    event.currentTarget.value = ''
    if (files.length > 0) addFiles(files)
  }
  const { dragging } = useFileDrop({ enabled: uploadsEnabled, onDrop: addFiles })

  // --- Delete ------------------------------------------------------------------
  const handleDelete = useCallback(async (key: string) => {
    try {
      // A video goes with its thumbnail, in one request.
      const payloadKeys = getDeletePayloadKeys([key])
      if (payloadKeys.length > 1) await deleteFiles(payloadKeys)
      else await deleteFile(key)
      deselectKeys(payloadKeys)
      notify.success(t('web.media.deleted.one'), { duration: 3000 })
    } catch (deleteError) {
      notify.error(t('web.media.deleted.failedTitle'), {
        messages: [deleteError instanceof Error ? deleteError.message : t('web.media.deleted.failedOne')],
        duration: 5000,
      })
    }
  }, [deleteFile, deleteFiles, deselectKeys, t])

  const handleDeleteSelected = async (keys: readonly string[]) => {
    if (keys.length === 0) return
    notify.loading(t('web.media.deleted.deleting', { count: keys.length }))
    try {
      const result = await deleteFiles(getDeletePayloadKeys(keys))
      const errorCount = result.errors?.length ?? 0
      clearSelection()
      notify.hide()
      if (errorCount > 0) {
        notify.warning(t('web.media.deleted.incompleteTitle'), {
          messages: [t('web.media.deleted.incompleteDetail', { count: errorCount })],
          duration: 6000,
        })
        return
      }
      notify.success(t('web.media.deleted.many', { count: keys.length }), { duration: 3000 })
    } catch (deleteError) {
      notify.hide()
      notify.error(t('web.media.deleted.failedTitle'), {
        messages: [deleteError instanceof Error ? deleteError.message : t('web.media.deleted.failedMany')],
        duration: 5000,
      })
    }
  }

  // The Expo screen deletes from a tile's chip at once; a browser page asks first, as it does for a selection.
  const confirmDelete = useCallback((key: string) => {
    Alert.show({
      title: t('web.media.confirm.deleteOneTitle', { name: fileNameOf(key) }),
      message: deleteConfirmMessage(t, [key]),
      buttons: [
        { text: t('web.media.confirm.cancel'), style: 'cancel' },
        { text: t('web.media.confirm.deleteOne'), style: 'destructive', onPress: () => void handleDelete(key) },
      ],
    })
  }, [handleDelete, t])
  const confirmDeleteSelected = () => {
    const keys = [...selectedKeys]
    if (keys.length === 0) return
    Alert.show({
      title: t('web.media.confirm.deleteManyTitle', { count: keys.length }),
      message: deleteConfirmMessage(t, keys),
      buttons: [
        { text: t('web.media.confirm.cancel'), style: 'cancel' },
        { text: t('web.media.confirm.deleteMany', { count: keys.length }), style: 'destructive', onPress: () => void handleDeleteSelected(keys) },
      ],
    })
  }

  // --- Signed URLs ---------------------------------------------------------------
  // Signed URLs for every image and video, by their full keys.
  const mediaKeys = mediaItems.flatMap(item => (isImageKey(item.key) || isVideoKey(item.key) ? [item.key] : []))
  const { data: signedUrlData } = useSignedUrls({
    mediaKeys,
    enabled: mediaKeys.length > 0 && !isMediaOriginUnconfigured,
  })
  // Signed URLs for the thumbnails that exist, by their own object keys. A
  // video without one is never asked for, so nothing 404s.
  const thumbnailKeys = [...thumbnailKeyByVideo.values()]
  const { data: thumbnailUrlData } = useSignedUrls({
    mediaKeys: thumbnailKeys,
    enabled: thumbnailKeys.length > 0 && !isMediaOriginUnconfigured,
  })

  // Videos uploaded before thumbnails worked (or whose thumbnail failed) can
  // get one now: a frame is read from the stored video and uploaded under its
  // ID. It downloads video data, so it runs only when asked.
  const backfill = useVideoThumbnailBackfill<MediaType>({
    upload: uploadFile,
    thumbnailMediaType: 'thumbnails',
    onSettled: results => notifyBackfillRun(t, results),
  })
  // An unreadable thumbnail list makes every video look bare; offer nothing then.
  const backfillInputs = videosQuery.thumbnailsError || !isVideosActive
    ? []
    : (pairedVideos ?? []).flatMap((paired) => {
        const videoUrl = signedUrlData?.urls?.[paired.video.key]
        return !paired.thumbnail && videoUrl ? [{ videoKey: paired.video.key, videoUrl }] : []
      })

  // --- Viewer --------------------------------------------------------------------
  const signedUrls = signedUrlData?.urls
  const thumbnailUrls = thumbnailUrlData?.urls
  const viewerItems = useMemo(
    () => buildViewerItems(mediaItems, signedUrls, thumbnailUrls, thumbnailKeyByVideo),
    [mediaItems, signedUrls, thumbnailUrls, thumbnailKeyByVideo],
  )
  const handleOpenViewer = useCallback((itemKey: string) => {
    const start = viewerItems.findIndex(item => item.key === itemKey)
    if (start >= 0) setViewer({ items: viewerItems, start, open: true })
  }, [viewerItems])
  const handleCloseViewer = useCallback(() => setViewer(current => (current ? { ...current, open: false } : current)), [])

  // --- Tiles ---------------------------------------------------------------------
  const tileLabels = useMemo(() => ({
    open: (name: string) => t('web.media.tile.open', { name }),
    play: (name: string) => t('web.media.tile.play', { name }),
    select: (name: string) => t('web.media.tile.select', { name }),
    delete: (name: string) => t('web.media.tile.delete', { name }),
  }), [t])

  const renderTile = useCallback(({ item }: { item: MediaItem }) => {
    const kind = tileKindOf(item.key)
    const signedUrl = signedUrls?.[item.key]
    const thumbnailKey = kind === 'video' ? thumbnailKeyByVideo.get(item.key) : undefined
    const thumbnailUrl = thumbnailKey ? thumbnailUrls?.[thumbnailKey] : undefined
    // Pictures are named by their object key, not the signed URL: every
    // refetch re-signs the URL (new query string, same object).
    const source = kind === 'video'
      ? thumbnailKey && thumbnailUrl ? { uri: thumbnailUrl, cacheKey: thumbnailKey } : undefined
      : kind === 'image' && signedUrl ? { uri: signedUrl, cacheKey: item.key } : undefined
    return (
      <MediaTile
        id={item.key}
        kind={kind}
        source={source}
        title={fileNameOf(item.key)}
        subtitle={`${formatBytes(item.size)} • ${formatDate(item.lastModified, language)}`}
        selected={selectedKeys.has(item.key)}
        // A tile opens the viewer only once it has a signed URL to show.
        onPress={signedUrl && kind !== 'file' ? handleOpenViewer : undefined}
        onToggleSelect={toggleSelectedKey}
        onDelete={confirmDelete}
        disabled={isDeleteBusy}
        deleteIcon="trash"
        fallbackIcon={kind === 'video' ? 'video' : 'file'}
        openLabel={tileLabels.open}
        playLabel={tileLabels.play}
        selectLabel={tileLabels.select}
        deleteLabel={tileLabels.delete}
      />
    )
  }, [
    signedUrls,
    thumbnailUrls,
    thumbnailKeyByVideo,
    selectedKeys,
    isDeleteBusy,
    toggleSelectedKey,
    handleOpenViewer,
    confirmDelete,
    language,
    tileLabels,
  ])

  // --- Upload queue labels -----------------------------------------------------
  const queueStatusLabel = useCallback((entry: UploadQueueEntry): string => {
    switch (entry.status) {
      case 'queued':
        return t('web.media.uploads.waiting')
      case 'processing': {
        if (entry.phase !== 'converting-video') return t('web.media.uploads.optimizing')
        const percent = typeof entry.progress === 'number' && Number.isFinite(entry.progress)
          ? Math.round(Math.min(1, Math.max(0, entry.progress)) * 100)
          : undefined
        return percent === undefined ? t('web.media.uploads.converting') : t('web.media.uploads.convertingPercent', { percent })
      }
      case 'uploading':
        return t('web.media.uploads.uploading')
      case 'done':
        return t('web.media.uploads.done')
      case 'failed':
        return entry.errorMessage || t('web.media.uploads.failedStatus')
    }
  }, [t])

  // --- Layout --------------------------------------------------------------------
  const showControls = !mediaDisabled && !mediaAccessError
  const showGrid = showControls && !fetchError && !isLoading && mediaItems.length > 0
  const totalBytes = mediaItems.reduce((sum, item) => sum + item.size, 0)
  const filterLabels = MEDIA_FILTERS.map(key => t(`web.media.filters.${key}`))

  const stateView = mediaDisabled
    ? <MediaDisabledState missing={missingEnvVars} />
    : mediaAccessError
      ? mediaAccessError.problem.kind === 'unauthorized' && authConfigured
        // Signing in is the only way past a 401, so that is the action.
        ? <MediaSignedOutState />
        : <MediaDeniedState message={mediaAccessError.message} onRetry={refetch} retrying={isRefetching} />
      : fetchError
        ? (
            <MediaErrorState
              message={fetchError instanceof Error ? fetchError.message : t('web.media.errorDescription')}
              onRetry={refetch}
              retrying={isRefetching}
            />
          )
        : isLoading
          ? <MediaSkeleton />
          : <MediaEmptyState onUpload={openPicker} disabled={!uploadsEnabled} />

  return (
    <Page width="wide">
      <PageHeader
        title={t('web.nav.media')}
        actions={showControls
          ? (
              <>
                <IconButton icon="refresh-cw" label={t('web.media.refresh')} preset="ghost" onClick={refetch} disabled={!ready || isRefetching} />
                <Button leftIcon="upload" onClick={openPicker} disabled={!uploadsEnabled}>{t('web.media.upload')}</Button>
              </>
            )
          : undefined}
      />
      <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden onChange={handleInputChange} data-testid="media-file-input" />

      {showControls
        ? (
            <div className={styles.controls}>
              {/* Which folder the grid shows. */}
              <SegmentedControl
                className={styles.filter}
                size="lg"
                aria-label={t('web.media.filterLabel')}
                values={filterLabels}
                value={t(`web.media.filters.${filter}`)}
                onValueChange={(label) => {
                  const next = MEDIA_FILTERS.find(key => t(`web.media.filters.${key}`) === label)
                  if (next === undefined) return
                  setFilter(next)
                  clearSelection()
                }}
              />
              {showGrid
                ? (
                    <Text size="sm" tone="dim" data-testid="media-summary">
                      {t(hasMore ? 'web.media.summaryMore' : 'web.media.summary', { count: mediaItems.length, size: formatBytes(totalBytes) })}
                    </Text>
                  )
                : null}
            </div>
          )
        : null}

      {/* Videos without a thumbnail: one flat action. */}
      {showControls && (backfill.running || backfillInputs.length > 0)
        ? (
            <div>
              <Button
                preset="outline"
                size="sm"
                data-testid="media-backfill-thumbnails"
                loading={backfill.running}
                onClick={() => backfill.run(backfillInputs)}
              >
                {backfill.running
                  ? t('web.media.backfill.running', { done: backfill.progress.done + backfill.progress.failed, total: backfill.progress.total })
                  : t('web.media.backfill.action', { count: backfillInputs.length })}
              </Button>
            </div>
          )
        : null}

      {/* Files being processed and uploaded, and any that failed. */}
      <UploadQueue
        title={t('web.media.uploads.title')}
        entries={queue.items}
        onRetry={queue.retry}
        onRemove={queue.remove}
        kindIcons={QUEUE_KIND_ICONS}
        maxVisible={MAX_VISIBLE_UPLOADS}
        statusLabel={queueStatusLabel}
        retryLabel={name => t('web.media.uploads.retry', { name })}
        removeLabel={name => t('web.media.uploads.remove', { name })}
        moreLabel={count => t('web.media.uploads.more', { count })}
      />

      {showGrid
        ? (
            <section className={styles.library} aria-label={t('web.nav.media')}>
              <MediaSelectionBar
                selectedCount={selection.count}
                totalCount={visibleKeys.length}
                onToggleAll={selection.toggleAll}
                onClear={clearSelection}
                onDelete={confirmDeleteSelected}
                busy={isDeleteBusy}
                deleting={isDeletingBatch}
                deleteIcon="trash"
                selectAllLabel={t('web.media.selection.selectAll')}
                deselectAllLabel={t('web.media.selection.deselectAll')}
                selectedSummary={count => t('web.media.selection.selected', { count })}
                totalSummary={count => t('web.media.selection.visible', { count })}
                clearLabel={t('web.media.selection.clear')}
                deleteLabel={count => (count > 0 ? t('web.media.selection.deleteCount', { count }) : t('web.media.selection.delete'))}
              />
              <MediaGrid
                data={mediaItems}
                keyExtractor={item => item.key}
                renderTile={renderTile}
                maxWidth={MEDIA_GRID_MAX_WIDTH}
                data-testid="media-grid"
              />
              {hasMore || moreError !== null
                ? (
                    <div className={styles.more}>
                      {moreError !== null ? <Text size="sm" tone="destructive" role="alert">{t('web.media.loadMoreFailed')}</Text> : null}
                      <Button preset="outline" onClick={loadMore} loading={loadingMore} data-testid="media-load-more">
                        {moreError !== null ? t('web.media.retry') : t('web.media.loadMore')}
                      </Button>
                    </div>
                  )
                : null}
            </section>
          )
        : stateView}

      {/* One viewer over every image and video in the list. */}
      <MediaViewer
        items={viewer?.items ?? NO_VIEWER_ITEMS}
        visible={viewer?.open ?? false}
        initialIndex={viewer?.start ?? 0}
        onClose={handleCloseViewer}
        autoPlay
      />

      {dragging
        ? (
            <div className={styles.drop} aria-hidden data-testid="media-drop">
              <div className={styles.dropTarget}>
                <Icon name="upload" size={24} />
                <Text semantic="subheading">{t('web.media.dropTitle')}</Text>
                <Text tone="dim">{t('web.media.dropDescription', { count: MEDIA_APP_SETTINGS.uploads.selectionLimit })}</Text>
              </div>
            </div>
          )
        : null}
    </Page>
  )
}
