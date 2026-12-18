/**
 * One square tile of a media grid: the Expo kit's `MediaTile`
 * (`packages/ui/src/components/MediaTile.tsx`). A picture (or a video's
 * poster, or an icon when there is none), an optional play button, selection
 * ring, checkbox chip and delete chip drawn over it, and one title and one
 * subtitle line under it. Presentational: it holds no state, and every callback
 * gets the tile's `id`.
 *
 *   <MediaTile
 *     id={photo.key}
 *     kind="image"
 *     source={{ uri: photo.url, cacheKey: photo.key }}
 *     title={photo.name}
 *     subtitle="1.2 MB"
 *     selected={selection.isSelected(photo.key)}
 *     onPress={openViewer}
 *     onToggleSelect={selection.toggle}
 *     onDelete={confirmDelete}
 *   />
 *
 * Without `size` the tile fills its grid cell's width (in `MediaGrid`, or any
 * grid); with it the square is that many px. An image or file tile's press
 * target covers the picture; a video's is the whole tile, drawn as a play disc
 * on a light wash. The checkbox and delete chips sit in 44px corner targets.
 *
 * It is memoized and compares `source` by its fields, so only tiles whose props
 * changed redraw when the selection changes. Pass stable callbacks
 * (`useCallback`, or `useKeySelection`'s).
 */
import { memo, useId, type CSSProperties } from 'react'

import { translateText } from '@/packages/ui/src/lib/i18n'

import { Checkbox } from './Checkbox'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { Image } from './Image'
import chrome from './mediaChrome.module.css'
import styles from './MediaTile.module.css'
import { Text } from './Text'

/** What a tile stands for. It picks the press behavior and the icon shown when there is no picture. */
export type MediaTileKind = 'image' | 'video' | 'file'

/** A picture for the tile: an image's own URL, or a video's poster. */
export interface MediaTileSource {
  uri: string
  /** Identity when `uri` changes between renders for the same picture (signed URLs re-sign on every fetch). */
  cacheKey?: string
}

/** Builds an accessible label from the tile's name, so each language can order the words its own way. */
export type MediaTileLabel = (name: string) => string

export interface MediaTileProps {
  /** Passed back to every callback. */
  id: string
  kind: MediaTileKind
  /** The picture, or a video's poster. Without it the tile draws `fallbackIcon` on the muted surface. */
  source?: MediaTileSource | string
  /** Edge of the square, in px. Leave it out to fill the cell's width. */
  size?: number
  /** One line under the tile, medium weight. */
  title?: string
  /** One muted line under `title`. */
  subtitle?: string
  /** Draws the selection ring over the picture. The ring does not resize it. @default false */
  selected?: boolean
  /** Images and files: the tile was pressed. Videos: the play button was pressed. Without it the tile is not interactive. */
  onPress?: (id: string) => void
  /** Renders the checkbox chip, top left, only when set. */
  onToggleSelect?: (id: string) => void
  /** Renders the delete chip, top right, only when set. */
  onDelete?: (id: string) => void
  /** Disables the tile's controls, for example while a delete is in flight. @default false */
  disabled?: boolean
  /** The name the labels below use. Defaults to `title`, then to the kind. */
  accessibilityLabel?: string
  /** @default name => `Open ${name}` */
  openLabel?: MediaTileLabel
  /** @default name => `Play ${name}` */
  playLabel?: MediaTileLabel
  /** @default name => `Select ${name}` */
  selectLabel?: MediaTileLabel
  /** @default name => `Delete ${name}` */
  deleteLabel?: MediaTileLabel
  /** @default "trash" */
  deleteIcon?: IconName
  /** Drawn when there is no `source`. Defaults to `play` for a video and `image-off` otherwise. */
  fallbackIcon?: IconName
  className?: string
  style?: CSSProperties
}

const defaultOpenLabel: MediaTileLabel = name => translateText('media.tile.open', `Open ${name}`, { name }) ?? `Open ${name}`
const defaultPlayLabel: MediaTileLabel = name => translateText('media.tile.play', `Play ${name}`, { name }) ?? `Play ${name}`
const defaultSelectLabel: MediaTileLabel = name => translateText('media.tile.select', `Select ${name}`, { name }) ?? `Select ${name}`
const defaultDeleteLabel: MediaTileLabel = name => translateText('media.tile.delete', `Delete ${name}`, { name }) ?? `Delete ${name}`

function sourceOf(source: MediaTileProps['source']): MediaTileSource | undefined {
  if (source === undefined || source === '') return undefined
  return typeof source === 'string' ? { uri: source } : source
}

