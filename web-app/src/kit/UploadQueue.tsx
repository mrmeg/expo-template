/**
 * The uploads in progress, as a flat list: the Expo kit's `UploadQueue`
 * (`packages/ui/src/components/UploadQueue.tsx`). One `Item` row per entry in
 * an `ItemGroup`, with a small preview (or a kind icon), the file name, a
 * status line, and a progress bar while it processes or uploads. The bar is
 * determinate when the entry's `progress` (0 to 1) is a number and
 * indeterminate otherwise. Failed rows can offer retry, and rows that are not
 * mid-flight can offer remove; both buttons exist only when their handler does.
 *
 *   <UploadQueue
 *     title="Uploads"
 *     entries={queue.items}
 *     onRetry={queue.retry}
 *     onRemove={queue.remove}
 *     onClearFinished={queue.clearFinished}
 *   />
 *
 * A row that moves to done or failed is announced once through a polite live
 * region; progress ticks and the first render are not. Presentational: the
 * media package's queue items satisfy `UploadQueueEntry` as they are.
 */
import { Progress } from 'radix-ui'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { translateText } from '@/packages/ui/src/lib/i18n'

import { Button } from './Button'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { IconButton } from './IconButton'
import { Image } from './Image'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from './Item'
import { Text } from './Text'
import styles from './UploadQueue.module.css'

/** Where an upload is in its life. `processing` is on-device work before the bytes go out. */
export type UploadQueueStatus = 'queued' | 'processing' | 'uploading' | 'done' | 'failed'

export interface UploadQueueEntry {
  /** Unique and stable; passed back to `onRetry` and `onRemove`. */
  id: string
  fileName: string
  kind: 'image' | 'video'
  status: UploadQueueStatus
  /** A local thumbnail to show beside the name. */
  previewUri?: string
  /** 0 to 1 when known (video conversion, for example). Without it the bar is indeterminate. */
  progress?: number
  /** Processing sub-phase: `"decoding-heic"`, `"compressing"`, `"converting-video"`, and so on. */
  phase?: string
  /** Why a `failed` entry failed. Shown as its status text. */
  errorMessage?: string
}

export type UploadQueueLabel = (fileName: string) => string

export interface UploadQueueProps {
  /** The uploads, in the order to show them. Renders nothing when empty. */
  entries: readonly UploadQueueEntry[]
  /** Renders a retry button on failed rows, only when set. */
  onRetry?: (id: string) => void
  /** Renders a remove button on queued, failed and done rows, only when set. */
  onRemove?: (id: string) => void
  /** Section header text, an eyebrow heading. */
  title?: string
  /** Header action, shown only when set and at least one entry is done or failed. */
  onClearFinished?: () => void
  /** The text under a file name. @default uploadQueueStatusLabel */
  statusLabel?: (entry: UploadQueueEntry) => string
  /** @default fileName => `Retry ${fileName}` */
  retryLabel?: UploadQueueLabel
  /** @default fileName => `Remove ${fileName}` */
  removeLabel?: UploadQueueLabel
  /** @default "Clear finished" */
  clearFinishedLabel?: string
  /** Most rows to draw. The rest are summed up in a footer line. Unset draws every entry. */
  maxVisible?: number
  /** @default count => `${count} more` */
  moreLabel?: (count: number) => string
  /** Glyph beside a name that has no `previewUri`. Defaults: `image-off` for an image, `play` for a video. */
  kindIcons?: Partial<Record<UploadQueueEntry['kind'], IconName>>
  className?: string
  style?: CSSProperties
}

const t = (key: string, fallback: string, options?: object) => translateText(key, fallback, options) ?? fallback

function progressPercent(progress: number | undefined): number | undefined {
  if (typeof progress !== 'number' || !Number.isFinite(progress)) return undefined
  return Math.round(Math.min(1, Math.max(0, progress)) * 100)
}

/** "Waiting", "Optimizing…", "Converting 42%", "Uploading…", "Uploaded", the entry's `errorMessage` or "Failed". */
export function uploadQueueStatusLabel(entry: UploadQueueEntry): string {
  switch (entry.status) {
    case 'queued':
      return t('media.queue.waiting', 'Waiting')
    case 'processing': {
      if (entry.phase === 'converting-video') {
        const percent = progressPercent(entry.progress)
        return percent === undefined
          ? t('media.queue.converting', 'Converting…')
          : t('media.queue.convertingPercent', `Converting ${percent}%`, { percent })
      }
      return t('media.queue.optimizing', 'Optimizing…')
    }
    case 'uploading':
      return t('media.queue.uploading', 'Uploading…')
    case 'done':
      return t('media.queue.done', 'Uploaded')
    case 'failed':
      return entry.errorMessage !== undefined && entry.errorMessage !== '' ? entry.errorMessage : t('media.queue.failed', 'Failed')
  }
}

const defaultRetryLabel: UploadQueueLabel = fileName => t('media.queue.retryTitle', `Retry ${fileName}`, { name: fileName })
const defaultRemoveLabel: UploadQueueLabel = fileName => t('media.queue.removeTitle', `Remove ${fileName}`, { name: fileName })
const defaultMoreLabel = (count: number) => t('media.queue.more', `${count} more`, { count })

