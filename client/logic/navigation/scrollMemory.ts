/**
 * Per-route scroll offsets for web document scrolling. Every screen shares the
 * one document scroll position, so the app remembers where each screen was
 * left and puts the page back when the screen returns:
 *
 * - by route key while the route is still in the navigator (back to a screen
 *   still mounted underneath restores its offset);
 * - by path once the route is gone, used only for a browser history traversal
 *   (forward after back re-creates the popped screen under a new key);
 * - anything else (a push, a link to a path seen before) starts at the top.
 *
 * Framework-free; `client/features/navigation/webPageScroll.ts` drives it.
 */

export interface ScrollRoute {
  /** The focused leaf route's navigation key. */
  key: string;
  /** Its pathname, for history traversal back to a route that was popped. */
  path: string;
}

export interface ScrollMemory {
  byKey: Map<string, number>;
  byPath: Map<string, number>;
}

/** Remembered paths, oldest dropped first. */
export const SCROLL_MEMORY_PATH_LIMIT = 50;

export function createScrollMemory(): ScrollMemory {
  return { byKey: new Map(), byPath: new Map() };
}

export function rememberScroll(memory: ScrollMemory, route: ScrollRoute, scrollY: number): void {
  const y = Math.max(0, Math.round(scrollY));
  memory.byKey.set(route.key, y);
  memory.byPath.delete(route.path);
  memory.byPath.set(route.path, y);
  if (memory.byPath.size > SCROLL_MEMORY_PATH_LIMIT) {
    const oldest = memory.byPath.keys().next().value;
    if (oldest !== undefined) memory.byPath.delete(oldest);
  }
}

/** Where the page goes when `route` becomes the focused screen. */
export function scrollTargetFor(
  memory: ScrollMemory,
  route: ScrollRoute,
  { traversal }: { traversal: boolean },
): number {
  const byKey = memory.byKey.get(route.key);
  if (byKey !== undefined) return byKey;
  if (traversal) return memory.byPath.get(route.path) ?? 0;
  return 0;
}

/** Drops key entries for routes no longer in the navigator; their paths stay. */
export function forgetRemovedRoutes(memory: ScrollMemory, liveKeys: ReadonlySet<string>): void {
  for (const key of memory.byKey.keys()) {
    if (!liveKeys.has(key)) memory.byKey.delete(key);
  }
}

/** The navigation state shape this module reads (React Navigation's, structurally). */
export interface NavigationStateLike {
  index?: number;
  routes: readonly { key: string; state?: NavigationStateLike }[];
}

/** The deepest focused route's key, or `undefined` before the navigator has state. */
export function focusedRouteKey(state: NavigationStateLike | undefined): string | undefined {
  let current = state;
  let key: string | undefined;
  while (current && current.routes.length > 0) {
    const route = current.routes[current.index ?? current.routes.length - 1];
    if (!route) break;
    key = route.key;
    current = route.state;
  }
  return key;
}

/** Every route key anywhere in the state tree, mounted or underneath. */
export function collectRouteKeys(state: NavigationStateLike | undefined, into: Set<string> = new Set()): Set<string> {
  if (!state) return into;
  for (const route of state.routes) {
    into.add(route.key);
    collectRouteKeys(route.state, into);
  }
  return into;
}
