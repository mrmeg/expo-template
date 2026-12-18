/**
 * Where Upgrade goes: the Expo app sends it to its pricing demo, which the
 * Expo web build serves at `/screen-pricing`. The web app offers the row only
 * once a page lives at that address, so it never links to a missing page.
 */
import { useRouter } from '@tanstack/react-router'

export const PRICING_PATH = '/screen-pricing'

export function useHasPricingPage(): boolean {
  const router = useRouter()
  return Object.prototype.hasOwnProperty.call(router.routesByPath, PRICING_PATH)
}
