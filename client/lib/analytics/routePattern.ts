/**
 * A route as its pattern, from `useSegments()`: `/looks/[id]`, not `/looks/a1b2`.
 * An address can carry a token or somebody's id, and analytics keeps paths, so
 * only patterns are reported. An unknown address is `/+not-found`.
 */
export function routePattern(segments: readonly string[]): string {
  // A group, `(main)`, is a folder and no part of the address.
  return `/${segments.filter((segment) => !(segment.startsWith("(") && segment.endsWith(")"))).join("/")}`;
}