function sourceKey(source: MediaTileProps['source']): string | undefined {
  const resolved = sourceOf(source)
  return resolved === undefined ? undefined : `${resolved.uri}#${resolved.cacheKey ?? ''}`
}

/** `source` is usually an inline object, new every render, so it compares by its fields; the rest by identity. */
function areTilePropsEqual(previous: MediaTileProps, next: MediaTileProps): boolean {
  const { source: previousSource, ...previousRest } = previous
  const { source: nextSource, ...nextRest } = next
  if (sourceKey(previousSource) !== sourceKey(nextSource)) return false
  const keys = new Set([...Object.keys(previousRest), ...Object.keys(nextRest)]) as Set<keyof typeof previousRest>
  for (const key of keys) if (!Object.is(previousRest[key], nextRest[key])) return false
  return true
}

function MediaTileView({
  id,
  kind,
  source,
  size,
  title,
  subtitle,
  selected = false,
  onPress,
  onToggleSelect,
  onDelete,
  disabled = false,
  accessibilityLabel,
  openLabel = defaultOpenLabel,
  playLabel = defaultPlayLabel,
  selectLabel = defaultSelectLabel,
  deleteLabel = defaultDeleteLabel,
  deleteIcon = 'trash',
  fallbackIcon,
  className,
  style,
}: MediaTileProps) {
  const checkboxId = useId()
  const name = accessibilityLabel ?? title ?? kind
  const isVideo = kind === 'video'
  const picture = sourceOf(source)
  const square: CSSProperties | undefined = size === undefined ? undefined : { width: size, height: size }

  return (
    <div
      className={cx(styles.tile, onToggleSelect !== undefined && onDelete !== undefined && styles.bothChips, className)}
      style={{ ...(size === undefined ? null : { width: size }), ...style }}
    >
      <div className={cx(styles.thumbnail, size === undefined && styles.fluid)} style={square}>
        {picture === undefined
          ? (
              <div className={styles.fallback}>
                <Icon
                  name={fallbackIcon ?? (isVideo ? 'play' : 'image-off')}
                  size={32}
                  className={isVideo ? styles.fallbackVideo : styles.fallbackIcon}
                />
              </div>
            )
          : (
              <Image
                source={picture}
                // A press target names the picture; without one the picture names itself.
                alt={onPress === undefined ? name : ''}
                fit="cover"
                radius="sm"
                className={styles.picture}
              />
            )}

        {onPress !== undefined && !isVideo
          ? (
              <button
                type="button"
                className={styles.open}
                disabled={disabled}
                aria-label={openLabel(name)}
                onClick={() => onPress(id)}
              />
            )
          : null}

        {/* The whole tile is a video's target; the disc is its look. */}
        {onPress !== undefined && isVideo
          ? (
              <button
                type="button"
                className={cx(chrome.chrome, styles.playOverlay)}
                disabled={disabled}
                aria-label={playLabel(name)}
                onClick={() => onPress(id)}
              >
                <span className={styles.playDisc}>
                  <Icon name="play" size={20} />
                </span>
              </button>
            )
          : null}

        {/* Drawn over the picture so selecting does not resize it. */}
        {selected ? <span className={styles.ring} aria-hidden /> : null}

        {onToggleSelect !== undefined
          ? (
              <>
                {/* Widens the checkbox's press target to the corner square. The checkbox is the control the keyboard and screen readers reach. */}
                <label htmlFor={checkboxId} className={cx(styles.chipTarget, styles.chipTargetStart)} aria-hidden />
                <span className={cx(chrome.chrome, styles.chip, styles.chipStart)}>
                  <Checkbox
                    id={checkboxId}
                    checked={selected}
                    disabled={disabled}
                    aria-label={selectLabel(name)}
                    onCheckedChange={() => onToggleSelect(id)}
                  />
                </span>
              </>
            )
          : null}

        {onDelete !== undefined
          ? (
              <button
                type="button"
                className={cx(chrome.chrome, styles.chipTarget, styles.chipTargetEnd, styles.deleteTarget)}
                disabled={disabled}
                aria-label={deleteLabel(name)}
                onClick={() => onDelete(id)}
              >
                {/* White on the dark scrim reads on any photo; red on it does not. */}
                <span className={styles.chip}>
                  <Icon name={deleteIcon} size={16} />
                </span>
              </button>
            )
          : null}
      </div>

      {title === undefined || title === '' ? null : <Text size="base" weight="medium" truncate className={styles.title}>{title}</Text>}
      {subtitle === undefined || subtitle === '' ? null : <Text size="sm" tone="dim" truncate>{subtitle}</Text>}
    </div>
  )
}

export const MediaTile = memo(MediaTileView, areTilePropsEqual)
