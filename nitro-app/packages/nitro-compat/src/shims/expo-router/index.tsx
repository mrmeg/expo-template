/**
 * `expo-router`, for screens written against it, on NitroUI's navigation.
 *
 * Expo Router finds routes in `app/`. Here the app registers them
 * (`src/routes.tsx` calls `configureRoutes`), and this module turns an href
 * such as `/components/button` into the screen name and params that
 * React Navigation, which NitroUI's navigators are built on, navigates by.
 */
import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react'
import {
  CommonActions,
  createNavigationContainerRef,
  NavigationContext,
  NavigationRouteContext,
  StackActions,
  useFocusEffect,
  useIsFocused,
  useNavigation as useCoreNavigation,
  useRoute,
  type InitialState,
  type NavigationState,
  type PartialState,
} from '@react-navigation/core'
import {
  AppEvents,
  clearHeaderButtons,
  setHeaderButtons,
  type HeaderButton,
  type HeaderButtonSide,
} from '@mrmeg/nitro-host'
import { ViewControllerContext } from 'nitro-ui-renderer'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { useThemeStore } from '@mrmeg/expo-ui/state/themeStore'
import { Linking, Platform } from '~/rn/apis'
import { rgba } from '~/rn/native'
import { flattenStyle } from '~/rn/style'
import { Text } from '~/rn/Text'
import { createNavigationHold, whenRootAppeared } from './hold'
import { linkState, pathOfLink } from './links'
import { askBeforeRemoving, withoutAsking } from './usePreventRemove'

export { useFocusEffect, useIsFocused }
export {
  isRemovalPrevented,
  subscribeRemovalPrevented,
  usePreventRemove,
  type PreventRemoveEvent,
  type PreventRemoveOptions,
} from './usePreventRemove'

type Params = Record<string, string | string[] | undefined>
type HrefObject = { pathname: string; params?: Record<string, unknown> }
export type Href = string | HrefObject

export interface RouteDefinition {
  /** The screen name in the navigator, as Expo Router names it: `(demos)/components/[id]`. */
  name: string
  /** The tab navigator's screen this route is a tab of, when it is one. */
  tabOf?: string
}

interface CompiledRoute extends RouteDefinition {
  /** The URL segments, without groups: `['components', '[id]']`. */
  segments: string[]
  path: string
}

let routes: CompiledRoute[] = []

function segmentsOf(name: string): string[] {
  return name.split('/').filter(segment => segment !== '' && segment !== 'index' && !(segment.startsWith('(') && segment.endsWith(')')))
}

const isCatchAll = (segment: string) => segment.startsWith('[...')

/**
 * Which of two routes is matched first: the one that names more of the path. A catch-all takes any
 * number of segments, so it comes after every route that does not, and one with more segments of
 * its own (`docs/[...slug]`) before one with fewer (`[...rest]`).
 */
function byPrecision(a: CompiledRoute, b: CompiledRoute): number {
  const [aCatches, bCatches] = [a.segments.some(isCatchAll), b.segments.some(isCatchAll)]
  if (aCatches !== bCatches) return aCatches ? 1 : -1
  if (aCatches && a.segments.length !== b.segments.length) return b.segments.length - a.segments.length
  const dynamic = (route: CompiledRoute) => route.segments.filter(segment => segment.startsWith('[')).length
  return dynamic(a) - dynamic(b)
}

/** Registers the app's routes. Static segments are matched before dynamic ones, and those before a catch-all. */
export function configureRoutes(definitions: readonly RouteDefinition[]): void {
  routes = definitions.map(definition => {
    const segments = segmentsOf(definition.name)
    return { ...definition, segments: segments, path: `/${segments.join('/')}` }
  })
  routes.sort(byPrecision)
}

interface Target {
  route: CompiledRoute
  params: Params
}

/** A path segment decoded, or undefined when its escapes are malformed (`%E0%A4`). */
function decoded(part: string): string | undefined {
  try {
    return decodeURIComponent(part)
  } catch {
    return undefined
  }
}

function matchPath(pathname: string): Target | undefined {
  const parts = segmentsOf(pathname.split('#')[0] as string)
  for (const route of routes) {
    const params: Params = {}
    let matched = true
    let index = 0
    for (; index < route.segments.length; index++) {
      const segment = route.segments[index] as string
      if (isCatchAll(segment)) {
        const rest = parts.slice(index).map(decoded)
        // It takes one segment or more. One that cannot be decoded names nothing: the href matches
        // no route.
        if (rest.length === 0 || rest.includes(undefined)) {
          matched = false
          break
        }
        params[segment.slice(4, -1)] = rest as string[]
        return { route: route, params: params }
      }
      const part = parts[index]
      if (part === undefined) {
        matched = false
        break
      }
      if (segment.startsWith('[')) {
        const value = decoded(part)
        if (value === undefined) {
          matched = false
          break
        }
        params[segment.slice(1, -1)] = value
      } else if (segment !== part) {
        matched = false
        break
      }
    }
    if (matched && index === parts.length) return { route: route, params: params }
  }
  return undefined
}

/** The route and params an href names, or undefined when no route matches. */
export function resolveHref(href: Href): Target | undefined {
  const pathname = typeof href === 'string' ? href : href.pathname
  const [path = '', query = ''] = pathname.split('?')
  const target = matchPath(path)
  if (target === undefined) return undefined
  for (const [key, value] of new URLSearchParams(query)) target.params[key] = value
  if (typeof href !== 'string' && href.params !== undefined) {
    for (const key in href.params) {
      const value = href.params[key]
      if (value === undefined || value === null) continue
      target.params[key] = Array.isArray(value) ? value.map(String) : String(value)
    }
  }
  return target
}

/** The path of a route with its params filled in, for `usePathname`. */
function pathFor(route: CompiledRoute, params: Params | undefined): string {
  const parts = route.segments.map(segment => {
    if (segment.startsWith('[...')) {
      const value = params?.[segment.slice(4, -1)]
      return Array.isArray(value) ? value.join('/') : String(value ?? '')
    }
    if (segment.startsWith('[')) return String(params?.[segment.slice(1, -1)] ?? segment)
    return segment
  })
  return `/${parts.join('/')}`
}

export const navigationRef = createNavigationContainerRef()

interface Location {
  pathname: string
  params: Params
  segments: string[]
}

const HOME: Location = { pathname: '/', params: {}, segments: [] }
let location: Location = HOME
const locationListeners = new Set<() => void>()

type AnyState = NavigationState | PartialState<NavigationState>

function focusedRoute(state: AnyState): { name: string; params?: Params } | undefined {
  let current: AnyState | undefined = state
  let found: { name: string; params?: Params } | undefined
  while (current !== undefined) {
    const route = current.routes[current.index ?? current.routes.length - 1] as { name: string; params?: Params; state?: AnyState } | undefined
    if (route === undefined) break
    found = route
    current = route.state
  }
  return found
}

