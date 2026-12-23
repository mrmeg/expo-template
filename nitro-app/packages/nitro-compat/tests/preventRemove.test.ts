/**
 * `usePreventRemove` from the `expo-router` shim, on React Navigation's own stack router with
 * nothing native under it: which screens are in the stack, and when the held one is asked.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import * as ReactNavigationCore from '@react-navigation/core'
import { createContext, createElement, Fragment, StrictMode, useLayoutEffect, useState, type ReactNode } from 'react'
import { loadRealModules } from './realModules'
import { mountTree } from './renderTree'

const { BaseNavigationContainer, StackRouter, TabRouter, createNavigatorFactory, useNavigationBuilder } = ReactNavigationCore

type Router = typeof import('../src/shims/expo-router/index')
let shim: Router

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
          Linking: { getInitialURL: async () => null, addEventListener: () => ({ remove() {} }) },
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

// --- A stack whose second screen is an editor ---------------------------------------------------

/** The editor on screen: what a user does there, and what it was asked. */
const editor = {
  asked: [] as string[],
  /** Types something. Set while the editor is mounted: the stack has its route before that. */
  edit: undefined as (() => void) | undefined,
  /** The answer to "Discard changes?", given later, as from an alert. */
  discard: undefined as (() => void) | undefined,
  /** Answers yes inside the callback. */
  discardAtOnce: false,
  allowLeaving: () => {},
}

function Editor() {
  const [changed, setChanged] = useState(false)
  useLayoutEffect(() => {
    editor.edit = () => setChanged(true)
    return () => {
      editor.edit = undefined
    }
  }, [])
  editor.allowLeaving = shim.usePreventRemove(changed, ({ data, repeat }) => {
    editor.asked.push(data.action.type)
    if (editor.discardAtOnce) repeat()
    else editor.discard = repeat
  })
  return null
}

function navigator(router: unknown) {
  return function TestNavigator(props: Record<string, unknown>) {
    const { state, descriptors, NavigationContent } = useNavigationBuilder(router as never, props as never)
    return createElement(
      NavigationContent,
      null,
      state.routes.map(route => createElement(Fragment, { key: route.key }, descriptors[route.key]!.render())),
    )
  }
}
type Built = { Navigator: (props: Record<string, unknown>) => ReactNode; Screen: (props: Record<string, unknown>) => ReactNode }
const Stack = createNavigatorFactory(navigator(StackRouter) as never)() as unknown as Built
const Tabs = createNavigatorFactory(navigator(TabRouter) as never)() as unknown as Built

const Empty = () => null
/** A screen that holds tabs, with the editor in one of them. */
function Workspace() {
  return createElement(Tabs.Navigator, null, createElement(Tabs.Screen, { name: 'workspace/draft', component: Editor }))
}

const ROUTES = ['(tabs)', 'units/[id]', 'editor', 'workspace', 'settings']
const COMPONENTS: Record<string, () => ReactNode> = { editor: Editor, workspace: Workspace }

let unmount = () => {}
const names = () => shim.navigationRef.getRootState()?.routes.map(route => route.name) ?? []
const top = () => shim.navigationRef.getRootState()?.routes.at(-1)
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

/** Starts the app and opens `hrefs`, one over another. */
async function open(hrefs: string[], strict = false): Promise<void> {
  const app = createElement(
    BaseNavigationContainer,
    { ref: shim.navigationRef } as never,
    createElement(
      Stack.Navigator,
      { initialRouteName: '(tabs)' },
      ROUTES.map(name => createElement(Stack.Screen, { key: name, name: name, component: COMPONENTS[name] ?? Empty })),
    ),
  )
  const tree = mountTree(strict ? createElement(StrictMode, null, app) : app)
  unmount = tree.unmount
  for (const [index, href] of hrefs.entries()) {
    shim.router.push(href)
    await until(() => names().length === index + 2)
  }
}

/** Types something in the editor, and waits for the screen to be held. */
async function edit(): Promise<void> {
  await until(() => editor.edit !== undefined)
  editor.edit?.()
  await until(() => shim.isRemovalPrevented())
}

beforeEach(() => {
  shim.configureRoutes(ROUTES.map(name => ({ name: name })))
  editor.asked = []
  editor.discard = undefined
  editor.discardAtOnce = false
})

afterEach(() => {
  unmount()
  unmount = () => {}
  expect(shim.isRemovalPrevented()).toBe(false)
})

describe('a screen with nothing to lose', () => {
  test('goes without being asked', async () => {
    await open(['/editor'])
    expect(shim.isRemovalPrevented()).toBe(false)
    shim.router.back()
    expect(names()).toEqual(['(tabs)'])
    expect(editor.asked).toEqual([])
  }, 30000)
})

