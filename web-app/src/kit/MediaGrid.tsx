/**
 * A grid of square tiles that fills the width: the Expo kit's `MediaGrid`
 * (`packages/ui/src/components/MediaGrid.tsx`) as a CSS grid. As many columns
 * as fit `minTileWidth` (two on a phone, never fewer than `minColumns`), tiles
 * sized to the column, the grid capped at `maxWidth` and centered.
 *
 *   <MediaGrid
 *     data={photos}
 *     keyExtractor={photo => photo.key}
 *     renderTile={({ item }) => <MediaTile id={item.key} kind="image" source={{ uri: item.url }} title={item.name} />}
 *   />
 *
 * Pure CSS, with no measurement: the server's HTML already has its columns, and
 * a resize reflows without a render. The page owns the side inset (`Page`),
 * so the grid adds none. Generic over the item type; pair it with `MediaTile`,
 * which fills its cell when it has no `size`.
 */
import type { CSSProperties, HTMLAttributes, ReactElement, ReactNode } from 'react'

import { cx } from './cx'
import styles from './MediaGrid.module.css'

/** Defaults, the Expo kit's `MEDIA_GRID_DEFAULTS` less the inset the page owns here. */
export const MEDIA_GRID_DEFAULTS = {
  minTileWidth: 160,
  gap: 8,
  rowGap: 16,
  minColumns: 2,
  maxWidth: 960,
} as const

/** What `renderTile` receives. The tile fills its cell, so there is no `size`. */
export interface MediaGridTileInfo<T> {
  item: T
  index: number
}

export interface MediaGridProps<T> extends Omit<HTMLAttributes<HTMLUListElement>, 'children'> {
  /** The items, one tile each. */
  data: readonly T[]
  /** A stable, unique key per item. */
  keyExtractor: (item: T, index: number) => string
  /** Draws one tile, usually a `MediaTile`. */
  renderTile: (info: MediaGridTileInfo<T>) => ReactElement | null
  /** Narrowest a tile may get before a column is dropped, in px. @default 160 */
  minTileWidth?: number
  /** Space between tiles across a row. @default 8 */
  gap?: number
  /** Space between rows, which leaves room for a tile's title lines. @default 16 */
  rowGap?: number
  /** Fewest columns, however narrow the grid. @default 2 */
  minColumns?: number
  /** Widest the grid grows; wider containers center it. @default 960 */
  maxWidth?: number
  /** Drawn in place of the grid when `data` is empty (the Expo kit's `ListEmptyComponent`). */
  empty?: ReactNode
}

export function MediaGrid<T>({
  data,
  keyExtractor,
  renderTile,
  minTileWidth = MEDIA_GRID_DEFAULTS.minTileWidth,
  gap = MEDIA_GRID_DEFAULTS.gap,
  rowGap = MEDIA_GRID_DEFAULTS.rowGap,
  minColumns = MEDIA_GRID_DEFAULTS.minColumns,
  maxWidth = MEDIA_GRID_DEFAULTS.maxWidth,
  empty,
  className,
  style,
  ...rest
}: MediaGridProps<T>) {
  if (data.length === 0 && empty !== undefined) return <>{empty}</>

  const layout = {
    '--media-grid-min-tile': `${minTileWidth}px`,
    '--media-grid-gap': `${gap}px`,
    '--media-grid-row-gap': `${rowGap}px`,
    '--media-grid-min-columns': Math.max(1, Math.floor(minColumns)),
    'maxWidth': maxWidth,
  } as CSSProperties

  return (
    <ul role="list" {...rest} className={cx(styles.grid, className)} style={{ ...layout, ...style }}>
      {data.map((item, index) => (
        <li key={keyExtractor(item, index)} className={styles.cell}>
          {renderTile({ item, index })}
        </li>
      ))}
    </ul>
  )
}