/** Call from `NavigationContainer`'s `onStateChange` and `onReady`. */
export function syncLocation(): void {
  hold.look()
  if (!navigationRef.isReady()) return
  const root = navigationRef.getRootState()
  const focused = root === undefined ? undefined : focusedRoute(root)
  if (focused === undefined) return
  const route = routes.find(candidate => candidate.name === focused.name)
  const next: Location = route === undefined
    ? { pathname: `/${focused.name}`, params: focused.params ?? {}, segments: [focused.name] }
    : { pathname: pathFor(route, focused.params), params: focused.params ?? {}, segments: route.name.split('/') }
  if (next.pathname === location.pathname && JSON.stringify(next.params) === JSON.stringify(location.params)) return
  location = next
  for (const listener of [...locationListeners]) listener()
}

function subscribeLocation(listener: () => void): () => void {
  locationListeners.add(listener)
  return () => {
    locationListeners.delete(listener)
  }
}

/** Expo Router's name for the screen an href that matches no route shows. */
const NOT_FOUND = '+not-found'

/**
 * How a call opens its href. `dismissTo` goes back to the screen, or takes the place of the one on
 * top when the stack has none. `link` is a URL the system handed the app: back to the screen when
 * the stack has it, and a push otherwise. "The screen" is the route with the same path params.
 */
export type How = 'push' | 'navigate' | 'replace' | 'dismissTo' | 'link'

/** What an app decides for itself about its navigation. */
export interface RouterOptions {
  /**
   * Opens `href` in place of the router's own rules, for an app whose screens are not laid out as
   * Expo Router's are, or that keeps some of them shut. Every call that names an href comes through
   * here: `router`, `Link`, `Redirect` and links that arrive while the app runs.
   *
   * It runs when the call's turn comes, held calls included, so the stack it reads on
   * `navigationRef` is the one it changes. It dispatches there itself, and puts a screen in place
   * of the one on top with `replaceTop`, which takes `again`: that makes the whole call once more.
   */
  go?: (href: Href, how: How, again: () => void) => void
  /**
   * Where a link goes instead, as `redirectSystemPath` in an Expo app's `app/+native-intent.ts`:
   * another link, or a path that starts with `/`. Null opens nothing. It answers at once, not with
   * a promise, because the launch link's screen is there from the first frame.
   */
  redirectSystemPath?: (event: { path: string; initial: boolean }) => string | null
}

let options: RouterOptions = {}

/** Call it once, beside `configureRoutes`. A later call takes the place of the one before. */
export function configureRouter(next: RouterOptions): void {
  options = next
}

/** A navigation call, as the hold keeps it until the first screen is up. */
type HeldCall =
  | {
    how: How
    href: Href
    /** Asked when the call's turn comes. False: the call is dropped. A `Redirect` gives it (see there). */
    still?: () => boolean
  }
  | { how: 'back' | 'dismissAll' }

/** A value as it is now, apart from the caller's objects and arrays. */
function copyOf<Value>(value: Value): Value {
  if (Array.isArray(value)) return value.map(copyOf) as Value
  if (value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, copyOf(each)])) as Value
  }
  return value
}

/**
 * Opens `href` now, or once the first screen is up and the calls made before this one have run.
 *
 * A held call keeps the href as it was when the call was made, as Expo Router does by resolving it
 * before it queues: the caller may change its object, or use it again for the next call, before
 * this one runs.
 */
function go(href: Href, how: How, still?: () => boolean): void {
  hold.submit({ how: how, href: copyOf(href), still: still })
}

/** One path param as text: a catch-all's is its segments. */
function paramText(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  return Array.isArray(value) ? value.map(String).join('/') : String(value)
}

/** Whether two path params name the same record. Segments are compared one by one: `['a/b']` is not `['a', 'b']`. */
function sameParam(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((each, index) => String(each) === String(b[index]))
  }
  return paramText(a) === paramText(b)
}

/**
 * Where the root stack has this route with these path params, latest first: the screen for the
 * same record, not only one of the same kind. `units/[id]` is every unit's screen, and going back
 * to "the unit screen" for another unit would show that one under this one's history. -1 when
 * the stack has none. One that a replace is still to take out is not there to go back to.
 */
function indexInStack(state: NavigationState, route: CompiledRoute, params: Params): number {
  const names = route.segments
    .filter(segment => segment.startsWith('['))
    .map(segment => (segment.startsWith('[...') ? segment.slice(4, -1) : segment.slice(1, -1)))
  for (let index = state.routes.length - 1; index >= 0; index--) {
    const each = state.routes[index] as { key?: string; name: string; params?: Params }
    if (each.name !== route.name || isLeaving(each)) continue
    if (names.every(name => sameParam(each.params?.[name], params[name]))) return index
  }
  return -1
}

/** A route's key after those of the routes inside it: the order they are asked to go in. */
function keysWithin(route: { key?: string; state?: AnyState }): string[] {
  const inside = [...(route.state?.routes ?? [])].reverse().flatMap(each => keysWithin(each as { key?: string; state?: AnyState }))
  return route.key === undefined ? inside : [...inside, route.key]
}

/**
 * Opens `href` by Expo Router's rules, unless the app has its own (`RouterOptions.go`). `again` is
 * what a screen that holds its removal does when the user lets it go.
 *
 * An href that matches no route opens the app's `+not-found` screen, as Expo Router does, and
 * never a second copy over one already showing. An app with no such screen gets a warning.
 */
function goNow(href: Href, how: How, again: () => void): void {
  const target = resolveHref(href)
  const state = navigationRef.getRootState()
  const top = state?.routes[state.index]
  const inStack = (name: string) => state?.routes.some(each => each.name === name) === true
  if (target === undefined) {
    if (!routes.some(route => route.name === NOT_FOUND)) {
      console.warn(`[router] no route matches ${typeof href === 'string' ? href : href.pathname}`)
      return
    }
    if (top?.name === NOT_FOUND) return
    if (how === 'replace') {
      replaceTop(NOT_FOUND, undefined, again)
      return
    }
    navigationRef.dispatch(StackActions.push(NOT_FOUND))
    return
  }
  const { route, params } = target
  // Its own href is one more way to ask for a second copy.
  if (route.name === NOT_FOUND && top?.name === NOT_FOUND) return
  if (route.tabOf !== undefined) {
    // A tab is reached through the screen that holds the tab bar.
    const inside = { screen: route.name, params: params }
    if (how !== 'push' && top !== undefined && top.name !== route.tabOf) {
      // From a screen above the tab bar's, React Navigation's `navigate` pushes a second copy of
      // the tab bar's screen over this one. Where that screen is lower in the stack, going back to
      // it takes out the screens above it and shows the tab. A `push` keeps the copy: Back then
      // returns to the screen it was made from.
      if (inStack(route.tabOf)) {
        navigationRef.dispatch(CommonActions.navigate(route.tabOf, inside, { pop: true }))
        return
      }
      // No tab bar's screen under this one: a replace has this screen to take out, and so has a
      // `dismissTo` with nothing to go back to. Navigating would leave it under the tabs, for Back
      // to return to.
      if (how === 'replace' || how === 'dismissTo') {
        replaceTop(route.tabOf, inside, again)
        return
      }
    }
    navigationRef.dispatch(CommonActions.navigate(route.tabOf, inside))
    return
  }
  if (how === 'push') {
    navigationRef.dispatch(StackActions.push(route.name, params))
    return
  }
  if (how === 'replace') {
    replaceTop(route.name, params, again)
    return
  }
  if (how === 'dismissTo' || how === 'link') {
    const at = state === undefined ? -1 : indexInStack(state as NavigationState, route, params)
    if (state !== undefined && at !== -1) {
      // Back to that screen. React Navigation's `navigate` with `pop` would go back to the latest
      // screen of this name whatever record it shows, so the screens above are popped by count.
      const targetKey = state.routes[at]?.key
      const above = state.index - at
      if (above > 0) {
        const pop = { ...StackActions.pop(above), target: state.key }
        // Asked before the pop, so that `repeat` does both steps: the pop alone would leave the
        // href's other params behind.
        const going = state.routes.slice(at + 1, state.index + 1).filter(each => !isLeaving(each)).reverse().flatMap(each => keysWithin(each))
        if (askBeforeRemoving(going, pop, again)) return
        navigationRef.dispatch(pop)
      }
      // On top now, it is given the href's other params (a query), which moves nothing. A screen
      // above it can still refuse to be removed (a `beforeRemove` listener): then nothing was
      // popped, and a `navigate` would push a second copy, or rewrite the params of the screen
      // that stayed.
      const after = navigationRef.getRootState()
      if (after?.routes[after.index]?.key === targetKey) {
        // Aimed at the root stack: a navigator inside the screen may have a route of this name too.
        navigationRef.dispatch({ ...CommonActions.navigate(route.name, params), target: after.key })
      }
      return
    }
    if (how === 'dismissTo') {
      // Not in the stack: it takes the place of the screen on top, as in Expo Router.
      replaceTop(route.name, params, again)
      return
    }
    // A link to a screen the stack does not have opens it over the one on top. `navigate` would
    // instead rewrite the top screen's params when that is another record of the same route.
    navigationRef.dispatch(StackActions.push(route.name, params))
    return
  }
  navigationRef.dispatch(CommonActions.navigate(route.name, params))
}

