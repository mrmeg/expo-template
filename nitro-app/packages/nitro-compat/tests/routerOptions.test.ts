/**
 * What an app decides for itself with `configureRouter`, on React Navigation's own stack router
 * with nothing native under it: where a call goes (`go`, `replaceTop`), and where a link does.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import * as ReactNavigationCore from '@react-navigation/core'
import { createContext, createElement, Fragment, type ReactElement, type ReactNode } from 'react'
import { loadRealModules } from './realModules'
import { mountTree } from './renderTree'

const { BaseNavigationContainer, StackActions, StackRouter, createNavigatorFactory, useNavigationBuilder } = ReactNavigationCore

type Router = typeof import('../src/shims/expo-router/index')
let shim: Router

const theme = { colorOverrides: {}, shapeOverrides: {}, treatmentOverrides: {}, fontOverrides: {} }
/** The link that started the app, and what listens for the ones that come while it runs. */
let launchLink: string | undefined
const linkListeners = new Set<(event: { url: string }) => void>()
const sendLink = (url: string) => {
  for (const listener of [...linkListeners]) listener({ url: url })
}

beforeAll(async () => {
  const loaded = await loadRealModules<{ shim: Router }>(
    { shim: '~/shims/expo-router/index' },
    {
      standIns: {
        '@react-navigation/core': { ...ReactNavigationCore },
        'nitro-ui-renderer': { ViewControllerContext: createContext(undefined) },
        '@mrmeg/nitro-host': {
          AppEvents: { state: 'active', addStateListener: () => () => {}, getInitialURL: () => launchLink },
          setHeaderButtons() {},
          clearHeaderButtons() {},
        },
        '@mrmeg/expo-ui/state/themeStore': { useThemeStore: { getState: () => theme, subscribe: () => () => {} } },
        '~/rn/apis': {
          Linking: {
            getInitialURL: async () => launchLink ?? null,
            addEventListener(_type: string, listener: (event: { url: string }) => void) {
              linkListeners.add(listener)
              return { remove: () => linkListeners.delete(listener) }
            },
          },
          // Android's stack applies a change at once, so only a replace's second step is waited for.
          Platform: { OS: 'android' },
        },
        '~/rn/native': { rgba: () => 0 },
        '~/rn/style': { flattenStyle: (style: unknown) => style },
        '~/rn/Text': { Text: 'Text' },
      },
    },
  )
  shim = loaded.shim
})

function TestStack(props: Record<string, unknown>) {
  const { state, descriptors, NavigationContent } = useNavigationBuilder(StackRouter as never, props as never)
  return createElement(
    NavigationContent,
    null,
    state.routes.map(route => createElement(Fragment, { key: route.key }, descriptors[route.key]!.render())),
  )
}
const Stack = createNavigatorFactory(TestStack as never)() as unknown as {
  Navigator: (props: Record<string, unknown>) => ReactNode
  Screen: (props: Record<string, unknown>) => ReactNode
}

const Empty = () => null
const Gate = () => createElement(shim.Redirect, { href: '/settings' })
/** A screen with unsaved changes: how often it was asked, and the user's yes. */
const editor = { asked: 0, discard: undefined as (() => void) | undefined }
function Editor() {
  shim.usePreventRemove(true, ({ repeat }) => {
    editor.asked += 1
    editor.discard = repeat
  })
  return null
}
/** A screen with a stack of its own, which has a route named as one of the root stack's. */
const Section = () => createElement(
  Stack.Navigator,
  null,
  createElement(Stack.Screen, { name: 'section-home', component: Empty }),
  createElement(Stack.Screen, { name: 'settings', component: Empty }),
)
const COMPONENTS: Record<string, () => ReactNode> = { gate: Gate, editor: Editor, section: Section }
const ROUTES = ['home', 'units/[id]', 'settings', 'gate', 'editor', 'section']

let tree: ReturnType<typeof mountTree> | undefined
function mount(): void {
  tree = mountTree(createElement(
    BaseNavigationContainer,
    { ref: shim.navigationRef, initialState: shim.initialLinkState('home') } as never,
    createElement(
      Stack.Navigator,
      { initialRouteName: 'home' },
      ROUTES.map(name => createElement(Stack.Screen, { key: name, name: name, component: COMPONENTS[name] ?? Empty })),
    ),
  ))
}

const root = () => shim.navigationRef.getRootState()
const names = () => root()?.routes.map(route => route.name) ?? []
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
async function until(check: () => boolean): Promise<void> {
  const started = Date.now()
  while (!check()) {
    if (Date.now() - started > 15000) throw new Error(`still ${JSON.stringify(names())} after 15 s`)
    await pause(5)
  }
}
/** Longer than the time after which a replace takes the old screen out. */
const REPLACED_MS = 900

/** What the app's `go` was asked, with the stack as it was then. */
let calls: { href: unknown; how: string; stack: string[] }[] = []
/** An app's rules: a replace takes the top screen's place, and anything else is a new screen. */
function go(href: Parameters<Router['router']['push']>[0], how: string, again: () => void): void {
  calls.push({ href: href, how: how, stack: names() })
  const target = shim.resolveHref(href)
  if (target === undefined) return
  if (how === 'replace') shim.replaceTop(target.route.name, target.params, again)
  else shim.navigationRef.dispatch(StackActions.push(target.route.name, target.params))
}

