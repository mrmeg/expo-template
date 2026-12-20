import { useCallback, useMemo, useState } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
  type StaleTime,
} from "@tanstack/react-query";
import {
  shouldRetryMediaError,
  type MediaClient,
  type MediaItem,
  type MediaListOptions,
  type MediaUploadOptions,
  type SignedMediaUrlsOptions,
  type SignedMediaUrlsResult,
} from "../client";
import {
  pairVideoThumbnails,
  type PairedVideo,
  type VideoThumbnailPairing,
} from "../thumbnails";
import { signedUrlExpiresAt, signedUrlRefreshAt } from "./signedUrlLifetime";

export interface CreateMediaQueryHooksOptions {
  client: MediaClient;
  queryKeyNamespace?: string;
}

export type MediaKeyInput =
  | string
  | (string | null | undefined)[]
  | null
  | undefined;

export interface UseMediaListOptions extends MediaListOptions {
  enabled?: boolean;
}

export interface UseSignedMediaUrlsOptions
  extends Omit<SignedMediaUrlsOptions, "keys"> {
  mediaKeys: MediaKeyInput;
  enabled?: boolean;
}

export interface UsePairedVideoListOptions {
  /** Media type the videos are listed from. */
  videoMediaType: string;
  /** Media type the thumbnails are listed from. */
  thumbnailMediaType: string;
  pairing: VideoThumbnailPairing;
  /** Page size for both lists. Defaults to the list default (100). */
  limit?: number;
  /** Optional starting cursor for the video list. */
  cursor?: string;
  enabled?: boolean;
}

export interface PairedVideoListData {
  videos: PairedVideo<MediaItem>[];
  /** Loaded video pages, each paired against all loaded thumbnails, for page-by-page merging. */
  pages: PairedVideo<MediaItem>[][];
  orphanThumbnails: MediaItem[];
  /** Cursor for the next page of videos, when the server reported one. */
  nextCursor?: string;
}

export interface UsePairedVideoListResult {
  /**
   * `undefined` until the videos have loaded and the thumbnails have loaded or
   * failed. A failed thumbnail list pairs every video with none (see
   * `thumbnailsError`) rather than hiding the videos.
   */
  data: PairedVideoListData | undefined;
  isLoading: boolean;
  isRefetching: boolean;
  /** The video list's first-page error. */
  error: unknown;
  /**
   * The thumbnail list's error. While it is set every video reads as having no
   * thumbnail, so don't offer a backfill on that basis.
   */
  thumbnailsError: unknown;
  /** Whether another page of videos can be loaded (or a failed next page retried). */
  hasMore: boolean;
  /** True while `loadMore()` is fetching the next page. */
  isLoadingMore: boolean;
  /** Error from the most recent `loadMore()` page, leaving loaded pages intact. */
  moreError: unknown;
  /** Loads the next page of videos (and thumbnails when more exist), or retries a failed page. */
  loadMore: () => Promise<void>;
  /** Refetches all loaded pages of both lists. */
  refetch: () => Promise<unknown>;
}

/**
 * What `useSignedMediaUrls` holds for one key list: the server's response, plus
 * when each URL in it stops working.
 */
export interface SignedMediaUrlsData extends SignedMediaUrlsResult {
  /**
   * Epoch milliseconds, on this device's clock, at which each URL in `urls`
   * expires; keyed like `urls`. Read off the URL when it arrived — its lifetime
   * (`X-Amz-Expires`, `X-Goog-Expires`) or its expiry (`Expires`). A URL that
   * states neither has no entry and is never reused for another key list.
   */
  urlExpiresAt?: Record<string, number>;
}

interface CachedSignedUrl {
  url: string;
  expiresAt: number;
}

/** The parts of a cached query the freshness math reads. */
interface SignedUrlsQueryState {
  queryKey: QueryKey;
  state: { data?: unknown; dataUpdatedAt: number };
}

function isSignedUrlsData(data: unknown): data is SignedMediaUrlsData {
  return (
    typeof data === "object" &&
    data !== null &&
    typeof (data as SignedMediaUrlsData).urls === "object" &&
    (data as SignedMediaUrlsData).urls !== null
  );
}

/**
 * The expiry recorded for `key`, or estimated from the URL and the time the
 * result was stored: data put in the cache by `setQueryData`, or by an older
 * version of these hooks, carries no `urlExpiresAt`.
 */
