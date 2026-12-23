/**
 * The time between a replace's two steps: the new screen is up, and the old one is still in the
 * stack under it. On React Navigation's own stack router with nothing native under it, and fake
 * timers, so each call is made at a known moment in that time.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, jest, test } from 'bun:test'
import * as ReactNavigationCore from '@react-navigation/core'
import { createContext, createElement, Fragment, useLayoutEffect, useState, type ReactNode } from 'react'
import { loadRealModules } from './realModules'
import { mountTree } from './renderTree'

const { BaseNavigationContainer, CommonActions, StackActions, StackRouter, createNavigatorFactory, useNavigationBuilder } = ReactNavigationCore

type Router = typeof import('../src/shims/expo-router/index')
let shim: Router
let sendLink: (url: string) => void = () => {}

const theme = { colorOverrides: {}, shapeOverrides: {}, treatmentOverrides: {}, fontOverrides: {} }

beforeAll(async () => {
  const loaded = await loadRealModules<{ shim: Router }>(
    { shim: '~/shims/expo-router/index' },
    {
      standIns: {
        '@react-navigation/core': { ...ReactNavigationCore },
        'nitro-ui-renderer': { ViewControllerContext: createContext(undefined) },
        '@mrmeg/nitro-host': {
          AppEvents: { state: 'active', addStateListener: () => () => {} },
          setHeaderButtons() {},
          clearHeaderButtons() {},
        },
        '@mrmeg/expo-ui/state/themeStore': { useThemeStore: { getState: () => theme, subscribe: () => () => {} } },
        '~/rn/apis': {
          Linking: {
            getInitialURL: async () => null,
            addEventListener: (_type: string, listener: (event: { url: string }) => void) => {
              sendLink = url => listener({ url: url })
              return { remove() {} }
            },
          },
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
/** A screen that holds its removal once something is typed in it, and how often it was asked. */
let edit: (() => void) | undefined
let asked = 0
function Editor() {
  const [changed, setChanged] = useState(false)
  useLayoutEffect(() => {
    edit = () => setChanged(true)
  }, [])
  shim.usePreventRemove(changed, () => {
    asked += 1
  })
  return null
}
/** A screen with a stack of its own. */
function Section() {
  return createElement(
    Stack.Navigator,
    null,
    createElement(Stack.Screen, { name: 'section-list', component: Empty }),
    createElement(Stack.Screen, { name: 'section-page', component: Empty }),
  )
}

const ROUTES = ['(tabs)', 'units/[id]', 'settings', 'editor', 'section', '+not-found']
const COMPONENTS: Record<string, () => ReactNode> = { editor: Editor, section: Section }

const root = () => shim.navigationRef.getRootState()
const names = () => root()?.routes.map(route => route.name) ?? []
/** What the platform's own Back does: the native stack pops, then tells navigation. */
const nativeBack = () => shim.navigationRef.dispatch({ ...StackActions.pop(1), target: root()?.key })

/** The time after which a replace takes the old screen out. */
const SETTLES_MS = 600
const pass = (ms: number) => jest.advanceTimersByTime(ms)

// Kept from before the timers are faked: React's own work runs on the real ones.
const immediate = setImmediate
async function until(check: () => boolean): Promise<void> {
  for (let turn = 0; !check(); turn++) {
    if (turn > 100000) throw new Error(`still ${JSON.stringify(names())}`)
    await new Promise(resolve => immediate(resolve as () => void))
  }
}

let unmount = () => {}
/** Starts the app on `first` with `hrefs` over it, then stops the clock. */
async function open(hrefs: string[], first = '(tabs)'): Promise<void> {
  const tree = mountTree(
    createElement(
      BaseNavigationContainer,
      { ref: shim.navigationRef } as never,
      createElement(
        Stack.Navigator,
        { initialRouteName: first },
        ROUTES.map(name => createElement(Stack.Screen, { key: name, name: name, component: COMPONENTS[name] ?? Empty })),
      ),
    ),
  )
  unmount = tree.unmount
  // Held until the first screen is up. The one that opens and goes says that it is.
  const start = root()?.routes.length ?? 0
  shim.router.push('/settings')
  while (names().length === start) await new Promise(resolve => setTimeout(resolve, 5))
  shim.router.back()
  jest.useFakeTimers()
  for (const href of hrefs) shim.router.push(href)
  expect(names().length).toBe(start + hrefs.length)
}

beforeEach(() => {
  shim.configureRoutes([...ROUTES.map(name => ({ name: name })), { name: 'media', tabOf: '(tabs)' }])
  edit = undefined
  asked = 0
})

afterEach(() => {
  unmount()
  unmount = () => {}
  jest.useRealTimers()
  shim.resetLinksForTests()
})

