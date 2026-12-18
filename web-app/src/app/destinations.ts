/**
 * The app's top-level destinations: the Expo app's four tabs
 * (`client/features/navigation/navDestinations.ts`), at the same URLs. The
 * rail on a wide screen and the tab bar on a narrow one both draw this list.
 */
import type { IconName } from '~/kit'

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

/** The destination a path belongs to. Everything outside the other three is under Explore (the gallery, the demos). */
export function destinationFor(pathname: string): Destination {
  const match = DESTINATIONS.find(destination => destination.to !== '/' && (pathname === destination.to || pathname.startsWith(`${destination.to}/`)))
  return match ?? (DESTINATIONS[0] as Destination)
}