function cachedExpiresAt(
  data: SignedMediaUrlsData,
  key: string,
  url: string,
  dataUpdatedAt: number,
): number | null {
  const recorded = data.urlExpiresAt?.[key];
  if (typeof recorded === "number" && Number.isFinite(recorded)) return recorded;
  return signedUrlExpiresAt(url, dataUpdatedAt);
}

const NO_ITEMS: MediaItem[] = [];

export function createMediaQueryHooks({
  client,
  queryKeyNamespace = "media",
}: CreateMediaQueryHooksOptions) {
  const mediaListKey = (options: MediaListOptions): QueryKey => [
    queryKeyNamespace,
    "list",
    options.prefix ?? "",
    options.mediaType ?? "",
    options.limit ?? 100,
    options.cursor ?? "",
  ];

  const signedUrlsKey = (keys: string[], path?: string): QueryKey => [
    queryKeyNamespace,
    "signed-urls",
    keys,
    path ?? "",
  ];

  /**
   * Fresh URLs the cache already holds for `path`, by object key, across every
   * signed-URL query of this namespace. An invalidated query is not a source:
   * invalidating is how an app asks for new URLs.
   */
  function reusableSignedUrls(
    queryClient: QueryClient,
    path: string,
    now: number,
  ): Map<string, CachedSignedUrl> {
    const reusable = new Map<string, CachedSignedUrl>();
    const queries = queryClient
      .getQueryCache()
      .findAll({ queryKey: [queryKeyNamespace, "signed-urls"] });
    for (const query of queries) {
      if ((query.queryKey[3] ?? "") !== path) continue;
      if (query.state.isInvalidated) continue;
      const data = query.state.data;
      if (!isSignedUrlsData(data)) continue;
      for (const [key, url] of Object.entries(data.urls)) {
        if (typeof url !== "string") continue;
        const expiresAt = cachedExpiresAt(data, key, url, query.state.dataUpdatedAt);
        if (expiresAt === null || now >= signedUrlRefreshAt(url, expiresAt)) continue;
        const known = reusable.get(key);
        // The newest URL is the one most likely already on screen.
        if (!known || known.expiresAt < expiresAt) reusable.set(key, { url, expiresAt });
      }
    }
    return reusable;
  }

  /** The cached URLs for `keys`, in key order; keys without one are left out. */
  function signedUrlsFrom(
    keys: string[],
    reusable: Map<string, CachedSignedUrl>,
  ): Required<SignedMediaUrlsData> {
    const urls: Record<string, string> = {};
    const urlExpiresAt: Record<string, number> = {};
    for (const key of keys) {
      const cached = reusable.get(key);
      if (!cached) continue;
      urls[key] = cached.url;
      urlExpiresAt[key] = cached.expiresAt;
    }
    return { urls, urlExpiresAt };
  }

  /**
   * Signs only what the cache cannot supply. A key list fetching for the first
   * time — the list after an upload or a delete — reuses the fresh URLs other
   * lists hold and asks the server for the rest, so an unchanged item keeps its
   * URL and is not downloaded again. A refetch of a list that already has data
   * (invalidated, `refetch()`, or stale) re-signs every key: that is what it
   * was asked to do.
   */
  async function fetchSignedUrls(
    queryClient: QueryClient,
    queryKey: QueryKey,
    keys: string[],
    path: string | undefined,
  ): Promise<SignedMediaUrlsData> {
    const own = queryClient.getQueryCache().find({ queryKey, exact: true });
    const reusable =
      own?.state.data === undefined
        ? reusableSignedUrls(queryClient, path ?? "", Date.now())
        : new Map<string, CachedSignedUrl>();
    const missing = [...new Set(keys.filter((key) => !reusable.has(key)))];

    if (missing.length === 0) return signedUrlsFrom(keys, reusable);

    const signed = await client.getSignedUrls({ keys: missing, path });
    const receivedAt = Date.now();
    const fetched = new Map<string, CachedSignedUrl>();
    const unstated: Record<string, string> = {};
    for (const key of missing) {
      const url = signed.urls?.[key];
      if (typeof url !== "string") continue;
      const expiresAt = signedUrlExpiresAt(url, receivedAt);
      if (expiresAt === null) unstated[key] = url;
      else fetched.set(key, { url, expiresAt });
    }

    const merged = signedUrlsFrom(keys, new Map([...reusable, ...fetched]));
    // Anything else the server returned stays visible to the app, as before.
    return { ...signed, urls: { ...merged.urls, ...unstated }, urlExpiresAt: merged.urlExpiresAt };
  }

  /**
   * Fresh until the first of its URLs is due for replacement. A list whose URLs
   * state no lifetime keeps the app's default `staleTime`, which is what these
   * hooks used before they read lifetimes.
   */
  function signedUrlsStaleTime(
    queryClient: QueryClient,
    query: SignedUrlsQueryState,
  ): StaleTime {
    const data = query.state.data;
    if (!isSignedUrlsData(data)) return 0;
    let refreshAt = Infinity;
    for (const [key, url] of Object.entries(data.urls)) {
      if (typeof url !== "string") continue;
      const expiresAt = cachedExpiresAt(data, key, url, query.state.dataUpdatedAt);
      if (expiresAt !== null) refreshAt = Math.min(refreshAt, signedUrlRefreshAt(url, expiresAt));
    }
    if (refreshAt !== Infinity) return Math.max(0, refreshAt - query.state.dataUpdatedAt);

    const fallback =
      queryClient.getQueryDefaults(query.queryKey).staleTime ??
      queryClient.getDefaultOptions().queries?.staleTime;
    if (typeof fallback === "function") {
      return (fallback as (query: SignedUrlsQueryState) => StaleTime)(query);
    }
    return fallback ?? 0;
  }

  function useMediaList({
    prefix = "",
    mediaType,
    limit = 100,
    cursor,
    enabled = true,
  }: UseMediaListOptions = {}) {
    return useQuery({
      queryKey: mediaListKey({ prefix, mediaType, limit, cursor }),
      queryFn: () => client.list({ prefix, mediaType, limit, cursor }),
      enabled,
      retry: shouldRetryMediaError,
    });
  }

  /**
   * Signed read URLs for a list of object keys.
   *
   * The query key is still the whole list (`queryKeys.signedUrls(keys, path)`),
   * but URLs are reused per object key: a changed list signs only the keys no
   * cached list has a fresh URL for. While those sign, `data` holds the URLs
   * already cached for the rest (`isPlaceholderData` is true) instead of
   * `undefined`; a list the cache can serve entirely starts with data and does
   * not fetch. `staleTime` follows the URLs' own lifetime, less a margin.
   */
  function useSignedMediaUrls({
    mediaKeys,
    path,
    enabled = true,
  }: UseSignedMediaUrlsOptions) {
    const queryClient = useQueryClient();
    const keys = normalizeMediaKeys(mediaKeys);
    const queryKey = signedUrlsKey(keys, path);
    const isEnabled = enabled && keys.length > 0;

    return useQuery({
      queryKey,
      queryFn: () => fetchSignedUrls(queryClient, queryKey, keys, path),
      enabled: isEnabled,
      retry: shouldRetryMediaError,
      staleTime: (query) => signedUrlsStaleTime(queryClient, query),
      // The cache's fresh URLs for this list, when it has every one of them.
      initialData: (): SignedMediaUrlsData | undefined => {
        if (!isEnabled) return undefined;
        const reusable = reusableSignedUrls(queryClient, path ?? "", Date.now());
        return keys.every((key) => reusable.has(key))
          ? signedUrlsFrom(keys, reusable)
          : undefined;
      },
      // Whatever part of this list the cache can already show.
      placeholderData: (): SignedMediaUrlsData | undefined => {
        if (!isEnabled) return undefined;
        const partial = signedUrlsFrom(
          keys,
          reusableSignedUrls(queryClient, path ?? "", Date.now()),
        );
        return Object.keys(partial.urls).length > 0 ? partial : undefined;
      },
    });
  }

  /**
   * Videos joined to their thumbnails (`pairVideoThumbnails`), from the two list
   * queries the app already has: the keys are `queryKeys.list`'s, so an upload or
   * delete mutation that invalidates the lists refreshes this too, and a list
   * another hook already fetched is shared rather than requested again.
   *
   * `data` is `undefined` until the first page of both lists loads, and stays the
   * same object while neither list's data nor the pairing's `thumbnailPrefix` and
   * `extension` change, so an inline `pairing` object is fine. Call `loadMore()`
   * to append subsequent pages when `hasMore` is true.
   */
  function usePairedVideoList({
    videoMediaType,
    thumbnailMediaType,
    pairing,
    limit,
    cursor,
    enabled = true,
  }: UsePairedVideoListOptions): UsePairedVideoListResult {
    const scope = `${videoMediaType}\0${thumbnailMediaType}\0${limit ?? 100}\0${cursor ?? ""}`;
    const [paging, setPaging] = useState<{
      scope: string;
      videoCursors: string[];
      thumbnailCursors: string[];
    }>({ scope, videoCursors: [], thumbnailCursors: [] });

    const videoCursors = paging.scope === scope ? paging.videoCursors : [];
    const thumbnailCursors = paging.scope === scope ? paging.thumbnailCursors : [];

    const videos = useMediaList({ mediaType: videoMediaType, limit, cursor, enabled });
    const thumbnails = useMediaList({ mediaType: thumbnailMediaType, limit, enabled });

    const extraVideoQueries = useQueries({
      queries: videoCursors.map((pageCursor) => ({
        queryKey: mediaListKey({ prefix: "", mediaType: videoMediaType, limit, cursor: pageCursor }),
        queryFn: () => client.list({ prefix: "", mediaType: videoMediaType, limit, cursor: pageCursor }),
        enabled,
        retry: shouldRetryMediaError,
      })),
    });

    const extraThumbnailQueries = useQueries({
      queries: thumbnailCursors.map((pageCursor) => ({
        queryKey: mediaListKey({ prefix: "", mediaType: thumbnailMediaType, limit, cursor: pageCursor }),
        queryFn: () => client.list({ prefix: "", mediaType: thumbnailMediaType, limit, cursor: pageCursor }),
        enabled,
        retry: shouldRetryMediaError,
      })),
    });

    const firstVideoData = videos.data;
    const firstThumbnailData = thumbnails.data;
    const thumbnailsFailed = !firstThumbnailData && Boolean(thumbnails.error);
    const { thumbnailPrefix, extension } = pairing;

    // Extract page lists only when extra pages exist so single-page calls keep
    // exact referential stability across rerenders.
    const extraVideoPages = videoCursors.length > 0 ? extraVideoQueries : null;
    const extraThumbnailPages = thumbnailCursors.length > 0 ? extraThumbnailQueries : null;

    const data = useMemo(() => {
      if (!firstVideoData) return undefined;
      const baseThumbnails = firstThumbnailData?.items ?? (thumbnailsFailed ? NO_ITEMS : undefined);
      if (!baseThumbnails) return undefined;

      const rawVideoPages: MediaItem[][] = [firstVideoData.items];
      let nextCursor = firstVideoData.nextCursor || undefined;
      if (extraVideoPages) {
        for (const query of extraVideoPages) {
          if (query.data) {
            rawVideoPages.push(query.data.items);
            nextCursor = query.data.nextCursor || undefined;
          }
        }
      }

      const seenVideos = new Set<string>();
      const dedupedPages: MediaItem[][] = [];
      const flatVideos: MediaItem[] = [];
      for (const page of rawVideoPages) {
        const pageItems: MediaItem[] = [];
        for (const video of page) {
          if (seenVideos.has(video.key)) continue;
          seenVideos.add(video.key);
          pageItems.push(video);
          flatVideos.push(video);
        }
        dedupedPages.push(pageItems);
      }

      let allThumbnails: MediaItem[] = baseThumbnails;
      if (extraThumbnailPages) {
        const seenThumbs = new Set<string>(baseThumbnails.map((item) => item.key));
        const mergedThumbs = [...baseThumbnails];
        for (const query of extraThumbnailPages) {
          for (const thumb of query.data?.items ?? []) {
            if (seenThumbs.has(thumb.key)) continue;
            seenThumbs.add(thumb.key);
            mergedThumbs.push(thumb);
          }
        }
        allThumbnails = mergedThumbs;
      }

      const paired = pairVideoThumbnails(flatVideos, allThumbnails, { thumbnailPrefix, extension });
      const pairedByKey = new Map(paired.videos.map((entry) => [entry.video.key, entry]));
      const pages = dedupedPages.map((page) =>
        page.flatMap((video) => {
          const entry = pairedByKey.get(video.key);
          return entry ? [entry] : [];
        }),
      );

      return {
        videos: paired.videos,
        pages,
        orphanThumbnails: paired.orphanThumbnails,
        ...(nextCursor ? { nextCursor } : {}),
      };
    }, [
      firstVideoData,
      firstThumbnailData,
      thumbnailsFailed,
      extraVideoPages,
      extraThumbnailPages,
      thumbnailPrefix,
      extension,
    ]);

    const lastExtraVideo = extraVideoQueries[extraVideoQueries.length - 1];
    const lastExtraThumb = extraThumbnailQueries[extraThumbnailQueries.length - 1];
    const lastVideoError = lastExtraVideo && !lastExtraVideo.data ? lastExtraVideo.error ?? null : null;
    const isLoadingMore =
      extraVideoQueries.some((q) => q.isPending && q.fetchStatus === "fetching") ||
      extraThumbnailQueries.some((q) => q.isPending && q.fetchStatus === "fetching");
    const lastVideoNextCursor =
      extraVideoQueries.length > 0
        ? lastExtraVideo?.data?.nextCursor || undefined
        : firstVideoData?.nextCursor || undefined;
    const lastThumbNextCursor =
      extraThumbnailQueries.length > 0
        ? lastExtraThumb?.data?.nextCursor || undefined
        : firstThumbnailData?.nextCursor || undefined;
    const hasMore = Boolean(lastVideoNextCursor) || Boolean(lastVideoError);

    const extraThumbError = extraThumbnailQueries.find((q) => !q.data && q.error)?.error ?? null;

    const loadMore = useCallback(async () => {
      if (isLoadingMore) return;
      if (lastVideoError && lastExtraVideo) {
        const tasks: Promise<unknown>[] = [lastExtraVideo.refetch()];
        if (lastExtraThumb && !lastExtraThumb.data && lastExtraThumb.error) {
          tasks.push(lastExtraThumb.refetch());
        }
        await Promise.all(tasks);
        return;
      }
      if (!lastVideoNextCursor) return;
      setPaging((current) => {
        const baseVideo = current.scope === scope ? current.videoCursors : [];
        const baseThumb = current.scope === scope ? current.thumbnailCursors : [];
        const nextVideo = baseVideo.includes(lastVideoNextCursor)
          ? baseVideo
          : [...baseVideo, lastVideoNextCursor];
        const nextThumb =
          lastThumbNextCursor && !baseThumb.includes(lastThumbNextCursor)
            ? [...baseThumb, lastThumbNextCursor]
            : baseThumb;
        return { scope, videoCursors: nextVideo, thumbnailCursors: nextThumb };
      });
    }, [isLoadingMore, lastVideoError, lastExtraVideo, lastExtraThumb, lastVideoNextCursor, lastThumbNextCursor, scope]);

    const refetchVideos = videos.refetch;
    const refetchThumbnails = thumbnails.refetch;
    const refetch = useCallback(
      () =>
        Promise.all([
          refetchVideos(),
          refetchThumbnails(),
          ...extraVideoQueries.map((q) => q.refetch()),
          ...extraThumbnailQueries.map((q) => q.refetch()),
        ]),
      [refetchVideos, refetchThumbnails, extraVideoQueries, extraThumbnailQueries],
    );

    const isRefetchingExtra =
      extraVideoQueries.some((q) => q.isRefetching) ||
      extraThumbnailQueries.some((q) => q.isRefetching);

    return {
      data,
      isLoading: videos.isLoading || (thumbnails.isLoading && !thumbnailsFailed),
      isRefetching: videos.isRefetching || thumbnails.isRefetching || isRefetchingExtra,
      error: videos.error ?? null,
      thumbnailsError: thumbnails.error ?? extraThumbError ?? null,
      hasMore,
      isLoadingMore,
      moreError: lastVideoError,
      loadMore,
      refetch,
    };
  }

  function useMediaUpload() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: (options: MediaUploadOptions) => client.upload(options),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [queryKeyNamespace, "list"] });
      },
    });
  }

  function useMediaDelete() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: (key: string) => client.deleteOne(key),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [queryKeyNamespace, "list"] });
      },
    });
  }

  function useMediaDeleteBatch() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: (keys: string[]) => client.deleteMany(keys),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [queryKeyNamespace, "list"] });
      },
    });
  }

  return {
    useMediaList,
    useSignedMediaUrls,
    useSignedUrls: useSignedMediaUrls,
    usePairedVideoList,
    useMediaUpload,
    useMediaDelete,
    useMediaDeleteBatch,
    queryKeys: {
      list: mediaListKey,
      signedUrls: signedUrlsKey,
    },
  };
}

function normalizeMediaKeys(input: MediaKeyInput): string[] {
  if (Array.isArray(input)) {
    return input.filter((key): key is string => typeof key === "string" && key.length > 0);
  }
  return typeof input === "string" && input.length > 0 ? [input] : [];
}

export type { PairedVideo, VideoThumbnailPairing } from "../thumbnails";
export type {
  MediaClient,
  MediaDeleteResult,
  MediaItem,
  MediaListOptions,
  MediaListResult,
  MediaUploadOptions,
  MediaUploadResult,
  SignedMediaUrlsOptions,
  SignedMediaUrlsResult,
} from "../client";