const DEFAULT_KIND_ICONS: Record<UploadQueueEntry['kind'], IconName> = { image: 'image-off', video: 'play' }

interface RowProps {
  entry: UploadQueueEntry
  statusText: string
  retryLabel: UploadQueueLabel
  removeLabel: UploadQueueLabel
  kindIcons: UploadQueueProps['kindIcons']
  onRetry: UploadQueueProps['onRetry']
  onRemove: UploadQueueProps['onRemove']
}

function UploadQueueRow({ entry, statusText, retryLabel, removeLabel, kindIcons, onRetry, onRemove }: RowProps) {
  const { id, fileName, kind, status, previewUri, progress } = entry
  const active = status === 'processing' || status === 'uploading'
  const percent = progressPercent(progress)
  const canRetry = status === 'failed' && onRetry !== undefined
  const canRemove = !active && onRemove !== undefined

  return (
    <Item>
      <ItemMedia className={styles.preview}>
        {previewUri === undefined || previewUri === ''
          ? <Icon name={kindIcons?.[kind] ?? DEFAULT_KIND_ICONS[kind]} size={20} />
          : <Image source={previewUri} alt="" fit="cover" radius="sm" className={styles.previewImage} />}
      </ItemMedia>
      <ItemContent>
        <ItemTitle className={styles.fileName}>{fileName}</ItemTitle>
        {/* No line cap: a failure says what went wrong, and it has to be read whole. */}
        <ItemDescription className={status === 'failed' ? styles.failed : undefined}>{statusText}</ItemDescription>
        {active
          ? (
              <Progress.Root className={styles.bar} value={percent ?? null} max={100} aria-label={`${fileName}, ${statusText}`}>
                <Progress.Indicator
                  className={cx(styles.indicator, percent === undefined && styles.indeterminate)}
                  style={percent === undefined ? undefined : { transform: `translateX(-${100 - percent}%)` }}
                />
              </Progress.Root>
            )
          : null}
      </ItemContent>
      {canRetry || canRemove
        ? (
            <ItemActions className={styles.actions}>
              {canRetry ? <IconButton icon="rotate-ccw" size="sm" label={retryLabel(fileName)} onClick={() => onRetry?.(id)} /> : null}
              {canRemove ? <IconButton icon="x" size="sm" label={removeLabel(fileName)} onClick={() => onRemove?.(id)} /> : null}
            </ItemActions>
          )
        : null}
    </Item>
  )
}

export function UploadQueue({
  entries,
  onRetry,
  onRemove,
  title,
  onClearFinished,
  statusLabel = uploadQueueStatusLabel,
  retryLabel = defaultRetryLabel,
  removeLabel = defaultRemoveLabel,
  clearFinishedLabel,
  maxVisible,
  moreLabel = defaultMoreLabel,
  kindIcons,
  className,
  style,
}: UploadQueueProps) {
  // Announce a row once when it moves to done or failed; the first render and progress ticks are not news.
  const statuses = useRef<Map<string, UploadQueueStatus> | null>(null)
  const [announcement, setAnnouncement] = useState('')
  useEffect(() => {
    const previous = statuses.current
    const next = new Map(entries.map(entry => [entry.id, entry.status]))
    statuses.current = next
    if (previous === null) return
    const finished = entries.filter((entry) => {
      const before = previous.get(entry.id)
      return before !== undefined && before !== entry.status && (entry.status === 'done' || entry.status === 'failed')
    })
    if (finished.length > 0) setAnnouncement(finished.map(entry => `${entry.fileName}, ${statusLabel(entry)}`).join('. '))
  }, [entries, statusLabel])

  const live = <p className="visually-hidden" aria-live="polite">{announcement}</p>
  if (entries.length === 0) return live

  const hasFinished = entries.some(entry => entry.status === 'done' || entry.status === 'failed')
  const showClear = onClearFinished !== undefined && hasFinished
  const limit = maxVisible === undefined ? entries.length : Math.max(0, Math.floor(maxVisible))
  const visible = entries.length > limit ? entries.slice(0, limit) : entries
  const hidden = entries.length - visible.length

  return (
    <div className={cx(styles.queue, className)} style={style}>
      {title !== undefined || showClear
        ? (
            <div className={styles.header}>
              <div className={styles.headerTitle}>
                {title === undefined ? null : <Text as="h2" semantic="eyebrow">{title}</Text>}
              </div>
              {showClear
                ? (
                    <Button preset="ghost" size="sm" onClick={onClearFinished}>
                      {clearFinishedLabel ?? t('media.queue.clearFinished', 'Clear finished')}
                    </Button>
                  )
                : null}
            </div>
          )
        : null}
      <ItemGroup footer={hidden > 0 ? moreLabel(hidden) : undefined}>
        {visible.map(entry => (
          <UploadQueueRow
            key={entry.id}
            entry={entry}
            statusText={statusLabel(entry)}
            retryLabel={retryLabel}
            removeLabel={removeLabel}
            kindIcons={kindIcons}
            onRetry={onRetry}
            onRemove={onRemove}
          />
        ))}
      </ItemGroup>
      {live}
    </div>
  )
}
