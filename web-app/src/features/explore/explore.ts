/**
 * Explore's data: what the web app has built, read from the shared showcase
 * registry (`client/showcase/registry.ts`) so the labels and icons are the
 * Expo app's. The web app lists only what it can open: the component gallery
 * and the demos with a web page. Blocks, screen templates, looks and labs are
 * not built for the web, so they are not listed.
 *
 * The search is a name filter over those two lists. The Expo app's search
 * (`searchRegistries` in `client/showcase/filters.ts`) also covers blocks,
 * templates and looks, and its module loads the looks, which import React
 * Native, so it is not reused here.
 */
import { DEMOS } from '@/client/showcase/registry'

import { GALLERY, type GalleryComponent } from '~/features/gallery/components'
import { isIconName, type IconName } from '~/kit'

/**
 * The registry's demos that have a web page, and where each one lives here:
 * the Expo web build's URL for the same screen. Not here, because the web app
 * has no page for them yet: `media-lab` and `auth` (Profile signs in, but it
 * is a tab, not the auth demo's state and provider panels).
 */
const WEB_ROUTES = {
  'form-validation': '/form-demo',
  'server-alpha': '/server-alpha',
  'tasks': '/tasks',
  'developer': '/developer',
  'onboarding': '/onboarding',
} as const

export type DemoRoute = (typeof WEB_ROUTES)[keyof typeof WEB_ROUTES]

export interface WebDemo {
  /** The registry's id. */
  id: string
  /** The registry's label, in English. */
  label: string
  icon: IconName | undefined
  to: DemoRoute
}

const ROUTES: Readonly<Record<string, DemoRoute | undefined>> = WEB_ROUTES

/** In the registry's order. */
export const WEB_DEMOS: readonly WebDemo[] = DEMOS.flatMap((entry) => {
  const to = ROUTES[entry.id]
  if (to === undefined) return []
  return [{ id: entry.id, label: entry.label, icon: isIconName(entry.icon) ? entry.icon : undefined, to }]
})

export const COMPONENT_COUNT = GALLERY.length
export const BUILT_COMPONENT_COUNT = GALLERY.filter(component => component.Demo !== undefined).length

export interface ExploreSearch {
  q?: string
}

/** The URL's search params: `?q=` is the query, and a blank one is dropped. */
export function validateExploreSearch(search: Record<string, unknown>): ExploreSearch {
  const raw = search.q
  // The router parses `?q=12` as a number.
  const q = typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : ''
  return q.trim() === '' ? {} : { q }
}

export interface ExploreHits {
  components: readonly GalleryComponent[]
  demos: readonly WebDemo[]
}

/**
 * The components and demos whose name holds the query, ignoring case.
 * `demoLabel` is the label as shown (translated), matched as well as the
 * registry's own.
 */
export function searchExplore(query: string, demoLabel: (demo: WebDemo) => string): ExploreHits {
  const needle = query.trim().toLowerCase()
  const matches = (...names: string[]) => names.some(name => name.toLowerCase().includes(needle))
  return {
    components: GALLERY.filter(component => matches(component.name, component.id)),
    demos: WEB_DEMOS.filter(demo => matches(demo.label, demoLabel(demo))),
  }
}
