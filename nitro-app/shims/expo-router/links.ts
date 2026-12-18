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
