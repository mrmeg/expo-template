/**
 * The Media page: the Expo screen's states (`app/(main)/(tabs)/media.tsx`),
 * in its order: not configured, then signed out or access denied, then an
 * error with a retry, then loading.
 *
 * The library itself (the filter, the grid of signed thumbnails, selection,
 * delete, the viewer and the upload queue) is not drawn here. Every one of
 * its calls goes through the shared media client, and that client does not
 * load in this build: `packages/media/src/client/index.ts` imports
 * `expo-file-system` (lazily, for native uploads), and the resolver refuses
 * it, so `@mrmeg/expo-media/client`, `@mrmeg/expo-media/react-query`,
 * `client/features/media/mediaClient.ts` and its hooks all fail to build.
 * Once that import moves to a `.native.ts` sibling, this page can read the
 * Expo screen's hooks unchanged and draw the library with the kit's
 * `MediaGrid`, `MediaTile`, `MediaSelectionBar`, `MediaViewer` and
 * `UploadQueue`. Until then, with storage configured, it says so.
 */
import { useQuery } from '@tanstack/react-query'
import { Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getAuthProvider } from '@/client/features/auth/provider'
import { useAuthStore } from '@/client/features/auth/stores/authStore'

import { Button, EmptyState, Page, PageHeader, Skeleton } from '~/kit'
import { MediaGrid } from '~/kit/MediaGrid'

import { probeMediaStatus, type MediaProbeStatus, type MediaStorageStatus } from './loader'
import styles from './MediaPage.module.css'

/** Placeholder tiles: three rows at every column count the grid can reach (2 to 5). */
const SKELETON_TILES = Array.from({ length: 15 }, (_, index) => index)

export function MediaPage({ loaded }: { loaded: MediaStorageStatus }) {
  const { t } = useTranslation()
  const { status, retry, retrying } = useMediaStatus(loaded)
  return (
    <Page>
      <PageHeader title={t('web.nav.media')} />
      <MediaState status={status} onRetry={retry} retrying={retrying} />
    </Page>
  )
}

/** What the route shows while a client navigation waits on the loader. */
export function MediaPagePending() {
  const { t } = useTranslation()
  return (
    <Page>
      <PageHeader title={t('web.nav.media')} />
      <MediaSkeleton />
    </Page>
  )
}

/**
 * The loader's answer and, when it says storage is configured, the browser's
 * own: the server cannot tell a signed-in visitor from a signed-out one, so
 * the page asks once the session is known, and again when it changes (a
 * sign-in in another tab, or on the profile page).
 */
function useMediaStatus(loaded: MediaStorageStatus): { status: MediaProbeStatus | null; retry: () => void; retrying: boolean } {
  const router = useRouter()
  const authConfigured = getAuthProvider() !== null
  const authState = useAuthStore(store => store.state)
  const sessionKnown = !authConfigured || authState !== 'loading'
  const configured = loaded.status === 'configured'
  const [reloading, setReloading] = useState(false)

  const query = useQuery({
    queryKey: ['web.media', 'status', authConfigured ? authState : 'no-auth'],
    queryFn: probeMediaStatus,
    enabled: configured && sessionKnown,
    retry: false,
  })

  if (!configured) {
    return {
      status: loaded,
      // The loader's own failure: run it again.
      retry: () => {
        setReloading(true)
        void router.invalidate().finally(() => setReloading(false))
      },
      retrying: reloading,
    }
  }
  return { status: query.data ?? null, retry: () => void query.refetch(), retrying: query.isFetching }
}

function MediaState({ status, onRetry, retrying }: { status: MediaProbeStatus | null; onRetry: () => void; retrying: boolean }) {
  const { t } = useTranslation()
  const retryButton = (
    <Button preset="outline" onClick={onRetry} loading={retrying}>
      {t('web.media.retry')}
    </Button>
  )

  if (status === null) return <MediaSkeleton />

  switch (status.status) {
    case 'disabled':
      return (
        <div data-testid="media-disabled">
          <EmptyState
            icon="cloud-off"
            title={t('web.media.notConfiguredTitle')}
            description={t('web.media.notConfiguredDescription')}
            action={status.missing.length > 0
              ? <code className={styles.missing}>{t('web.media.missing', { names: status.missing.join(', ') })}</code>
              : undefined}
          />
        </div>
      )
    case 'signed_out':
      return (
        <div data-testid="media-auth-required">
          <EmptyState
            icon="lock"
            title={t('web.media.signedOutTitle')}
            description={t('web.media.signedOutDescription')}
            action={(
              <Button asChild>
                <Link to="/profile">{t('auth.signIn')}</Link>
              </Button>
            )}
          />
        </div>
      )
    case 'denied':
      return (
        <div data-testid="media-auth-required">
          <EmptyState icon="lock" title={t('web.media.deniedTitle')} description={status.message} action={retryButton} />
        </div>
      )
    case 'error':
      return (
        <div data-testid="media-error">
          <EmptyState
            tone="error"
            icon="triangle-exclamation-point"
            title={t('web.media.errorTitle')}
            description={status.message || t('web.media.errorDescription')}
            action={retryButton}
          />
        </div>
      )
    case 'reachable':
      return (
        <div data-testid="media-web-pending">
          <EmptyState icon="folder" title={t('web.media.webPendingTitle')} description={t('web.media.webPendingDescription')} />
        </div>
      )
  }
}

/**
 * Placeholder tiles in the grid the files will fill: the same columns, gap and
 * width `MediaGrid` uses, three rows of them, so nothing moves when they come.
 */
function MediaSkeleton() {
  const { t } = useTranslation()
  return (
    <div className={styles.skeleton} role="status" aria-busy="true" data-testid="media-loading">
      <span className="visually-hidden">{t('web.media.loading')}</span>
      <MediaGrid
        aria-hidden
        data={SKELETON_TILES}
        keyExtractor={index => String(index)}
        renderTile={() => <Skeleton height="auto" className={styles.tile} />}
      />
    </div>
  )
}