describe('just after a replace', () => {
  test('back goes to the screen under the replaced one, which is gone for good', async () => {
    await open(['/units/7'])
    shim.router.dismissTo('/settings')
    expect(names()).toEqual(['(tabs)', 'units/[id]', 'settings'])
    shim.router.back()
    expect(names()).toEqual(['(tabs)'])
    pass(SETTLES_MS)
    expect(names()).toEqual(['(tabs)'])
  })

  for (const [how, call] of [
    ['dismissTo', () => shim.router.dismissTo('/settings')],
    ['a link', () => sendLink('nitroapp://settings')],
  ] as const) {
    test(`${how} to the replaced screen opens a new one, which stays`, async () => {
      shim.watchLinks()
      await open(['/settings'])
      const replaced = root()?.routes[1]?.key
      shim.router.replace('/nowhere')
      expect(names()).toEqual(['(tabs)', 'settings', '+not-found'])
      call()
      expect(names()).toEqual(['(tabs)', 'settings', '+not-found', 'settings'])
      shim.router.push('/units/7')
      pass(SETTLES_MS)
      // `dismissTo` took the not-found screen's place, and a link opens over it.
      expect(names()).toEqual(how === 'dismissTo' ? ['(tabs)', 'settings', 'units/[id]'] : ['(tabs)', '+not-found', 'settings', 'units/[id]'])
      expect(root()?.routes.some(route => route.key === replaced)).toBe(false)
    })
  }

  test('dismissTo finds the same screen lower in the stack, under the replaced one', async () => {
    await open(['/settings', '/units/7', '/settings'])
    const lower = root()?.routes[1]?.key
    shim.router.replace('/editor')
    shim.router.dismissTo('/settings')
    expect(names()).toEqual(['(tabs)', 'settings'])
    expect(root()?.routes[1]?.key).toBe(lower as string)
  })

  test('back goes nowhere when the replaced screen was the only one under it', async () => {
    await open([], 'units/[id]')
    shim.router.replace('/settings')
    expect(names()).toEqual(['units/[id]', 'settings'])
    expect(shim.router.canGoBack()).toBe(false)
    shim.router.back()
    shim.router.dismissAll()
    expect(names()).toEqual(['units/[id]', 'settings'])
    pass(SETTLES_MS)
    expect(names()).toEqual(['settings'])
  })

  test('back still goes back inside the new screen', async () => {
    await open([], 'units/[id]')
    shim.router.replace('/section')
    const inside = () => root()?.routes.at(-1)?.state?.routes.map(route => route.name)
    await until(() => inside() !== undefined)
    shim.navigationRef.dispatch(StackActions.push('section-page'))
    expect(inside()).toEqual(['section-list', 'section-page'])
    expect(shim.router.canGoBack()).toBe(true)
    shim.router.back()
    expect(inside()).toEqual(['section-list'])
    expect(names()).toEqual(['units/[id]', 'section'])
  })

  test('dismissAll stops at the new first screen', async () => {
    await open([], 'units/[id]')
    shim.router.replace('/settings')
    shim.router.push('/editor')
    shim.router.dismissAll()
    expect(names()).toEqual(['units/[id]', 'settings'])
    pass(SETTLES_MS)
    expect(names()).toEqual(['settings'])
  })

  for (const [how, call, end] of [
    ['back', () => shim.router.back(), ['(tabs)', 'units/[id]']],
    ['dismissAll', () => shim.router.dismissAll(), ['(tabs)']],
    ['dismissTo', () => shim.router.dismissTo('/units/7'), ['(tabs)', 'units/[id]']],
    ['navigate to a tab', () => shim.router.navigate('/media'), ['(tabs)']],
  ] as const) {
    test(`${how} does not ask the replaced screen, which began to hold its removal under the new one`, async () => {
      await open(['/units/7', '/editor'])
      shim.router.replace('/settings')
      await until(() => edit !== undefined)
      edit?.()
      await until(() => shim.isRemovalPrevented())
      call()
      expect(names()).toEqual([...end])
      expect(asked).toBe(0)
    })
  }
})

describe('a replaced screen the user goes back to', () => {
  test('stays when another opens over it, by the router', async () => {
    await open(['/units/7'])
    shim.router.replace('/settings')
    nativeBack()
    shim.router.push('/editor')
    pass(SETTLES_MS)
    expect(names()).toEqual(['(tabs)', 'units/[id]', 'editor'])
  })

  test('stays when another opens over it, not by the router', async () => {
    await open(['/units/7'])
    shim.router.replace('/settings')
    let told = false
    const stop = shim.navigationRef.addListener('state', () => {
      told = names().length === 2
    })
    nativeBack()
    await until(() => told)
    stop()
    shim.navigationRef.dispatch(CommonActions.navigate('editor'))
    pass(SETTLES_MS)
    expect(names()).toEqual(['(tabs)', 'units/[id]', 'editor'])
  })

  test('stays when a call for one of its tabs goes back to it', async () => {
    await open([])
    shim.router.replace('/settings')
    shim.router.navigate('/media')
    expect(names()).toEqual(['(tabs)'])
    shim.router.push('/units/7')
    pass(SETTLES_MS)
    expect(names()).toEqual(['(tabs)', 'units/[id]'])
  })

  test('is given the whole time again when it is replaced again', async () => {
    await open(['/units/7'])
    shim.router.replace('/settings')
    pass(SETTLES_MS / 2)
    nativeBack()
    shim.router.replace('/editor')
    pass(SETTLES_MS / 2)
    expect(names()).toEqual(['(tabs)', 'units/[id]', 'editor'])
    pass(SETTLES_MS / 2)
    expect(names()).toEqual(['(tabs)', 'editor'])
  })
})