describe('a held screen', () => {
  test('stays on back, and goes when the user lets it', async () => {
    await open(['/editor'])
    await edit()
    shim.router.back()
    expect(names()).toEqual(['(tabs)', 'editor'])
    expect(editor.asked).toEqual(['GO_BACK'])

    editor.discard?.()
    expect(names()).toEqual(['(tabs)'])
    expect(editor.asked).toEqual(['GO_BACK'])
  }, 30000)

  test('is asked again on the next back when the user stays', async () => {
    await open(['/editor'])
    await edit()
    shim.router.back()
    shim.router.back()
    expect(names()).toEqual(['(tabs)', 'editor'])
    expect(editor.asked).toEqual(['GO_BACK', 'GO_BACK'])
  }, 30000)

  test('can be let go inside the callback', async () => {
    editor.discardAtOnce = true
    await open(['/editor'])
    await edit()
    shim.router.back()
    expect(names()).toEqual(['(tabs)'])
    expect(editor.asked).toEqual(['GO_BACK'])
  }, 30000)

  test('leaves without being asked once what the hook returned is called', async () => {
    await open(['/editor'])
    await edit()
    editor.allowLeaving()
    expect(shim.isRemovalPrevented()).toBe(false)
    shim.router.back()
    expect(names()).toEqual(['(tabs)'])
    expect(editor.asked).toEqual([])
  }, 30000)

  test('is not asked when a screen opens over it', async () => {
    await open(['/editor'])
    await edit()
    shim.router.push('/settings')
    await until(() => names().length === 3)
    expect(editor.asked).toEqual([])
  }, 30000)

  test('is asked in Strict Mode too, once', async () => {
    await open(['/editor'], true)
    await edit()
    shim.router.back()
    expect(names()).toEqual(['(tabs)', 'editor'])
    expect(editor.asked).toEqual(['GO_BACK'])
  }, 30000)

  test('stays on dismissAll', async () => {
    await open(['/units/7', '/editor'])
    await edit()
    shim.router.dismissAll()
    expect(names()).toEqual(['(tabs)', 'units/[id]', 'editor'])
    editor.discard?.()
    expect(names()).toEqual(['(tabs)'])
  }, 30000)
})

describe('replace, which is a push and then the old screen taken out', () => {
  test('asks before the new screen opens, and opens nothing if the user stays', async () => {
    await open(['/editor'])
    await edit()
    shim.router.replace('/settings')
    expect(names()).toEqual(['(tabs)', 'editor'])
    expect(editor.asked).toEqual(['REPLACE'])
    await pause(REPLACED_MS)
    expect(names()).toEqual(['(tabs)', 'editor'])
    expect(editor.asked).toEqual(['REPLACE'])
  }, 30000)

  test('replaces when the user lets the screen go, and does not ask twice', async () => {
    await open(['/editor'])
    await edit()
    shim.router.replace('/settings')
    editor.discard?.()
    await until(() => names().includes('settings') && !names().includes('editor'))
    expect(names()).toEqual(['(tabs)', 'settings'])
    expect(editor.asked).toEqual(['REPLACE'])
  }, 30000)

  test('takes the old screen out even if it changes under the new one', async () => {
    await open(['/editor'])
    shim.router.replace('/settings')
    expect(names()).toEqual(['(tabs)', 'editor', 'settings'])
    await edit()
    await until(() => !names().includes('editor'))
    expect(names()).toEqual(['(tabs)', 'settings'])
    expect(editor.asked).toEqual([])
  }, 30000)

  test('asks a screen inside the one it replaces', async () => {
    await open(['/workspace'])
    await edit()
    shim.router.replace('/settings')
    expect(names()).toEqual(['(tabs)', 'workspace'])
    expect(editor.asked).toEqual(['REPLACE'])
    editor.discard?.()
    await until(() => names().includes('settings') && !names().includes('workspace'))
    expect(names()).toEqual(['(tabs)', 'settings'])
  }, 30000)
})

describe('dismissTo a screen lower in the stack', () => {
  test('stays, then goes back with the href\'s other params', async () => {
    await open(['/units/7', '/editor'])
    await edit()
    shim.router.dismissTo('/units/7?tab=notes')
    expect(names()).toEqual(['(tabs)', 'units/[id]', 'editor'])
    expect(editor.asked).toEqual(['POP'])

    editor.discard?.()
    expect(names()).toEqual(['(tabs)', 'units/[id]'])
    expect(top()?.params).toEqual({ id: '7', tab: 'notes' })
    expect(editor.asked).toEqual(['POP'])
  }, 30000)
})

describe('subscribeRemovalPrevented', () => {
  test('tells when a screen starts and stops being held, and nothing after it is removed', async () => {
    await open(['/editor'])
    const heard: boolean[] = []
    const stop = shim.subscribeRemovalPrevented(() => heard.push(shim.isRemovalPrevented()))
    await edit()
    expect(heard).toEqual([true])
    shim.router.back()
    editor.discard?.()
    expect(heard).toEqual([true, false])
    stop()
    await until(() => editor.edit === undefined)
    shim.router.push('/editor')
    await until(() => names().length === 2)
    await edit()
    expect(heard).toEqual([true, false])
  }, 30000)
})
