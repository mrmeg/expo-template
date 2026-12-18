/**
 * One media folder, page by page: the shared `useMediaList`
 * (`client/features/media/hooks/useMediaList.ts`) reads one page, and the Expo
 * screen shows only that first page of each folder. This page offers the rest
 * behind "Load more", so it reads the folder as an infinite query over the
 * same client (`mediaClient.list`), with the same retry rule, and follows the
 * list's `nextCursor`.
 *
 * The key sits under the shared list key (`mediaQueryHooks.queryKeys.list`,
 * with `"pages"` after it), so the shared upload and delete mutations, which
 * invalidate `["media", "list"]`, refetch every loaded page with fresh
 * cursors, as they refetch `useMediaList`. The trailing segment keeps the
 * infinite query's data (`{ pages }`) out of `useMediaList`'s own key.
 */
import { useInfiniteQuery } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'

import { mediaClient, mediaQueryHooks } from '@/client/features/media/mediaClient'
import { shouldRetryMediaError, type MediaItem } from '@mrmeg/expo-media/client'

/** The server's default page, and `useMediaList`'s. */
export const MEDIA_PAGE_SIZE = 100

const NO_PAGES: readonly (readonly MediaItem[])[] = []

export interface MediaFolderPages {
  /** Each loaded page's items, in order. */
  pages: readonly (readonly MediaItem[])[]
  /** No first page yet and no error: the folder is loading, or not asked yet. */
  isPending: boolean
  /** A refetch of loaded pages is running (not a "Load more"). */
  isRefetching: boolean
  /** The first page failed. Shown as the page's error state. */
  error: unknown
  /** A later page failed. The loaded pages stay; "Load more" can try again. */
  moreError: unknown
  hasMore: boolean
  loadingMore: boolean
  loadMore: () => void
  refetch: () => void
}

export function useMediaFolderPages({ mediaType, enabled }: { mediaType: string; enabled: boolean }): MediaFolderPages {
  const query = useInfiniteQuery({
    queryKey: [...mediaQueryHooks.queryKeys.list({ prefix: '', mediaType, limit: MEDIA_PAGE_SIZE }), 'pages'],
    queryFn: ({ pageParam }) => mediaClient.list({ prefix: '', mediaType, limit: MEDIA_PAGE_SIZE, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: lastPage => lastPage.nextCursor || undefined,
    enabled,
    retry: shouldRetryMediaError,
  })

  const data = query.data
  const pages = useMemo(() => data?.pages.map(page => page.items) ?? NO_PAGES, [data])
  const { fetchNextPage, hasNextPage, isFetchingNextPage, refetch: refetchQuery } = query
  const moreFailed = query.isFetchNextPageError

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [fetchNextPage, hasNextPage, isFetchingNextPage])
  const refetch = useCallback(() => {
    void refetchQuery()
  }, [refetchQuery])

  return {
    pages,
    isPending: query.isPending,
    isRefetching: query.isRefetching && !isFetchingNextPage,
    error: moreFailed ? null : query.error,
    moreError: moreFailed ? query.error : null,
    hasMore: hasNextPage,
    loadingMore: isFetchingNextPage,
    loadMore,
    refetch,
  }
}
