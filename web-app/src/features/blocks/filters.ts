// Copied from client/showcase/filters.ts: move to client/logic/ (issue #316).
import type { BlockCategory, BlockEntry } from '@/client/blocks/types'
import { BLOCKS } from '@/client/showcase/registry'

export const BLOCK_CATEGORIES: BlockCategory[] = [
  'marketing',
  'data',
  'social-proof',
  'auth',
  'content',
]

export const BLOCK_CATEGORY_LABELS: Record<BlockCategory, string> = {
  marketing: 'Marketing',
  data: 'Data',
  'social-proof': 'Social proof',
  auth: 'Auth',
  content: 'Content',
}

export const ALL_CATEGORIES = 'all' as const

export type CategoryFilter<T extends string> = T | typeof ALL_CATEGORIES

export function filterBlocks(
  category: CategoryFilter<BlockCategory>,
  entries: readonly BlockEntry[] = BLOCKS,
): BlockEntry[] {
  return category === ALL_CATEGORIES
    ? [...entries]
    : entries.filter(entry => entry.category === category)
}

export function countByCategory<C extends string>(
  entries: readonly { category?: C }[],
  keys: readonly C[],
): Record<C, number> {
  const counts = Object.fromEntries(keys.map(key => [key, 0])) as Record<C, number>
  for (const entry of entries) {
    if (entry.category && entry.category in counts) counts[entry.category] += 1
  }
  return counts
}

export function neighbours<T extends { id: string }>(
  id: string,
  entries: readonly T[],
): { previous?: T; next?: T } {
  const index = entries.findIndex(entry => entry.id === id)
  if (index < 0) return {}
  return { previous: entries[index - 1], next: entries[index + 1] }
}
