/**
 * `expo-router`, for screens written against it, on NitroUI's navigation.
 *
 * Expo Router finds routes in `app/`. Here the app registers them
 * (`src/routes.tsx` calls `configureRoutes`), and this module turns an href
 * such as `/components/button` into the screen name and params that
 * React Navigation, which NitroUI's navigators are built on, navigates by.
 */
import { cloneElement, isValidElement, useLayoutEffect, useSyncExternalStore, type ReactElement, type ReactNode } from 'react'
import {
  CommonActions,
  createNavigationContainerRef,
  StackActions,
  useFocusEffect,
  useIsFocused,
  useNavigation,
  useRoute,
  type NavigationState,
  type PartialState,
} from '@react-navigation/core'
import { Linking } from '~/rn/apis'
import { Text } from '~/rn/Text'
import { noteUnsupported } from '~/rn/unsupported'
import { pathOfLink } from './links'

export { useFocusEffect, useIsFocused, useNavigation }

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

/** Registers the app's routes. Static segments are matched before dynamic ones. */
export function configureRoutes(definitions: readonly RouteDefinition[]): void {
  routes = definitions.map(definition => {
    const segments = segmentsOf(definition.name)
    return { ...definition, segments: segments, path: `/${segments.join('/')}` }
  })
  routes.sort((a, b) => a.segments.filter(segment => segment.startsWith('[')).length - b.segments.filter(segment => segment.startsWith('[')).length)
}

interface Target {
  route: CompiledRoute
  params: Params
}

function matchPath(pathname: string): Target | undefined {
  const parts = segmentsOf(pathname.split('#')[0] as string)
  for (const route of routes) {
    const params: Params = {}
    let matched = true
    let index = 0
    for (; index < route.segments.length; index++) {
      const segment = route.segments[index] as string
      if (segment.startsWith('[...')) {
        params[segment.slice(4, -1)] = parts.slice(index).map(decodeURIComponent)
        index = parts.length
        break
      }
      const part = parts[index]
      if (part === undefined) {
        matched = false
        break
      }
      if (segment.startsWith('[')) params[segment.slice(1, -1)] = decodeURIComponent(part)
      else if (segment !== part) {
        matched = false
        break
      }
    }
    if (matched && index >= parts.length && (index === route.segments.length || route.segments[index - 1]?.startsWith('[...') === true)) {
      return { route: route, params: params }
    }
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

function go(href: Href, how: 'push' | 'navigate' | 'replace'): void {
  if (!navigationRef.isReady()) return
  const target = resolveHref(href)
  if (target === undefined) {
    console.warn(`[router] no route matches ${typeof href === 'string' ? href : href.pathname}`)
    return
  }
  const { route, params } = target
  if (route.tabOf !== undefined) {
    // A tab is reached through the screen that holds the tab bar.
    navigationRef.dispatch(CommonActions.navigate(route.tabOf, { screen: route.name, params: params }))
    return
  }
  if (how === 'push') navigationRef.dispatch(StackActions.push(route.name, params))
  else if (how === 'replace') replaceTop(route.name, params)
  else navigationRef.dispatch(CommonActions.navigate(route.name, params))
}

/** How long NitroUI's native push takes, with room to spare. */
const PUSH_SETTLES_MS = 600

/**
 * `replace`, as a push followed by taking the old screen out from under the new one.
 *
 * React Navigation's own REPLACE swaps the top route in one step. NitroUI 0.6.1's
 * native stack reads a top screen that went away as the user going back, and
 * answers by popping the screen that replaced it.
 */
function replaceTop(name: string, params: Params | undefined): void {
  const before = navigationRef.getRootState()
  const replaced = before?.routes[before.index]
  navigationRef.dispatch(StackActions.push(name, params))
  if (replaced === undefined) return
  setTimeout(() => {
    if (!navigationRef.isReady()) return
    const state = navigationRef.getRootState()
    if (state === undefined) return
    const routes = state.routes.filter(candidate => candidate.key !== replaced.key)
    // Gone already (the user went back), or it is the screen on top again: leave the stack alone.
    if (routes.length === state.routes.length || state.routes[state.index]?.key === replaced.key) return
    navigationRef.dispatch({ ...CommonActions.reset({ ...state, routes: routes, index: routes.length - 1 } as never), target: state.key })
  }, PUSH_SETTLES_MS)
}

export const router = {
  push: (href: Href) => go(href, 'push'),
  navigate: (href: Href) => go(href, 'navigate'),
  replace: (href: Href) => go(href, 'replace'),
  back() {
    if (navigationRef.isReady() && navigationRef.canGoBack()) navigationRef.goBack()
  },
  canGoBack: () => navigationRef.isReady() && navigationRef.canGoBack(),
  canDismiss: () => navigationRef.isReady() && navigationRef.canGoBack(),
  dismiss() {
    router.back()
  },
  dismissAll() {
    if (navigationRef.isReady()) navigationRef.dispatch(StackActions.popToTop())
  },
  dismissTo: (href: Href) => go(href, 'navigate'),
  setParams(params: Record<string, unknown>) {
    if (navigationRef.isReady()) navigationRef.dispatch(CommonActions.setParams(params))
  },
  prefetch(_href: Href) {},
}

let watchingLinks = false

/**
 * Opens the link that started the app, then each one that arrives while it runs. Call once
 * navigation is ready. A link to a screen already in the stack goes back to it, as `navigate` does.
 */
export function watchLinks(): void {
  if (watchingLinks) return
  watchingLinks = true
  const open = (url: string | null) => {
    const path = url === null ? undefined : pathOfLink(url)
    if (path !== undefined) go(path, 'navigate')
  }
  void Linking.getInitialURL().then(open)
  Linking.addEventListener('url', event => open(event.url))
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

interface ScreenOptions {
  title?: string
  headerShown?: boolean
  headerTitle?: unknown
  headerRight?: unknown
  headerLeft?: unknown
  [option: string]: unknown
}

/** `<Stack.Screen options>` inside a screen: sets what the native navigation bar can show. */
function StackScreen({ options }: { options?: ScreenOptions | ((props: unknown) => ScreenOptions); name?: string }) {
  const navigation = useNavigation()
  const resolved = typeof options === 'function' ? undefined : options
  const title = resolved?.title ?? (typeof resolved?.headerTitle === 'string' ? resolved.headerTitle : undefined)
  const headerShown = resolved?.headerShown
  if (resolved?.headerRight !== undefined) noteUnsupported('Stack.Screen headerRight', 'the native navigation bar takes a title and a tint only')
  if (resolved?.headerLeft !== undefined) noteUnsupported('Stack.Screen headerLeft', 'the native navigation bar takes a title and a tint only')
  useLayoutEffect(() => {
    const next: Record<string, unknown> = {}
    if (title !== undefined) next.title = title
    if (headerShown !== undefined) next.headerShown = headerShown
    if (Object.keys(next).length > 0) navigation.setOptions(next)
  }, [navigation, title, headerShown])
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

export function Redirect({ href }: { href: Href }) {
  useLayoutEffect(() => {
    go(href, 'replace')
  }, [href])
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