// ---------------------------------------------------------------------------
// Replace palette guard
// ---------------------------------------------------------------------------

/** How long NitroUI's native push takes, with room to spare. */
const PUSH_SETTLES_MS = 600
/** Window after `CommonActions.reset` during which outgoing unmount `useEffect` cleanups flush. */
const UNMOUNT_FLUSH_MS = 100

export interface ThemeOverrideSnapshot {
  colorOverrides: Record<string, unknown>
  shapeOverrides: Record<string, unknown>
  treatmentOverrides: Record<string, unknown>
  fontOverrides: Record<string, unknown>
}

export interface ThemeOverrideStoreLike {
  getState(): ThemeOverrideSnapshot & {
    setColors(next: Record<string, unknown>): void
    setShape(next: Record<string, unknown>): void
    setTreatments(next: Record<string, unknown>): void
    setFonts(next: Record<string, unknown>): void
  }
  subscribe(listener: (state: ThemeOverrideSnapshot) => void): () => void
}

function hasEntries(value: Record<string, unknown> | undefined | null): boolean {
  return value !== undefined && value !== null && Object.keys(value).length > 0
}

function snapshotOverrides(store: ThemeOverrideStoreLike): ThemeOverrideSnapshot {
  const s = store.getState()
  return {
    colorOverrides: s.colorOverrides,
    shapeOverrides: s.shapeOverrides,
    treatmentOverrides: s.treatmentOverrides,
    fontOverrides: s.fontOverrides,
  }
}

/**
 * Protects theme overrides installed by an incoming screen during `replaceTop`'s delayed removal
 * of the outgoing screen: if the outgoing screen's unmount cleanup resets an override slot to `{}`
 * even though the incoming screen wrote its own override after push, that override is immediately
 * restored. Slots the incoming screen did NOT touch are left to clear back to package defaults.
 */
export function runGuardedReplaceReset(
  before: ThemeOverrideSnapshot,
  store: ThemeOverrideStoreLike,
  runReset: () => void,
  flushWindowMs = UNMOUNT_FLUSH_MS,
): () => void {
  const incoming = snapshotOverrides(store)
  let keepColors =
    incoming.colorOverrides !== before.colorOverrides && hasEntries(incoming.colorOverrides)
      ? incoming.colorOverrides
      : undefined
  let keepShape =
    incoming.shapeOverrides !== before.shapeOverrides && hasEntries(incoming.shapeOverrides)
      ? incoming.shapeOverrides
      : undefined
  let keepTreatments =
    incoming.treatmentOverrides !== before.treatmentOverrides && hasEntries(incoming.treatmentOverrides)
      ? incoming.treatmentOverrides
      : undefined
  let keepFonts =
    incoming.fontOverrides !== before.fontOverrides && hasEntries(incoming.fontOverrides)
      ? incoming.fontOverrides
      : undefined

  if (
    keepColors === undefined &&
    keepShape === undefined &&
    keepTreatments === undefined &&
    keepFonts === undefined
  ) {
    runReset()
    return () => {}
  }

  let restoring = false
  let active = true

  const reconcile = (state: ThemeOverrideSnapshot) => {
    if (!active || restoring) return
    restoring = true
    try {
      const api = store.getState()
      if (keepColors !== undefined) {
        if (!hasEntries(state.colorOverrides)) api.setColors(keepColors)
        else if (state.colorOverrides !== keepColors) keepColors = undefined
      }
      if (keepShape !== undefined) {
        if (!hasEntries(state.shapeOverrides)) api.setShape(keepShape)
        else if (state.shapeOverrides !== keepShape) keepShape = undefined
      }
      if (keepTreatments !== undefined) {
        if (!hasEntries(state.treatmentOverrides)) api.setTreatments(keepTreatments)
        else if (state.treatmentOverrides !== keepTreatments) keepTreatments = undefined
      }
      if (keepFonts !== undefined) {
        if (!hasEntries(state.fontOverrides)) api.setFonts(keepFonts)
        else if (state.fontOverrides !== keepFonts) keepFonts = undefined
      }
    } finally {
      restoring = false
    }
  }

  const unsubscribe = store.subscribe(reconcile)
  runReset()
  reconcile(store.getState())

  let timer: ReturnType<typeof setTimeout> | undefined
  const cancel = () => {
    if (!active) return
    active = false
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    unsubscribe()
  }
  timer = setTimeout(cancel, flushWindowMs)
  return cancel
}

let cancelActiveReplaceGuard: (() => void) | undefined
/** A `replaceTop` has done its first step and not its second. `perform` clears it and reads it. */
let replacing = false
/**
 * The root stack's screens that a replace is still to take out, by route key, each with the timer
 * that does. The user has left them, so no call goes back to one or asks it whether it may go.
 */
const leaving = new Map<string, ReturnType<typeof setTimeout>>()

function isLeaving(route: { key?: string }): boolean {
  return route.key !== undefined && leaving.has(route.key)
}

/**
 * A replaced screen that is in front again stays. The platform's own Back brings it there, because
 * it shows whatever is next on the native stack, and so does a call for one of its tabs.
 */
function keepScreenInFront(): void {
  if (leaving.size === 0 || !navigationRef.isReady()) return
  const state = navigationRef.getRootState()
  const key = state?.routes[state.index]?.key
  if (key === undefined) return
  clearTimeout(leaving.get(key))
  leaving.delete(key)
}
// For what opens a screen over it without the router. `perform` looks for itself: a call can come
// before this event does.
navigationRef.addListener('state', keepScreenInFront)

