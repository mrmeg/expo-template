/**
 * The Media page's states other than the library itself, in the Expo
 * screen's words: not configured, signed out, access denied, an error with a
 * way out, loading and empty. `MediaPage` draws the ones the loader decides,
 * `MediaLibrary` the ones its list queries answer.
 */
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Button, EmptyState, Skeleton } from '~/kit'
import { MediaGrid } from '~/kit/MediaGrid'

import styles from './MediaPage.module.css'

/** Placeholder tiles: three rows at every column count the grid reaches in the page's column (2 to 6). */
const SKELETON_TILES = Array.from({ length: 18 }, (_, index) => index)

/**
 * The grid fills the page's `wide` column (1080px). The Expo screen caps its
 * grid at 960; the page column is the cap here, so the header rows and the
 * grid share both edges.
 */
export const MEDIA_GRID_MAX_WIDTH = 1080

export function MediaDisabledState({ missing }: { missing: readonly string[] | undefined }) {
  const { t } = useTranslation()
  return (
    <div data-testid="media-disabled">
      <EmptyState
        icon="cloud-off"
        title={t('web.media.notConfiguredTitle')}
        description={t('web.media.notConfiguredDescription')}
        action={missing !== undefined && missing.length > 0
          ? <code className={styles.missing}>{t('web.media.missing', { names: missing.join(', ') })}</code>
          : undefined}
      />
    </div>
  )
}

export function MediaSignedOutState() {
  const { t } = useTranslation()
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
}

interface RetryProps {
  message: string
  onRetry: () => void
  retrying: boolean
}

function RetryButton({ onRetry, retrying }: Omit<RetryProps, 'message'>) {
  const { t } = useTranslation()
  return (
    <Button preset="outline" onClick={onRetry} loading={retrying}>
      {t('web.media.retry')}
    </Button>
  )
}

export function MediaDeniedState({ message, onRetry, retrying }: RetryProps) {
  const { t } = useTranslation()
  return (
    <div data-testid="media-auth-required">
      <EmptyState icon="lock" title={t('web.media.deniedTitle')} description={message} action={<RetryButton onRetry={onRetry} retrying={retrying} />} />
    </div>
  )
}

export function MediaErrorState({ message, onRetry, retrying }: RetryProps) {
  const { t } = useTranslation()
  return (
    <div data-testid="media-error">
      <EmptyState
        tone="error"
        icon="triangle-exclamation-point"
        title={t('web.media.errorTitle')}
        description={message || t('web.media.errorDescription')}
        action={<RetryButton onRetry={onRetry} retrying={retrying} />}
      />
    </div>
  )
}

export function MediaEmptyState({ onUpload, disabled }: { onUpload: () => void; disabled: boolean }) {
  const { t } = useTranslation()
  return (
    <div data-testid="media-empty">
      <EmptyState
        icon="folder"
        title={t('web.media.emptyTitle')}
        description={t('web.media.emptyDescription')}
        action={<Button leftIcon="upload" onClick={onUpload} disabled={disabled}>{t('web.media.uploadMedia')}</Button>}
      />
    </div>
  )
}

/**
 * Placeholder tiles in the grid the files will fill: the same columns, gap and
 * width the library's `MediaGrid` uses, three rows of them, so nothing moves
 * sideways when they come.
 */
export function MediaSkeleton() {
  const { t } = useTranslation()
  return (
    <div className={styles.skeleton} role="status" aria-busy="true" data-testid="media-loading">
      <span className="visually-hidden">{t('web.media.loading')}</span>
      <MediaGrid
        aria-hidden
        data={SKELETON_TILES}
        keyExtractor={index => String(index)}
        renderTile={() => <Skeleton height="auto" className={styles.skeletonTile} />}
        maxWidth={MEDIA_GRID_MAX_WIDTH}
      />
    </div>
  )
}
