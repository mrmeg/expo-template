/**
 * The Media page: the Expo screen (`app/(main)/(tabs)/media.tsx`).
 *
 * The route's loader says whether media storage is configured (`loader.ts`).
 * Without it the page draws the Expo top controls block (filter + 0 Files / 0 B
 * summary + disabled upload icon button) above the centered disabled state;
 * with it the page is the library (`MediaLibrary.tsx`), whose list queries
 * answer the rest: signed out, access denied, an error, loading, empty, or the
 * files.
 */
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MEDIA_FILTERS, type MediaFilter } from '@/client/logic/media/library'
import { IconButton, SegmentedControl, Text } from '@mrmeg/web-ui'

import type { MediaStorageStatus } from './loader'
import { MediaLibrary } from './MediaLibrary'
import styles from './MediaPage.module.css'
import { MediaDisabledState, MediaErrorState, MediaSkeleton } from './MediaStates'

export function MediaPage({ loaded }: { loaded: MediaStorageStatus }) {
  if (loaded.status === 'configured') return <MediaLibrary />
  return <MediaUnavailable status={loaded} />
}

/** What the route shows while a client navigation waits on the loader. */
export function MediaPagePending() {
  const { t } = useTranslation()
  return (
    <div className={styles.screen}>
      <h1 className="visually-hidden">{t('web.nav.media')}</h1>
      <StaticControls uploadDisabled />
      <MediaSkeleton />
    </div>
  )
}

/** Storage not configured, or the loader's own call failed (a client navigation only). */
function MediaUnavailable({ status }: { status: Exclude<MediaStorageStatus, { status: 'configured' }> }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [reloading, setReloading] = useState(false)
  const retry = () => {
    setReloading(true)
    void router.invalidate().finally(() => setReloading(false))
  }
  return (
    <div className={styles.screen}>
      <h1 className="visually-hidden">{t('web.nav.media')}</h1>
      <StaticControls uploadDisabled={status.status === 'disabled'} onRefresh={retry} refreshing={reloading} />
      <div className={styles.stateContainer}>
        {status.status === 'disabled'
          ? <MediaDisabledState missing={status.missing} />
          : <MediaErrorState message={status.message} onRetry={retry} retrying={reloading} />}
      </div>
    </div>
  )
}

/** The Expo screen's top filter + summary controls shown above unavailable/pending states. */
function StaticControls({
  uploadDisabled,
  onRefresh,
  refreshing = false,
}: {
  uploadDisabled: boolean
  onRefresh?: () => void
  refreshing?: boolean
}) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState<MediaFilter>('all')
  const filterLabels = MEDIA_FILTERS.map(key => t(`web.media.filters.${key}`))

  return (
    <div className={styles.column}>
      <div className={styles.filterRow}>
        <SegmentedControl
          className={styles.filter}
          size="lg"
          aria-label={t('web.media.filterLabel')}
          values={filterLabels}
          value={t(`web.media.filters.${filter}`)}
          onValueChange={(label) => {
            const next = MEDIA_FILTERS.find(key => t(`web.media.filters.${key}`) === label)
            if (next !== undefined) setFilter(next)
          }}
        />
      </div>
      <div className={styles.summaryRow}>
        <div className={styles.stat}>
          <Text size="lg" weight="bold" className={styles.statValue}>0</Text>
          <Text size="sm" tone="dim">{t('web.media.statFiles')}</Text>
        </div>
        <div className={styles.stat}>
          <Text size="lg" weight="bold" className={styles.statValue}>0 B</Text>
          <Text size="sm" tone="dim">{t('web.media.statTotalSize')}</Text>
        </div>
        <div className={styles.summaryActions}>
          <IconButton
            icon="refresh-cw"
            label={t('web.media.refresh')}
            preset="ghost"
            size="sm"
            onClick={onRefresh}
            disabled={onRefresh === undefined || refreshing}
          />
          <IconButton
            icon="upload"
            label={t('web.media.uploadMedia')}
            preset="default"
            size="sm"
            disabled={uploadDisabled}
          />
        </div>
      </div>
    </div>
  )
}