/**
 * Puts a screen in place of the one on top of the root stack: `replace`, as a push followed by
 * taking the old screen out from under the new one. A call made meanwhile waits for both.
 *
 * React Navigation's own REPLACE swaps the top route in one step. NitroUI 0.6.1's
 * native stack reads a top screen that went away as the user going back, and
 * answers by popping the screen that replaced it.
 *
 * A screen that holds its removal (`usePreventRemove`) is asked before the push. Asked by the
 * second step, it would be under the new screen already. `again` is the call to make if it is let go.
 */
export function replaceTop(name: string, params: object | undefined, again: () => void): void {
  const before = navigationRef.getRootState()
  const replaced = before?.routes[before.index]
  if (replaced !== undefined && askBeforeRemoving(keysWithin(replaced), StackActions.replace(name, params), again)) return
  const themeStore = useThemeStore as unknown as ThemeOverrideStoreLike
  const beforeTheme = snapshotOverrides(themeStore)
  cancelActiveReplaceGuard?.()
  cancelActiveReplaceGuard = undefined

  // Aimed at the root stack: a navigator inside the screen may have a route of this name too.
  navigationRef.dispatch({ ...StackActions.push(name, params), target: before?.key })
  if (replaced === undefined) return
  // Nothing opened (the navigator has no such screen), so there is nothing to take the old one out for.
  const pushed = navigationRef.getRootState()
  if (pushed?.routes[pushed.index]?.key === replaced.key) return
  replacing = true
  clearTimeout(leaving.get(replaced.key))
  leaving.set(replaced.key, setTimeout(() => {
    leaving.delete(replaced.key)
    if (!navigationRef.isReady()) return
    const state = navigationRef.getRootState()
    if (state === undefined) return
    const routes = state.routes.filter(candidate => candidate.key !== replaced.key)
    // Gone already (the user went back), or it is the screen on top again: leave the stack alone.
    if (routes.length === state.routes.length || state.routes[state.index]?.key === replaced.key) return
    const going = state.routes.filter(candidate => candidate.key === replaced.key).flatMap(each => keysWithin(each))
    // A replace made just before this one may still be guarding.
    cancelActiveReplaceGuard?.()
    cancelActiveReplaceGuard = runGuardedReplaceReset(beforeTheme, themeStore, () => {
      withoutAsking(going, () => {
        navigationRef.dispatch({ ...CommonActions.reset({ ...state, routes: routes, index: routes.length - 1 } as never), target: state.key })
      })
    })
  }, PUSH_SETTLES_MS))
}

// ---------------------------------------------------------------------------
// Calls made before the first screen is up (`./hold`)
// ---------------------------------------------------------------------------

/** Frames to let pass once navigation is ready, for the native stack to show its first screen. */
const APPEAR_FRAMES = 2
/** The longest a call waits for them, and for the app to be in the foreground. */
const APPEAR_TIMEOUT_MS = 3000

/** The root stack's screens, which are the native stack's. */
function rootScreens(): string {
  const state = navigationRef.getRootState()
  return state === undefined ? '' : state.routes.map(route => route.key).join(' ')
}

/**
 * Whether a stack on the way from `from` to the focused screen has a screen to dismiss. `popToTop`
 * goes to the innermost one, and React Navigation reports it as unhandled when there is none.
 */
function canDismissAll(from: AnyState | undefined): boolean {
  let current = from
  while (current !== undefined) {
    const index: number = current.index ?? current.routes.length - 1
    if (current.type === 'stack' && index > 0) return true
    current = current.routes[index]?.state
  }
  return false
}

/** Every screen of the root stack goes but the first, or but the first that is not on its way out. */
function dismissAll(): void {
  const state = navigationRef.getRootState()
  const first = state?.routes.findIndex(each => !isLeaving(each)) ?? 0
  if (state !== undefined && first > 0 && !canDismissAll(state.routes[state.index]?.state)) {
    if (state.index > first) navigationRef.dispatch({ ...StackActions.pop(state.index - first), target: state.key })
    return
  }
  if (canDismissAll(state)) navigationRef.dispatch(StackActions.popToTop())
}

/** Whether a navigator inside the root stack's top screen takes a back: a stack, or tabs by their history. */
function goesBackInside(state: NavigationState): boolean {
  let current: AnyState | undefined = state.routes[state.index]?.state
  while (current !== undefined) {
    const index: number = current.index ?? current.routes.length - 1
    if (current.type === 'stack' ? index > 0 : (current.history?.length ?? 0) > 1) return true
    current = current.routes[index]?.state
  }
  return false
}

/** Whether there is a screen to go back to, other than one that a replace is still to take out. */
function canGoBack(): boolean {
  if (!navigationRef.canGoBack()) return false
  const state = navigationRef.getRootState()
  if (leaving.size === 0 || state === undefined) return true
  return state.routes.slice(0, state.index).some(each => !isLeaving(each)) || goesBackInside(state)
}

function goBack(): void {
  if (!canGoBack()) return
  navigationRef.goBack()
  // That can be to a screen a replace is still to take out. Then it is on to the one under it.
  const state = navigationRef.getRootState()
  if (state === undefined) return
  let at = state.index
  while (at > 0 && isLeaving(state.routes[at] as { key: string })) at--
  if (at < state.index) navigationRef.dispatch({ ...StackActions.pop(state.index - at), target: state.key })
}

/**
 * Runs a call. Returns how long the native stack then needs before it can take another.
 *
 * The wait between two changes is for iOS, where each is a UIKit transition. Android's stack
 * applies a change at once, so there only a `replace` is waited for: its second step, taking the
 * old screen out, runs on a timer either way, and the next call has to find the stack it left.
 */
function perform(call: HeldCall): number {
  const before = rootScreens()
  replacing = false
  if ('href' in call && call.still !== undefined && !call.still()) return 0
  keepScreenInFront()
  // A screen on its way out may have started to hold its removal since it was asked.
  const going = navigationRef.getRootState()?.routes.filter(isLeaving).flatMap(each => keysWithin(each)) ?? []
  withoutAsking(going, () => {
    if ('href' in call) {
      const { href, how } = call
      const open = options.go ?? goNow
      open(href, how, () => hold.submit({ href: href, how: how }))
    } else if (call.how === 'back') goBack()
    else dismissAll()
  })
  if (rootScreens() === before) return 0
  // A replace is a push, then the old screen taken out once the push has settled.
  if (replacing) return PUSH_SETTLES_MS + UNMOUNT_FLUSH_MS
  return Platform.OS === 'android' ? 0 : PUSH_SETTLES_MS
}

