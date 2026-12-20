/**
 * Horizontal category filter chips & wrapping playground option chips,
 * ported from `client/showcase/GalleryChips.tsx`.
 */
import { ALL_CATEGORIES, type CategoryFilter } from '@/client/logic/showcase/filters'
import { cx } from '@mrmeg/web-ui'

import styles from './GalleryChips.module.css'

export interface GalleryChip<C extends string> {
  value: CategoryFilter<C>
  label: string
  count?: number
}

interface GalleryChipsProps<C extends string> {
  chips: GalleryChip<C>[]
  selected: CategoryFilter<C>
  onSelect: (value: CategoryFilter<C>) => void
  label: string
  wrap?: boolean
  testID?: string
}

export function GalleryChips<C extends string>({
  chips,
  selected,
  onSelect,
  label,
  wrap = false,
  testID,
}: GalleryChipsProps<C>) {
  return (
    <div
      role={wrap ? 'radiogroup' : 'tablist'}
      aria-label={label}
      data-testid={testID}
      className={wrap ? styles.wrap : styles.row}
    >
      {chips.map((chip) => {
        const active = chip.value === selected
        return (
          <button
            key={chip.value}
            type="button"
            role={wrap ? 'radio' : 'tab'}
            aria-checked={wrap ? active : undefined}
            aria-selected={wrap ? undefined : active}
            data-testid={testID !== undefined ? `${testID}-${chip.value}` : undefined}
            onClick={() => onSelect(chip.value)}
            className={styles.target}
          >
            <span className={cx(styles.chip, active ? styles.chipActive : styles.chipInactive)}>
              <span>{chip.label}</span>
              {chip.count !== undefined && (
                <span className={cx(styles.count, active ? styles.countActive : styles.countInactive)}>
                  {chip.count}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function buildCategoryChips<C extends string>(
  categories: readonly C[],
  labels: Record<C, string>,
  counts: Record<C, number>,
  allLabel: string,
  allCount?: number,
): GalleryChip<C>[] {
  return [
    { value: ALL_CATEGORIES, label: allLabel, count: allCount },
    ...categories
      .filter(category => counts[category] > 0)
      .map(category => ({
        value: category,
        label: labels[category],
        count: counts[category],
      })),
  ]
}
