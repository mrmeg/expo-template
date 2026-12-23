/**
 * The colour of a native header button that names none, on React Navigation's own stack router:
 * the `headerTintColor` its screen ends up with, wherever that was set.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import * as ReactNavigationCore from '@react-navigation/core'
import { createContext, createElement, Fragment, useLayoutEffect, useState, type ReactNode } from 'react'
import { loadRealModules } from './realModules'
import { mountTree } from './renderTree'

const { BaseNavigationContainer, StackRouter, createNavigatorFactory, useNavigationBuilder } = ReactNavigationCore

type Router = typeof import('../src/shims/expo-router/index')
let shim: Router

const RED = '#ff0000'
const GREEN = '#00ff00'
const BLUE = '#0000ff'

const ViewControllerContext = createContext<{ view: string } | undefined>(undefined)
const theme = { colorOverrides: {}, shapeOverrides: {}, treatmentOverrides: {}, fontOverrides: {} }

/** Each colour the platform was given for a button, in order, by screen and side. `none` is no colour. */
let drawn: Record<string, string[]> = {}
const last = (key: string) => drawn[key]?.at(-1)

beforeAll(async () => {
  const loaded = await loadRealModules<{ shim: Router }>(
    { shim: '~/shims/expo-router/index' },
    {
      standIns: {
        '@react-navigation/core': { ...ReactNavigationCore },
        'nitro-ui-renderer': { ViewControllerContext: ViewControllerContext },
        '@mrmeg/nitro-host': {
          AppEvents: { state: 'active', addStateListener: () => () => {} },
          setHeaderButtons(view: string, side: string, buttons: { tintColor?: string }[]) {
            for (const button of buttons) (drawn[`${view} ${side}`] ??= []).push(button.tintColor ?? 'none')
          },
          clearHeaderButtons(view: string, side: string) {
            (drawn[`${view} ${side}`] ??= []).push('cleared')
          },
        },
        '@mrmeg/expo-ui/state/themeStore': { useThemeStore: { getState: () => theme, subscribe: () => () => {} } },
        '~/rn/apis': {
          Linking: { getInitialURL: async () => null, addEventListener: () => ({ remove() {} }) },
          Platform: { OS: 'android' },
        },
        // The colour as it was written, so that a failure names it.
        '~/rn/native': { rgba: (color: unknown) => color },
        '~/rn/style': { flattenStyle: (style: unknown) => style },
        '~/rn/Text': { Text: 'Text' },
      },
    },
  )
  shim = loaded.shim
})

/** NitroUI's stack, as far as a header is concerned: each screen has a view controller of its own. */
function TestStack(props: Record<string, unknown>) {
  const { state, descriptors, NavigationContent } = useNavigationBuilder(StackRouter as never, props as never)
  return createElement(
    NavigationContent,
    null,
    state.routes.map(route => createElement(
      ViewControllerContext.Provider,
      { key: route.key, value: { view: route.name } },
      createElement(Fragment, null, descriptors[route.key]!.render()),
    )),
  )
}
const Stack = createNavigatorFactory(TestStack as never)() as unknown as {
  Navigator: (props: Record<string, unknown>) => ReactNode
  Screen: (props: Record<string, unknown>) => ReactNode
}

const Save = () => createElement('Button', { title: 'Save', onPress() {} })
const save = () => Save()

/** A screen that sets a header button with `<Stack.Screen options>`, once it has loaded. */
let own: Record<string, unknown> = {}
let finishLoading: (() => void) | undefined
let loadsFirst = false
function Declares() {
  const [loading, setLoading] = useState(loadsFirst)
  finishLoading = () => setLoading(false)
  return loading ? null : createElement(shim.Stack.Screen, { options: { headerRight: save, ...own } })
}

/** A screen that sets one with `navigation.setOptions`. */
let setOptions: (options: Record<string, unknown>) => void = () => {}
function Sets() {
  const navigation = shim.useNavigation<{ setOptions(options: Record<string, unknown>): void }>()
  setOptions = navigation.setOptions
  useLayoutEffect(() => {
    navigation.setOptions({ headerRight: save, headerLeft: save, ...own })
  }, [navigation])
  return null
}
const Empty = () => null

let tree: ReturnType<typeof mountTree> | undefined
/** The app, with the tint its stack gives every screen, and the one it gives `declares` alone. */
function app(stackTint: string | undefined, screenTint?: string, first = 'home') {
  return createElement(
    BaseNavigationContainer,
    { ref: shim.navigationRef } as never,
    createElement(
      Stack.Navigator,
      { initialRouteName: first, screenOptions: { headerTintColor: stackTint } },
      createElement(Stack.Screen, { name: 'home', component: Empty }),
      createElement(Stack.Screen, { name: 'declares', component: Declares, options: screenTint === undefined ? {} : { headerTintColor: screenTint } }),
      createElement(Stack.Screen, { name: 'sets', component: Sets }),
      createElement(Stack.Screen, { name: 'over', component: Empty }),
    ),
  )
}

