/**
 * Explore's URL search validation and registry helpers.
 *
 * The full cross-registry search (components, blocks, templates, looks, and
 * tools) lives in `filters.ts`, matching Expo's `client/showcase/filters.ts`.
 */
export interface ExploreSearch {
  q?: string
}

/** The URL's search params: `?q=` is the query, and a blank one is dropped. */
export function validateExploreSearch(search: Record<string, unknown>): ExploreSearch {
  const raw = search.q
  const q = typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : ''
  return q.trim() === '' ? {} : { q }
}
