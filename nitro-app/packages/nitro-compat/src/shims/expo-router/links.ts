/**
 * The route a link names, as Expo Router reads one.
 *
 * With the app's own scheme everything after `scheme://` is the path, so `templatenitro://components/Dialog?tab=2`
 * is `/components/Dialog?tab=2`. An `http` or `https` link (a universal link) gives its path and query, without
 * the host. A fragment is dropped: no route reads one.
 */
export function pathOfLink(url: string): string | undefined {
  const match = /^([a-z][a-z0-9+.-]*):\/\/(.*)$/i.exec(url.trim())
  if (match === null) return undefined
  const scheme = (match[1] as string).toLowerCase()
  let rest = (match[2] as string).split('#')[0] as string
  if (scheme === 'http' || scheme === 'https') {
    const slash = rest.search(/[/?]/)
    rest = slash === -1 ? '' : rest.slice(slash)
  }
  return `/${rest.replace(/^\/+/, '')}`
}

/** A route in the shape React Navigation's `initialState` takes. */
export interface LinkStateRoute {
  name: string
  params?: Record<string, unknown>
  state?: { routes: LinkStateRoute[] }
}

/**
 * The navigation state that shows a link's screen from the first frame: the screen above the
 * stack's `root`, or, for a tab, the tab navigator showing that tab. React Navigation fills in each
 * navigator's other routes.
 */
export function linkState(
  target: { name: string; tabOf?: string; params: Record<string, unknown> },
  root: string,
): { index?: number; routes: LinkStateRoute[] } {
  const screen: LinkStateRoute = target.tabOf === undefined
    ? { name: target.name, params: target.params }
    : { name: target.tabOf, state: { routes: [{ name: target.name, params: target.params }] } }
  if (screen.name === root) return { routes: [screen] }
  return { index: 1, routes: [{ name: root }, screen] }
}
