/**
 * The Media page: the Expo screen (`app/(main)/(tabs)/media.tsx`).
 *
 * The route's loader says whether media storage is configured (`loader.ts`).
 * Without it the page says so and sends no media request; with it the page is
 * the library (`MediaLibrary.tsx`), whose list queries answer the rest:
 * signed out, access denied, an error, loading, empty, or the files.
 */
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Page, PageHeader } from '~/kit'

import type { MediaStorageStatus } from './loader'
import { MediaLibrary } from './MediaLibrary'
import { MediaDisabledState, MediaErrorState, MediaSkeleton } from './MediaStates'

export function MediaPage({ loaded }: { loaded: MediaStorageStatus }) {
  if (loaded.status === 'configured') return <MediaLibrary />
  return <MediaUnavailable status={loaded} />
}

/** What the route shows while a client navigation waits on the loader. */
export function MediaPagePending() {
  const { t } = useTranslation()
  return (
    <Page width="wide">
      <PageHeader title={t('web.nav.media')} />
      <MediaSkeleton />
    </Page>
  )
}

/** Storage not configured, or the loader's own call failed (a client navigation only). */
function MediaUnavailable({ status }: { status: Exclude<MediaStorageStatus, { status: 'configured' }> }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [reloading, setReloading] = useState(false)
  // The loader's own failure: run it again.
  const retry = () => {
    setReloading(true)
    void router.invalidate().finally(() => setReloading(false))
  }
  return (
    <Page width="wide">
      <PageHeader title={t('web.nav.media')} />
      {status.status === 'disabled'
        ? <MediaDisabledState missing={status.missing} />
        : <MediaErrorState message={status.message} onRetry={retry} retrying={reloading} />}
    </Page>
  )
}