const hold = createNavigationHold<HeldCall>({
  // Mounted and ready are told apart: a call made while a container waits for its navigators is
  // that container's, and is dropped with it, not run on the one mounted after it.
  navigator: () => navigationRef.current,
  ready: () => navigationRef.isReady(),
  active: () => AppEvents.state === 'active',
  whenActive(done) {
    const stop = AppEvents.addStateListener(state => {
      if (state !== 'active') return
      stop()
      done()
    })
    return stop
  },
  run: perform,
  whenAppeared: done => whenRootAppeared({
    frames: APPEAR_FRAMES,
    timeoutMs: APPEAR_TIMEOUT_MS,
    isActive: () => AppEvents.state === 'active',
    onActiveChange: listener => AppEvents.addStateListener(listener),
  }, done),
  wait(ms, done) {
    const timer = setTimeout(done, ms)
    return () => clearTimeout(timer)
  },
  failed(call, error) {
    console.warn(`[router] a held ${call.how} failed: ${error instanceof Error ? error.message : String(error)}`)
  },
})

// Each navigator says when it is ready, whether or not the app passes `syncLocation` to `onReady`.
navigationRef.addListener('ready', hold.look)

export const router = {
  push: (href: Href) => go(href, 'push'),
  navigate: (href: Href) => go(href, 'navigate'),
  replace: (href: Href) => go(href, 'replace'),
  back() {
    hold.submit({ how: 'back' })
  },
  canGoBack: () => navigationRef.isReady() && canGoBack(),
  canDismiss: () => navigationRef.isReady() && canGoBack(),
  dismiss() {
    router.back()
  },
  dismissAll() {
    hold.submit({ how: 'dismissAll' })
  },
  dismissTo: (href: Href) => go(href, 'dismissTo'),
  setParams(params: Record<string, unknown>) {
    if (navigationRef.isReady()) navigationRef.dispatch(CommonActions.setParams(params))
  },
  prefetch(_href: Href) {},
}

