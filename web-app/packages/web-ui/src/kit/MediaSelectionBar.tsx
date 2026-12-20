/**
 * The toolbar over a media grid: the Expo kit's `MediaSelectionBar`
 * (`packages/ui/src/components/MediaSelectionBar.tsx`). A select-all checkbox
 * (indeterminate while only some items are selected), a "3 selected" or "12
 * items" summary, a Clear button once anything is selected, and a destructive
 * Delete button that shows the count and a spinner while the delete runs. A
 * flat row with a hairline under it, not a panel. Presentational: pair it with
 * `useKeySelection`, and confirm the delete in your own dialog from `onDelete`.
 *
 *   <MediaSelectionBar
 *     selectedCount={selection.count}
 *     totalCount={keys.length}
 *     onToggleAll={selection.toggleAll}
 *     onClear={selection.clear}
 *     onDelete={confirmDelete}
 *     busy={isDeleting}
 *     deleting={isDeleting}
 *   />
 *
 * Put it in the same column as the grid. The page owns the side inset, so the
 * bar adds none.
 */
import type { CSSProperties } from 'react'

import { translateText } from '@/packages/ui/src/lib/i18n'

import { Button } from './Button'
import { Checkbox } from './Checkbox'
import { cx } from './cx'
import type { IconName } from './Icon'
import styles from './MediaSelectionBar.module.css'
import { Text } from './Text'

export interface MediaSelectionBarProps {
  /** How many items are selected. */
  selectedCount: number
  /** How many items are on screen to select. */
  totalCount: number
  /** The select-all checkbox changed: select everything, or clear when everything is selected. */
  onToggleAll: () => void
  /** The Clear button was pressed. Shown only while something is selected. */
  onClear: () => void
  /** The Delete button was pressed. It is disabled while nothing is selected. */
  onDelete: () => void
  /** An action is in flight: disables every control. @default false */
  busy?: boolean
  /** The delete is the action in flight: also shows the spinner on the Delete button. @default false */
  deleting?: boolean
  /** @default "Select all" */
  selectAllLabel?: string
  /** @default "Deselect all" */
  deselectAllLabel?: string
  /** @default count => `${count} selected` */
  selectedSummary?: (count: number) => string
  /** @default count => `${count} items` */
  totalSummary?: (count: number) => string
  /** @default "Clear" */
  clearLabel?: string
  /** Gets 0 while nothing is selected. @default count => count > 0 ? `Delete (${count})` : "Delete" */
  deleteLabel?: (count: number) => string
  /** @default "trash" */
  deleteIcon?: IconName
  className?: string
  style?: CSSProperties
}

const text = (key: string, fallback: string, values?: Record<string, string | number>) => translateText(key, fallback, values) ?? fallback

const defaultSelectedSummary = (count: number) => text('media.selection.selected', `${count} selected`, { count })
const defaultTotalSummary = (count: number) => text('media.selection.items', `${count} items`, { count })
const defaultDeleteLabel = (count: number) =>
  count > 0 ? text('media.selection.deleteCount', `Delete (${count})`, { count }) : text('media.selection.delete', 'Delete')

export function MediaSelectionBar({
  selectedCount,
  totalCount,
  onToggleAll,
  onClear,
  onDelete,
  busy = false,
  deleting = false,
  selectAllLabel = text('media.selection.selectAll', 'Select all'),
  deselectAllLabel = text('media.selection.deselectAll', 'Deselect all'),
  selectedSummary = defaultSelectedSummary,
  totalSummary = defaultTotalSummary,
  clearLabel = text('media.selection.clear', 'Clear'),
  deleteLabel = defaultDeleteLabel,
  deleteIcon = 'trash',
  className,
  style,
}: MediaSelectionBarProps) {
  const allSelected = totalCount > 0 && selectedCount >= totalCount
  const someSelected = selectedCount > 0 && !allSelected
  const hasSelection = selectedCount > 0

  return (
    <div className={cx(styles.bar, className)} style={style}>
      <Checkbox
        checked={someSelected ? 'indeterminate' : allSelected}
        onCheckedChange={onToggleAll}
        disabled={busy || totalCount === 0}
        label={allSelected ? deselectAllLabel : selectAllLabel}
      />
      <Text size="sm" tone="dim" className={styles.summary} aria-live="polite">
        {hasSelection ? selectedSummary(selectedCount) : totalSummary(totalCount)}
      </Text>
      <div className={styles.actions}>
        {hasSelection ? <Button preset="ghost" size="sm" onClick={onClear} disabled={busy}>{clearLabel}</Button> : null}
        <Button
          preset="destructive"
          size="sm"
          leftIcon={deleteIcon}
          onClick={onDelete}
          disabled={!hasSelection || busy}
          loading={deleting}
        >
          {deleteLabel(selectedCount)}
        </Button>
      </div>
    </div>
  )
}