beforeEach(() => {
  shim.configureRoutes(ROUTES.map(name => ({ name: name })))
  calls = []
  editor.asked = 0
  editor.discard = undefined
})
afterEach(() => {
  tree?.unmount()
  tree = undefined
  shim.configureRouter({})
  shim.resetLinksForTests()
  launchLink = undefined
})

describe('an app\'s own `go`', () => {
  test('is given every call that names an href, and how it was made', async () => {
    shim.configureRouter({ go: go })
    mount()
    shim.router.push('/units/7')
    await until(() => calls.length === 1)
    shim.router.navigate('/units/8')
    shim.router.dismissTo({ pathname: '/units/[id]', params: { id: '9' } })
    const link = shim.Link({ href: '/settings', children: 'Settings' }) as ReactElement<{ onPress(event: unknown): void }>
    link.props.onPress(undefined)
    shim.watchLinks()
    sendLink('app://units/10')
    expect(calls.map(({ href, how }) => [href, how])).toEqual([
      ['/units/7', 'push'],
      ['/units/8', 'navigate'],
      [{ pathname: '/units/[id]', params: { id: '9' } }, 'dismissTo'],
      ['/settings', 'push'],
      ['/units/10', 'link'],
    ])
    // It decided: the router's own rules would have gone back to a unit's screen for none of these.
    expect(names()).toEqual(['home', 'units/[id]', 'units/[id]', 'units/[id]', 'settings', 'units/[id]'])
  }, 30000)

  test('is given a `Redirect` once its screen is in front, and can drop a call', async () => {
    shim.configureRouter({
      go(href, how, again) {
        if (href === '/settings' && how === 'push') return
        go(href, how, again)
      },
    })
    mount()
    shim.router.push('/settings')
    shim.router.push('/gate')
    await until(() => names().join() === 'home,settings')
    expect(calls.map(({ href, how }) => [href, how])).toEqual([['/gate', 'push'], ['/settings', 'replace']])
  }, 30000)

  test('runs an early call when its turn comes, on the stack the calls before it left', async () => {
    shim.configureRouter({ go: go })
    shim.router.replace('/units/7')
    shim.router.push('/settings')
    expect(calls).toEqual([])
    mount()
    await until(() => calls.length === 2)
    // The replaced screen is out by then, though nothing said to wait for it.
    expect(calls.map(call => call.stack)).toEqual([['home'], ['units/[id]']])
    expect(names()).toEqual(['units/[id]', 'settings'])
  }, 30000)
})

describe('replaceTop', () => {
  test('asks a screen that holds its removal, whose yes makes the whole call again', async () => {
    shim.configureRouter({ go: go })
    mount()
    shim.router.push('/editor')
    await until(() => shim.isRemovalPrevented())
    shim.router.replace('/settings')
    expect(editor.asked).toBe(1)
    await pause(REPLACED_MS)
    expect(names()).toEqual(['home', 'editor'])

    editor.discard?.()
    await until(() => names().join() === 'home,settings')
    expect(calls.map(({ href, how }) => [href, how])).toEqual([['/editor', 'push'], ['/settings', 'replace'], ['/settings', 'replace']])
    expect(editor.asked).toBe(1)
  }, 30000)

  test('replaces the root stack\'s screen when a stack inside it has a route of that name', async () => {
    mount()
    shim.router.push('/section')
    await until(() => root()?.routes[1]?.state?.stale === false)
    shim.router.replace('/settings')
    await until(() => names().join() === 'home,settings')
  }, 30000)
})

describe('an app\'s own `redirectSystemPath`', () => {
  test('says where the launch link and later ones go, as a path or as a link', async () => {
    const asked: unknown[] = []
    shim.configureRouter({
      redirectSystemPath(event) {
        asked.push(event)
        return event.path.replace('app://old/', event.initial ? '/units/' : 'https://example.com/units/')
      },
    })
    launchLink = 'app://old/7'
    mount()
    expect(root()?.routes.map(route => route.params)).toEqual([undefined, { id: '7' }])
    shim.watchLinks()
    sendLink('app://old/8')
    await until(() => names().length === 3)
    expect(root()?.routes[2]?.params).toEqual({ id: '8' })
    expect(asked).toEqual([{ path: 'app://old/7', initial: true }, { path: 'app://old/8', initial: false }])
  }, 30000)

  test('drops a link with null, and is not asked about the launch link again', async () => {
    const asked: string[] = []
    shim.configureRouter({
      redirectSystemPath({ path }) {
        asked.push(path)
        return null
      },
    })
    launchLink = 'app://settings'
    mount()
    shim.watchLinks()
    sendLink('app://units/8')
    await pause(REPLACED_MS)
    expect(names()).toEqual(['home'])
    expect(asked).toEqual(['app://settings', 'app://units/8'])
  }, 30000)

  test('has the link opened as it came when it throws', async () => {
    const warnings: string[] = []
    const warn = console.warn
    console.warn = (message: unknown) => {
      warnings.push(String(message))
    }
    try {
      shim.configureRouter({
        redirectSystemPath() {
          throw new Error('no table')
        },
      })
      launchLink = 'app://settings'
      mount()
      expect(names()).toEqual(['home', 'settings'])
      expect(warnings).toEqual(['[router] redirectSystemPath failed: no table'])
    } finally {
      console.warn = warn
    }
  }, 30000)
})
