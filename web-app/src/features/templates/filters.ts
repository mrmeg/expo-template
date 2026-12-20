// Copied from client/showcase/filters.ts: move to client/logic/ (issue #316).
import { SCREEN_TEMPLATES } from '@/client/showcase/registry'
import type { ScreenTemplateCategory, ScreenTemplateEntry } from '@/client/templates/types'

export const ALL_CATEGORIES = 'all' as const

export type CategoryFilter<T extends string> = T | typeof ALL_CATEGORIES

export const TEMPLATE_CATEGORIES: ScreenTemplateCategory[] = [
  'marketing',
  'data',
  'content',
  'forms-auth',
  'states',
]

export const TEMPLATE_CATEGORY_LABELS: Record<ScreenTemplateCategory, string> = {
  'marketing': 'Marketing',
  'data': 'Data',
  'content': 'Content',
  'forms-auth': 'Forms & auth',
  'states': 'States',
}

export function filterTemplates(
  category: CategoryFilter<ScreenTemplateCategory>,
  entries: ScreenTemplateEntry[] = SCREEN_TEMPLATES,
): ScreenTemplateEntry[] {
  return category === ALL_CATEGORIES
    ? [...entries]
    : entries.filter(entry => entry.category === category)
}

export function countByCategory<C extends string>(
  entries: { category?: C }[],
  keys: readonly C[],
): Record<C, number> {
  const counts = Object.fromEntries(keys.map(key => [key, 0])) as Record<C, number>
  for (const entry of entries) {
    if (entry.category && entry.category in counts) counts[entry.category] += 1
  }
  return counts
}

/** Converts an Expo Router route like `/(main)/(demos)/screen-settings` to `/screen-settings`. */
export function templateWebPath(expoRoute: string): string {
  return expoRoute.replace(/^\/\(main\)\/\(demos\)/, '') || '/'
}
