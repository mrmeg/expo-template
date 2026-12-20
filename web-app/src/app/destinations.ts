/**
 * Navigation destinations and web stack header policy, ported from Expo's
 * `client/features/navigation/navDestinations.ts`,
 * `client/features/navigation/mainStackScreens.tsx`, and
 * `client/features/navigation/WebMainLayout.tsx`.
 */
import { WEB_SHOWCASE_ROUTES as SHOWCASE_ROUTES } from '@/client/logic/showcase/filters'
import { getDemoLook } from '@/client/showcase/lookReference'
import { DEMO_LOOKS } from '@/client/showcase/looks'
import { BLOCKS, COMPONENTS, SCREEN_TEMPLATES } from '@/client/showcase/registry'
import type { IconName } from '@mrmeg/web-ui'

export interface Destination {
  to: '/' | '/media' | '/profile' | '/settings'
  /** A key under `web.nav` in the translations. */
  label: 'explore' | 'media' | 'profile' | 'settings'
  icon: IconName
}

export const DESTINATIONS: readonly Destination[] = [
  { to: '/', label: 'explore', icon: 'compass' },
  { to: '/media', label: 'media', icon: 'image' },
  { to: '/profile', label: 'profile', icon: 'user' },
  { to: '/settings', label: 'settings', icon: 'settings' },
]

export interface LibraryDestination {
  id: 'overview' | 'components' | 'blocks' | 'templates' | 'looks'
  to: string
  /** A key under `web.nav` in the translations. */
  labelKey: 'overview' | 'components' | 'blocks' | 'templates' | 'looks'
  count?: number
  testID: string
}

export const LIBRARY_DESTINATIONS: readonly LibraryDestination[] = [
  { id: 'overview', to: '/', labelKey: 'overview', testID: 'drawer-nav-overview' },
  { id: 'components', to: SHOWCASE_ROUTES.components, labelKey: 'components', count: COMPONENTS.length, testID: 'drawer-nav-components' },
  { id: 'blocks', to: SHOWCASE_ROUTES.blocks, labelKey: 'blocks', count: BLOCKS.length, testID: 'drawer-nav-blocks' },
  { id: 'templates', to: SHOWCASE_ROUTES.templates, labelKey: 'templates', count: SCREEN_TEMPLATES.length, testID: 'drawer-nav-templates' },
  { id: 'looks', to: SHOWCASE_ROUTES.looks, labelKey: 'looks', count: DEMO_LOOKS.length, testID: 'drawer-nav-looks' },
]

export const APP_DESTINATIONS: readonly Destination[] = DESTINATIONS.filter(d => d.to !== '/')

/** Paths that sit outside a destination's own URL but belong to it. */
const ALSO_UNDER: readonly { prefix: string; to: Destination['to'] }[] = [
  { prefix: '/billing', to: '/profile' },
]

/** The destination a path belongs to. Everything outside the other three is under Explore. */
export function destinationFor(pathname: string): Destination {
  const under = (prefix: string): boolean => pathname === prefix || pathname.startsWith(`${prefix}/`)
  const also = ALSO_UNDER.find(entry => under(entry.prefix))
  const match = DESTINATIONS.find(destination => (also !== undefined ? destination.to === also.to : destination.to !== '/' && under(destination.to)))
  return match ?? (DESTINATIONS[0] as Destination)
}

// ---------------------------------------------------------------------------
// Web stack header policy (`WebMainLayout.tsx` + `mainStackScreens.tsx`)
// ---------------------------------------------------------------------------

/** Screens always rendered without a stack header on web. */
export const WEB_SHELL_ALWAYS_HEADERLESS = new Set<string>([
  '/',
  '/media',
  '/profile',
  '/settings',
  '/onboarding',
  '/detail-hero',
  '/screen-welcome',
  '/looks/material-lab',
])

/** Gallery index routes: headerless beside the wide rail, titled on narrow viewports. */
export const WEB_SHELL_RAIL_HEADERLESS = new Set<string>([
  '/components',
  '/blocks',
  '/templates',
  '/looks',
])

const STATIC_STACK_TITLES: Record<string, string> = {
  '/components': 'Components',
  '/blocks': 'Blocks',
  '/templates': 'Screen templates',
  '/looks': 'Looks',
  '/looks/themed-showcase': 'Themed showcase',
  '/looks/surface-lab': 'Surface lab',
  '/media-lab': 'Media lab',
  '/developer': 'Developer tools',
  '/server-alpha': 'Server alpha',
  '/tasks': 'Tasks',
  '/form-demo': 'Form validation',
  '/auth-demo': 'Auth demo',
  '/screen-settings': 'Settings screen',
  '/screen-profile': 'Profile screen',
  '/screen-list': 'List screen',
  '/screen-pricing': 'Pricing screen',
  '/screen-card-grid': 'Card grid screen',
  '/screen-chat': 'Chat screen',
  '/screen-dashboard': 'Dashboard screen',
  '/screen-form': 'Form screen',
  '/screen-notifications': 'Notifications screen',
  '/screen-search': 'Search results screen',
  '/screen-error': 'Error screen',
  '/screen-faq': 'FAQ screen',
  '/screen-hero': 'Hero screen',
  '/screen-stats': 'Stats screen',
  '/screen-testimonials': 'Testimonials screen',
}

function normalizePathname(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
}

/**
 * Returns the stack header title to render for `pathname` at the current
 * viewport tier, or `null` when the screen is headerless (matching
 * `WebMainLayout.tsx`).
 */
export function stackHeaderTitleFor(pathname: string, isLargeScreen: boolean): string | null {
  const path = normalizePathname(pathname)
  if (WEB_SHELL_ALWAYS_HEADERLESS.has(path)) return null
  if (isLargeScreen && WEB_SHELL_RAIL_HEADERLESS.has(path)) return null

  const staticTitle = STATIC_STACK_TITLES[path]
  if (staticTitle !== undefined) return staticTitle

  const componentMatch = /^\/components\/([^/]+)$/.exec(path)
  if (componentMatch) {
    const id = decodeURIComponent(componentMatch[1] as string)
    return COMPONENTS.some(c => c.id === id) ? id : 'Component'
  }

  const blockMatch = /^\/blocks\/([^/]+)$/.exec(path)
  if (blockMatch) {
    const id = decodeURIComponent(blockMatch[1] as string)
    return BLOCKS.find(b => b.id === id)?.label ?? 'Block'
  }

  const lookMatch = /^\/looks\/([^/]+)$/.exec(path)
  if (lookMatch) {
    const id = decodeURIComponent(lookMatch[1] as string)
    return getDemoLook(id)?.look.name ?? 'Look'
  }

  if (/^\/server-alpha\/[^/]+$/.test(path)) return 'Server pattern'

  return null
}