/** The path a link asks for, once the app has had its say. Null when the app drops the link. */
function pathOfIncoming(url: string, initial: boolean): string | null | undefined {
  let to: string | null = url
  try {
    if (options.redirectSystemPath !== undefined) to = options.redirectSystemPath({ path: url, initial: initial })
  } catch (error) {
    console.warn(`[router] redirectSystemPath failed: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (!to) return null
  return to.startsWith('/') ? to : pathOfLink(to)
}

let watchingLinks = false
/** The link that started the app has been shown, or dropped: `watchLinks` leaves it alone. */
let launchLinkDone = false
let linkSubscription: { remove(): void } | undefined

/**
 * The state that shows the link the app was started with, for `NavigationContainer`'s
 * `initialState`: undefined when it was not started from a link, or when no route matches it and
 * the app has no `+not-found` screen.
 * `root` is the root stack's first screen. Read it once, before navigation mounts; `watchLinks`
 * then leaves that link alone.
 *
 * A screen in the initial state mounts with the first frame. Pushing it once navigation is ready
 * instead runs a native push while the root screen is still appearing, and on iOS that sometimes
 * leaves the window blank.
 */
export function initialLinkState(root: string): InitialState | undefined {
  const url = AppEvents.getInitialURL() ?? null
  const path = url === null ? undefined : pathOfIncoming(url, true)
  if (path === null) launchLinkDone = true
  if (path === null || path === undefined) return undefined
  const target = resolveHref(path)
  if (target === undefined) {
    // A link to nothing starts on the not-found screen, over the root, when the app has one.
    if (!routes.some(route => route.name === NOT_FOUND)) return undefined
    launchLinkDone = true
    return linkState({ name: NOT_FOUND, params: {} }, root) as InitialState
  }
  launchLinkDone = true
  return linkState({ name: target.route.name, tabOf: target.route.tabOf, params: target.params }, root) as InitialState
}

/**
 * Opens the link that started the app, unless `initialLinkState` already showed it, then each one
 * that arrives while it runs. Call once navigation is ready. A link to a screen already in the
 * stack (the same route and path params) goes back to it, any other is pushed, and a link that
 * matches no route opens `+not-found`.
 */
export function watchLinks(): void {
  if (watchingLinks) return
  watchingLinks = true
  const open = (url: string | null, initial: boolean) => {
    const path = url === null ? undefined : pathOfIncoming(url, initial)
    if (path !== null && path !== undefined) go(path, 'link')
  }
  if (!launchLinkDone) void Linking.getInitialURL().then(url => open(url, true))
  linkSubscription = Linking.addEventListener('url', event => open(event.url, false))
}

/** Forgets that links are watched and that the launch link was shown. For tests: an app watches once. */
export function resetLinksForTests(): void {
  linkSubscription?.remove()
  linkSubscription = undefined
  watchingLinks = false
  launchLinkDone = false
}

export function useRouter() {
  return router
}

export function usePathname(): string {
  return useSyncExternalStore(subscribeLocation, () => location.pathname)
}

export function useSegments(): string[] {
  return useSyncExternalStore(subscribeLocation, () => location).segments
}

export function useGlobalSearchParams<Shape extends Params = Params>(): Shape {
  return useSyncExternalStore(subscribeLocation, () => location).params as Shape
}

const NO_PARAMS: Params = {}

export function useLocalSearchParams<Shape extends Params = Params>(): Shape {
  const route = useRoute()
  return ((route.params as Params | undefined) ?? NO_PARAMS) as Shape
}

export function useRootNavigationState(): NavigationState | undefined {
  return useSyncExternalStore(subscribeLocation, () => (navigationRef.isReady() ? navigationRef.getRootState() : undefined))
}

export function useNavigationContainerRef() {
  return navigationRef
}

/** Loaders run on the web server. A native screen fetches its data itself, so there is nothing to read. */
export function useLoaderData<Data>(): Data {
  return undefined as Data
}

export interface LinkProps {
  href: Href
  asChild?: boolean
  replace?: boolean
  push?: boolean
  children?: ReactNode
  onPress?: (event: unknown) => void
  style?: unknown
  [prop: string]: unknown
}

export function Link({ href, asChild, replace, children, onPress, style }: LinkProps) {
  const open = (event: unknown) => {
    onPress?.(event)
    go(href, replace === true ? 'replace' : 'push')
  }
  if (asChild === true && isValidElement(children)) {
    const child = children as ReactElement<{ onPress?: (event: unknown) => void }>
    const childPress = child.props.onPress
    return cloneElement(child, {
      onPress: (event: unknown) => {
        childPress?.(event)
        open(event)
      },
    })
  }
  return <Text style={style} onPress={open}>{children}</Text>
}

// ---------------------------------------------------------------------------
// Native header button extraction (`headerRight` / `headerLeft`)
// ---------------------------------------------------------------------------

const ICON_TO_SF_SYMBOL: Record<string, string> = {
  plus: 'plus',
  add: 'plus',
  'plus-circle': 'plus.circle',
  x: 'xmark',
  close: 'xmark',
  xmark: 'xmark',
  cancel: 'xmark',
  search: 'magnifyingglass',
  'magnifying-glass': 'magnifyingglass',
  magnifyingglass: 'magnifyingglass',
  share: 'square.and.arrow.up',
  'share-2': 'square.and.arrow.up',
  upload: 'square.and.arrow.up',
  settings: 'gearshape',
  cog: 'gearshape',
  gear: 'gearshape',
  gearshape: 'gearshape',
  trash: 'trash',
  'trash-2': 'trash',
  delete: 'trash',
  pencil: 'pencil',
  edit: 'pencil',
  'edit-2': 'pencil',
  'edit-3': 'pencil',
  'square-pen': 'pencil',
  info: 'info.circle',
  'info-circle': 'info.circle',
  'more-horizontal': 'ellipsis',
  'more-vertical': 'ellipsis',
  ellipsis: 'ellipsis',
  'ellipsis-vertical': 'ellipsis',
  more: 'ellipsis',
  check: 'checkmark',
  checkmark: 'checkmark',
  refresh: 'arrow.clockwise',
  'refresh-cw': 'arrow.clockwise',
  'rotate-cw': 'arrow.clockwise',
  filter: 'line.3.horizontal.decrease.circle',
  sliders: 'line.3.horizontal.decrease.circle',
  'sliders-horizontal': 'line.3.horizontal.decrease.circle',
  bell: 'bell',
  notifications: 'bell',
  heart: 'heart',
  bookmark: 'bookmark',
  star: 'star',
  download: 'arrow.down.circle',
  send: 'paperplane',
  calendar: 'calendar',
  camera: 'camera',
  folder: 'folder',
  mail: 'envelope',
  menu: 'line.3.horizontal',
  'chevron-left': 'chevron.left',
  'chevron-right': 'chevron.right',
  'arrow-left': 'arrow.left',
}

export function mapHeaderIconName(name: string | undefined): string | undefined {
  if (name === undefined) return undefined
  const trimmed = name.trim()
  if (trimmed === '') return undefined
  const mapped = ICON_TO_SF_SYMBOL[trimmed.toLowerCase()]
  if (mapped !== undefined) return mapped
  // Already an SF Symbol name (e.g. "square.and.arrow.up" or "info.circle").
  if (trimmed.includes('.')) return trimmed
  return trimmed
}

function collectNodeText(node: unknown, depth = 0): string {
  if (depth > 8 || node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string') return node
  if (typeof node === 'number' || typeof node === 'bigint') return String(node)
  if (Array.isArray(node)) {
    return node.map(child => collectNodeText(child, depth + 1)).filter(s => s !== '').join(' ').trim()
  }
  if (isValidElement(node)) {
    const props = node.props as Record<string, unknown>
    if (typeof props.text === 'string' && props.text.trim() !== '') return props.text.trim()
    if (typeof props.title === 'string' && props.title.trim() !== '') return props.title.trim()
    if (typeof props.label === 'string' && props.label.trim() !== '') return props.label.trim()
    if (props.children !== undefined && typeof props.children !== 'function') {
      return collectNodeText(props.children, depth + 1)
    }
  }
  return ''
}

function collectNodeIcon(node: unknown, depth = 0): string | undefined {
  if (depth > 8 || node === null || node === undefined || typeof node === 'boolean') return undefined
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = collectNodeIcon(child, depth + 1)
      if (found !== undefined) return found
    }
    return undefined
  }
  if (isValidElement(node)) {
    const props = node.props as Record<string, unknown>
    const direct =
      typeof props.systemIcon === 'string'
        ? props.systemIcon
        : typeof props.icon === 'string'
          ? props.icon
          : typeof props.iconName === 'string'
            ? props.iconName
            : typeof props.name === 'string'
              ? props.name
              : undefined
    if (direct !== undefined) return mapHeaderIconName(direct)
    if (props.children !== undefined && typeof props.children !== 'function') {
      return collectNodeIcon(props.children, depth + 1)
    }
  }
  return undefined
}

/**
 * The colour a button's elements give it, looking from the button (`depth` 0) down. A `tintColor`
 * prop or a `color` style counts on any of them. A `color` prop counts on the button and on an icon
 * (an element with a `name`) only: on anything else, a badge say, it is that element's own.
 */
function collectNodeTintColor(
  node: unknown,
  resolveColor: (color: unknown) => number | undefined,
  depth = 0,
): number | undefined {
  if (depth > 6 || node === null || node === undefined || typeof node === 'boolean') return undefined
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = collectNodeTintColor(child, resolveColor, depth + 1)
      if (found !== undefined) return found
    }
    return undefined
  }
  if (isValidElement(node)) {
    const props = node.props as Record<string, unknown>
    if (props.tintColor !== undefined) {
      const resolved = resolveColor(props.tintColor)
      if (resolved !== undefined) return resolved
    }
    // Before the prop, which can be the name of a variant (`color="red"`).
    const flat = flattenStyle(props.style)
    if (flat?.color !== undefined) {
      const resolved = resolveColor(flat.color)
      if (resolved !== undefined) return resolved
    }
    if (props.color !== undefined && (depth === 0 || typeof props.name === 'string')) {
      const resolved = resolveColor(props.color)
      if (resolved !== undefined) return resolved
    }
    if (props.children !== undefined && typeof props.children !== 'function') {
      return collectNodeTintColor(props.children, resolveColor, depth + 1)
    }
  }
  return undefined
}

export interface ExtractedHeaderButtons {
  buttons: HeaderButton[]
  dispatch: (buttonId: string) => void
}

/**
 * Extracts native `HeaderButton[]` descriptors and a button-press dispatcher from a React
 * Navigation `headerRight` or `headerLeft` render function or element tree.
 */
export function extractHeaderButtons(
  renderer: unknown,
  side: HeaderButtonSide,
  options?: {
    tintColor?: string
    canGoBack?: boolean
    resolveColor?: (color: unknown) => number | undefined
  },
): ExtractedHeaderButtons {
  const buttons: HeaderButton[] = []
  const handlers = new Map<string, () => void>()
  const seenIds = new Set<string>()
  const resolver = options?.resolveColor ?? rgba
  // `color="primary"` is no colour, and a resolver may say so by throwing.
  const resolveColor = (color: unknown): number | undefined => {
    try {
      return resolver(color)
    } catch {
      return undefined
    }
  }
  // A button with no colour of its own takes the screen's, as a header drawn in React would.
  const screenTint = options?.tintColor === undefined ? undefined : resolveColor(options.tintColor)

  let root: unknown = renderer
  if (typeof renderer === 'function') {
    try {
      root = (renderer as (props: { tintColor?: string; canGoBack?: boolean }) => unknown)({
        tintColor: options?.tintColor,
        canGoBack: options?.canGoBack ?? false,
      })
    } catch {
      root = undefined
    }
  }

  function makeId(raw: unknown): string {
    const base = typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : `${side}-${buttons.length}`
    if (!seenIds.has(base)) {
      seenIds.add(base)
      return base
    }
    let suffix = 1
    while (seenIds.has(`${base}-${suffix}`)) suffix++
    const unique = `${base}-${suffix}`
    seenIds.add(unique)
    return unique
  }

  function isButtonElement(props: Record<string, unknown>): boolean {
    if (typeof props.onPress === 'function' || typeof props.onAction === 'function') return true
    if (props.accessibilityRole === 'button' || props.role === 'button') return true
    if (
      props.disabled !== undefined &&
      (typeof props.title === 'string' ||
        typeof props.text === 'string' ||
        typeof props.label === 'string' ||
        typeof props.icon === 'string' ||
        typeof props.systemIcon === 'string' ||
        typeof props.accessibilityLabel === 'string')
    ) {
      return true
    }
    return false
  }

  function walk(node: unknown, depth = 0): void {
    if (depth > 8 || node === null || node === undefined || typeof node === 'boolean') return
    if (Array.isArray(node)) {
      for (const child of node) walk(child, depth + 1)
      return
    }
    if (!isValidElement(node)) return
    if (node.type === Fragment) {
      walk((node.props as { children?: unknown }).children, depth + 1)
      return
    }
    const props = node.props as Record<string, unknown>
    if (isButtonElement(props)) {
      const id = makeId(props.testID)
      const explicitTitle =
        typeof props.title === 'string' && props.title.trim() !== ''
          ? props.title.trim()
          : typeof props.text === 'string' && props.text.trim() !== ''
            ? props.text.trim()
            : typeof props.label === 'string' && props.label.trim() !== ''
              ? props.label.trim()
              : undefined
      const childTitle =
        explicitTitle ??
        (props.children !== undefined && typeof props.children !== 'function'
          ? collectNodeText(props.children) || undefined
          : undefined)
      const a11yLabel =
        typeof props.accessibilityLabel === 'string' && props.accessibilityLabel.trim() !== ''
          ? props.accessibilityLabel.trim()
          : typeof props['aria-label'] === 'string' && props['aria-label'].trim() !== ''
            ? props['aria-label'].trim()
            : undefined
      const systemIcon = collectNodeIcon(node)
      const a11yState = props.accessibilityState as { disabled?: boolean } | undefined
      const disabled = Boolean(props.disabled === true || a11yState?.disabled === true || props['aria-disabled'] === true)
      // Android draws a button in `tintColor` at full strength, disabled or not, so the screen's
      // colour would make a disabled one look enabled. The platform colours that one.
      const tintColor = collectNodeTintColor(node, resolveColor) ?? (disabled ? undefined : screenTint)
      const title = childTitle ?? (systemIcon === undefined ? a11yLabel : undefined)

      if (title === undefined && systemIcon === undefined) return

      const button: HeaderButton = { id: id }
      if (title !== undefined) button.title = title
      if (systemIcon !== undefined) button.systemIcon = systemIcon
      if (tintColor !== undefined) button.tintColor = tintColor
      if (disabled) button.disabled = true
      if (a11yLabel !== undefined) button.accessibilityLabel = a11yLabel
      buttons.push(button)

      const handler =
        typeof props.onPress === 'function'
          ? (props.onPress as () => void)
          : typeof props.onAction === 'function'
            ? (props.onAction as () => void)
            : undefined
      if (handler !== undefined && !disabled) {
        handlers.set(id, handler)
      }
      return
    }

    if (props.children !== undefined && typeof props.children !== 'function') {
      Children.forEach(props.children as ReactNode, child => walk(child, depth + 1))
    }
  }

  walk(root)
  return {
    buttons: buttons,
    dispatch(buttonId: string) {
      handlers.get(buttonId)?.()
    },
  }
}

function applyNativeHeaderSide(
  anchorView: NativeView | null,
  side: HeaderButtonSide,
  extracted: ExtractedHeaderButtons | undefined,
  dispatchRef: { current: (id: string) => void },
  activeRef: { current: { view: NativeView | null; set: boolean } },
): void {
  if (anchorView === null) return
  if (extracted !== undefined && extracted.buttons.length > 0) {
    dispatchRef.current = extracted.dispatch
    activeRef.current = { view: anchorView, set: true }
    if (typeof setHeaderButtons === 'function') {
      setHeaderButtons(anchorView, side, extracted.buttons, id => dispatchRef.current(id))
    }
  } else if (activeRef.current.set && activeRef.current.view !== null) {
    const prevView = activeRef.current.view
    activeRef.current = { view: null, set: false }
    dispatchRef.current = () => {}
    if (typeof clearHeaderButtons === 'function') {
      clearHeaderButtons(prevView, side)
    }
  }
}

function clearNativeHeaderSide(
  side: HeaderButtonSide,
  dispatchRef: { current: (id: string) => void },
  activeRef: { current: { view: NativeView | null; set: boolean } },
): void {
  if (activeRef.current.set && activeRef.current.view !== null) {
    const prevView = activeRef.current.view
    activeRef.current = { view: null, set: false }
    dispatchRef.current = () => {}
    if (typeof clearHeaderButtons === 'function') {
      clearHeaderButtons(prevView, side)
    }
  }
}

interface ScreenOptions {
  title?: string
  headerShown?: boolean
  headerTitle?: unknown
  headerRight?: unknown
  headerLeft?: unknown
  headerTintColor?: string
  [option: string]: unknown
}

function tintOf(options: object | undefined): string | undefined {
  const tint = (options as ScreenOptions | undefined)?.headerTintColor
  return typeof tint === 'string' ? tint : undefined
}

/** Whether this route is the one in front, whose options are those the container answers with. */
function isInFront(routeKey: string | undefined): boolean {
  if (routeKey === undefined || !navigationRef.isReady()) return false
  const front = navigationRef.getCurrentRoute() as { key: string } | undefined
  return front?.key === routeKey
}

/**
 * Tells `changed` the `headerTintColor` this route ends up with (the stack's `screenOptions`, then
 * its own `options`, then what it set itself), now and whenever it changes. Returns what stops it.
 *
 * React Navigation gives a route's merged options to the navigator and not to the screen. The
 * container has them for the route in front, so one behind another is told when it is back there.
 */
function watchTint(routeKey: string | undefined, changed: (tint: string | undefined) => void): () => void {
  const look = () => {
    if (isInFront(routeKey)) changed(tintOf(navigationRef.getCurrentOptions()))
  }
  look()
  // A screen's first options are announced before the container can be asked for them, so they are
  // read from the event; and those of the app's first screen before it knows which is in front.
  const stopOptions = navigationRef.addListener('options', event => {
    if (isInFront(routeKey)) changed(tintOf(event.data.options))
  })
  const stopReady = navigationRef.addListener('ready', look)
  return () => {
    stopOptions()
    stopReady()
  }
}

/**
 * Wraps `@react-navigation/core`'s `useNavigation` so `navigation.setOptions({ headerRight, headerLeft })`
 * also wires native bar buttons through `app-host`'s `setHeaderButtons`.
 */
export function useNavigation<T = ReturnType<typeof useCoreNavigation>>(): T {
  const base = useCoreNavigation()
  const routeKey = useContext(NavigationRouteContext)?.key
  const viewController = useContext(ViewControllerContext)
  const anchorView = viewController?.view ?? null
  const rightDispatch = useRef<(id: string) => void>(() => {})
  const leftDispatch = useRef<(id: string) => void>(() => {})
  const rightActive = useRef<{ view: NativeView | null; set: boolean }>({ view: null, set: false })
  const leftActive = useRef<{ view: NativeView | null; set: boolean }>({ view: null, set: false })
  /** The tint the screen ends up with, and the one set through here, which is in force at once. */
  const tint = useRef<{ screen?: string; own?: string }>({})
  /** What each side was last given, to draw again when the tint changes. */
  const given = useRef<Partial<Record<HeaderButtonSide, unknown>>>({})

  const draw = useCallback((side: HeaderButtonSide) => {
    const renderer = given.current[side]
    const extracted = renderer === undefined || renderer === null
      ? undefined
      : extractHeaderButtons(renderer, side, { tintColor: tint.current.own ?? tint.current.screen, canGoBack: router.canGoBack() })
    if (side === 'right') applyNativeHeaderSide(anchorView, side, extracted, rightDispatch, rightActive)
    else applyNativeHeaderSide(anchorView, side, extracted, leftDispatch, leftActive)
  }, [anchorView])

  useLayoutEffect(() => watchTint(routeKey, screen => {
    const { own, screen: before } = tint.current
    tint.current = { own: own, screen: screen }
    if (own !== undefined || screen === before) return
    draw('right')
    draw('left')
  }), [routeKey, draw])

  useEffect(() => {
    return () => {
      clearNativeHeaderSide('right', rightDispatch, rightActive)
      clearNativeHeaderSide('left', leftDispatch, leftActive)
    }
  }, [])

  return useMemo(() => {
    const wrapped = Object.create(base) as typeof base
    wrapped.setOptions = (options: Partial<ScreenOptions>) => {
      if (options !== null && typeof options === 'object') {
        const { headerRight, headerLeft, ...rest } = options
        const own = 'headerTintColor' in options ? tintOf(options) : tint.current.own
        const recoloured = own !== tint.current.own
        tint.current = { own: own, screen: tint.current.screen }
        const hasRight = 'headerRight' in options
        const hasLeft = 'headerLeft' in options
        if (hasRight) given.current.right = headerRight
        if (hasLeft) given.current.left = headerLeft
        if (hasRight || recoloured) draw('right')
        if (hasLeft || recoloured) draw('left')
        if (Object.keys(rest).length > 0) base.setOptions(rest)
        return
      }
      base.setOptions(options as never)
    }
    return wrapped as unknown as T
  }, [base, draw])
}

/** `<Stack.Screen options>` inside a screen: sets title, visibility, and native header buttons. */
function StackScreen({ options }: { options?: ScreenOptions | ((props: unknown) => ScreenOptions); name?: string }) {
  const navigation = useCoreNavigation()
  const viewController = useContext(ViewControllerContext)
  const anchorView = viewController?.view ?? null
  const resolved = typeof options === 'function' ? undefined : options
  const title = resolved?.title ?? (typeof resolved?.headerTitle === 'string' ? resolved.headerTitle : undefined)
  const headerShown = resolved?.headerShown
  const routeKey = useContext(NavigationRouteContext)?.key
  const [screenTint, setScreenTint] = useState(() => (isInFront(routeKey) ? tintOf(navigationRef.getCurrentOptions()) : undefined))
  const headerTintColor = tintOf(resolved) ?? screenTint
  const headerRight = resolved?.headerRight
  const headerLeft = resolved?.headerLeft

  const rightDispatch = useRef<(id: string) => void>(() => {})
  const leftDispatch = useRef<(id: string) => void>(() => {})
  const rightActive = useRef<{ view: NativeView | null; set: boolean }>({ view: null, set: false })
  const leftActive = useRef<{ view: NativeView | null; set: boolean }>({ view: null, set: false })

  useLayoutEffect(() => watchTint(routeKey, setScreenTint), [routeKey])

  useLayoutEffect(() => {
    const next: Record<string, unknown> = {}
    if (title !== undefined) next.title = title
    if (headerShown !== undefined) next.headerShown = headerShown
    if (Object.keys(next).length > 0) navigation.setOptions(next)
  }, [navigation, title, headerShown])

  const rightExtracted = headerRight === undefined || headerRight === null
    ? undefined
    : extractHeaderButtons(headerRight, 'right', { tintColor: headerTintColor, canGoBack: router.canGoBack() })
  const leftExtracted = headerLeft === undefined || headerLeft === null
    ? undefined
    : extractHeaderButtons(headerLeft, 'left', { tintColor: headerTintColor, canGoBack: router.canGoBack() })

  const rightKey = rightExtracted === undefined ? '' : JSON.stringify(rightExtracted.buttons)
  const leftKey = leftExtracted === undefined ? '' : JSON.stringify(leftExtracted.buttons)
  if (rightExtracted !== undefined) rightDispatch.current = rightExtracted.dispatch
  if (leftExtracted !== undefined) leftDispatch.current = leftExtracted.dispatch

  useLayoutEffect(() => {
    applyNativeHeaderSide(anchorView, 'right', rightExtracted, rightDispatch, rightActive)
  }, [anchorView, rightKey])

  useLayoutEffect(() => {
    applyNativeHeaderSide(anchorView, 'left', leftExtracted, leftDispatch, leftActive)
  }, [anchorView, leftKey])

  useLayoutEffect(() => {
    return () => {
      clearNativeHeaderSide('right', rightDispatch, rightActive)
      clearNativeHeaderSide('left', leftDispatch, leftActive)
    }
  }, [])

  return null
}

function StackNavigator({ children }: { children?: ReactNode }) {
  return children
}

export const Stack = Object.assign(StackNavigator, { Screen: StackScreen })
export const Tabs = Object.assign(StackNavigator, { Screen: StackScreen })

export function Slot() {
  return null
}

/**
 * Replaces the screen it is rendered in with `href`, while that screen is the one in front.
 *
 * Expo Router's `Redirect` replaces from a focus effect, and so does this. A redirect is held like
 * any other call when the first screen is not up yet or held calls are running, and by the time
 * its turn comes another screen may be in front: a plain `replace` would then take that screen
 * out and leave this one, blank, under the new one. So its turn is given up if its screen is no
 * longer in front, and taken again when the screen comes back to the front.
 *
 * It asks once each time its screen comes to the front: an href that opens nothing leaves the
 * screen there, and is not tried again until the screen has been away.
 *
 * Outside a screen there is nothing to be in front, and it is a plain `replace`, given up if the
 * `Redirect` goes before its turn.
 */
export function Redirect({ href }: { href: Href }) {
  const navigation = useContext(NavigationContext)
  useLayoutEffect(() => {
    // A call still held when this `Redirect` goes, or is given another href, is not to run.
    let gone = false
    if (navigation === undefined) {
      go(href, 'replace', () => !gone)
      return () => {
        gone = true
      }
    }
    // One at a time: the navigator says a first screen is focused after this has seen that it is.
    let waiting = false
    // Asked since the screen came to the front.
    let ran = false
    const redirect = () => {
      if (waiting || ran) return
      waiting = true
      ran = true
      go(href, 'replace', () => {
        waiting = false
        return !gone && navigation.isFocused()
      })
    }
    if (navigation.isFocused()) redirect()
    const stopFocus = navigation.addListener('focus', redirect)
    const stopBlur = navigation.addListener('blur', () => {
      ran = false
    })
    return () => {
      gone = true
      stopFocus()
      stopBlur()
    }
  }, [href, navigation])
  return null
}

/** React Navigation's theme provider: NitroUI's native bars take their colours from the app. */
export function ThemeProvider({ children }: { children?: ReactNode; value?: unknown }) {
  return children
}

export function ErrorBoundary() {
  return null
}

export const SplashScreen = {
  preventAutoHideAsync: async () => true,
  hideAsync: async () => {},
  hide() {},
  setOptions() {},
}