async function until(check: () => boolean, what: string): Promise<void> {
  const started = Date.now()
  while (!check()) {
    if (Date.now() - started > 15000) throw new Error(`${what}: ${JSON.stringify(drawn)}`)
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}
const names = () => shim.navigationRef.getRootState()?.routes.map(route => route.name) ?? []
async function open(name: string): Promise<void> {
  shim.router.push(`/${name}`)
  await until(() => names().at(-1) === name, `opening ${name}`)
}

beforeEach(() => {
  shim.configureRoutes(['home', 'declares', 'sets', 'over'].map(name => ({ name: name })))
  drawn = {}
  own = {}
  loadsFirst = false
})
afterEach(() => {
  tree?.unmount()
  tree = undefined
})

describe('a header button with no colour of its own', () => {
  test('takes the tint its stack gives every screen', async () => {
    tree = mountTree(app(RED))
    await open('declares')
    await until(() => last('declares right') === RED, 'declared')
    await open('sets')
    await until(() => last('sets right') === RED && last('sets left') === RED, 'set')
  }, 30000)

  test('takes the tint its screen was registered with over the stack\'s', async () => {
    tree = mountTree(app(RED, GREEN))
    await open('declares')
    await until(() => last('declares right') === GREEN, 'declared')
  }, 30000)

  test('takes the tint given with it over both, from the first draw', async () => {
    own = { headerTintColor: BLUE }
    tree = mountTree(app(RED, GREEN))
    await open('declares')
    await until(() => last('declares right') === BLUE, 'declared')
    await open('sets')
    await until(() => last('sets right') === BLUE, 'set')
    // Settled: nothing puts the stack's colour back.
    await new Promise(resolve => setTimeout(resolve, 50))
    expect([...new Set([...drawn['declares right']!, ...drawn['sets right']!, ...drawn['sets left']!])]).toEqual([BLUE])
  }, 30000)

  test('takes it on the first screen of the app too', async () => {
    tree = mountTree(app(RED, undefined, 'declares'))
    await until(() => last('declares right') === RED, 'declared')
    tree.unmount()
    tree = mountTree(app(RED, undefined, 'sets'))
    await until(() => last('sets right') === RED && last('sets left') === RED, 'set')
  }, 30000)

  test('has it from the first draw when the button comes after the screen has loaded', async () => {
    loadsFirst = true
    tree = mountTree(app(RED))
    await open('declares')
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(drawn['declares right']).toBeUndefined()
    finishLoading?.()
    await until(() => last('declares right') !== undefined, 'loaded')
    expect(drawn['declares right']).toEqual([RED])
  }, 30000)

  test('is left to the platform when no tint is set anywhere', async () => {
    tree = mountTree(app(undefined))
    await open('declares')
    await open('sets')
    await until(() => last('sets left') !== undefined, 'set')
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(drawn).toEqual({ 'declares right': ['none'], 'sets right': ['none'], 'sets left': ['none'] })
  }, 30000)
})

describe('when the tint changes', () => {
  test('the buttons on screen change with it', async () => {
    tree = mountTree(app(RED))
    await open('declares')
    await until(() => last('declares right') === RED, 'declared')
    tree.rerender(app(GREEN))
    await until(() => last('declares right') === GREEN, 'declared, changed')
    await open('sets')
    await until(() => last('sets right') === GREEN, 'set')
    tree.rerender(app(BLUE))
    await until(() => last('sets right') === BLUE && last('sets left') === BLUE, 'set, changed')
    // By the screen itself, with no button in the call.
    setOptions({ headerTintColor: RED })
    await until(() => last('sets right') === RED && last('sets left') === RED, 'set by the screen')
  }, 30000)

  test('a screen under another has the new one when it is in front again', async () => {
    tree = mountTree(app(RED))
    await open('sets')
    await until(() => last('sets right') === RED, 'set')
    await open('over')
    tree.rerender(app(GREEN))
    shim.router.back()
    await until(() => last('sets right') === GREEN && last('sets left') === GREEN, 'in front again')
  }, 30000)

  test('a button that was taken out does not come back', async () => {
    tree = mountTree(app(RED))
    await open('sets')
    await until(() => last('sets right') === RED, 'set')
    setOptions({ headerRight: undefined })
    expect(last('sets right')).toBe('cleared')
    tree.rerender(app(GREEN))
    await until(() => last('sets left') === GREEN, 'the other side changed')
    expect(last('sets right')).toBe('cleared')
  }, 30000)
})
