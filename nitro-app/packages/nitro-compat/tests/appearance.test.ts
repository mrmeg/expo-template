/**
 * `Appearance` in `rn/apis.ts` on a phone as iOS answers for it: NitroUI has no colour scheme
 * until the app's first window exists, and a window that opens dark reports no change.
 */
import { describe, expect, test } from 'bun:test'
import { resolve } from 'node:path'
import * as zustand from 'zustand'
import { loadRealModules } from './realModules'

type Scheme = 'light' | 'dark'

const KIT_THEME_STORE = resolve(import.meta.dir, '../../../../packages/ui/src/state/themeStore.ts')

/** A phone and the NitroUI modules that answer for it. */
function phone(scheme: Scheme, { hasWindow = false }: { hasWindow?: boolean } = {}) {
  const state = { scheme: scheme, hasWindow: hasWindow }
  const hostListeners = new Set<(scheme: Scheme) => void>()
  const standIns = {
    'nitro-ui-renderer': {
      Appearance: {
        getColorScheme(): Scheme {
          if (!state.hasWindow) throw new Error("The color scheme is unknown until the app's first window is created.")
          return state.scheme
        },
        setColorScheme() {},
        addOnColorSchemeChangedListener(listener: (scheme: Scheme) => void) {
          hostListeners.add(listener)
          return { remove: () => void hostListeners.delete(listener) }
        },
      },
      Keyboard: { dismiss: async () => {} },
      useColorScheme: () => state.scheme,
    },
    'nitro-ui-core': { Platform: { OS: 'ios' } },
    'nitro-links': { Linking: { openURL: async () => {} } },
    '@mrmeg/nitro-host': {
      AppEvents: { state: 'active', addStateListener: () => () => {}, getInitialURL: () => undefined, addURLListener: () => () => {} },
    },
    '~/rn/style': { flattenStyle: (style: unknown) => style },
  }
  /** What `src/index.tsx` hands `attachWindow`: the root view controller and the screen. */
  const root = {
    view: { getFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }), safeAreaInsets: { top: 59, right: 0, bottom: 34, left: 0 } },
    keyboardInset: 0,
    addOnSizeChangedListener: () => ({ remove() {} }),
    addOnKeyboardInsetChangedListener: () => ({ remove() {} }),
  }
  const screen = { size: { width: 390, height: 844 }, displayScale: 3 }
  return {
    state: state,
    standIns: standIns,
    root: root as never,
    screen: screen,
    /** NitroUI reporting a change, as it does when the phone or the app switches scheme. */
    report(next: Scheme) {
      state.scheme = next
      for (const listener of [...hostListeners]) listener(next)
    },
    hostListenerCount: () => hostListeners.size,
  }
}

async function load(device: ReturnType<typeof phone>) {
  return loadRealModules<{ apis: typeof import('../src/rn/apis'); window: typeof import('../src/rn/window') }>(
    { apis: '~/rn/apis', window: '~/rn/window' },
    { standIns: device.standIns },
  )
}

/** A consumer as a theme store is one: it asks once, then listens. */
function consumer(Appearance: typeof import('../src/rn/apis').Appearance) {
  const first = Appearance.getColorScheme()
  const heard: Scheme[] = []
  const subscription = Appearance.addChangeListener(({ colorScheme }) => heard.push(colorScheme))
  return { first: first, heard: heard, subscription: subscription }
}

const nextTurn = () => new Promise(resolve => setTimeout(resolve, 0))

describe('a dark phone whose scheme is asked for before the window exists', () => {
  test('is answered light, and the listener is told dark when the window is attached', async () => {
    const device = phone('dark')
    const { apis, window } = await load(device)
    const store = consumer(apis.Appearance)
    expect(store.first).toBe('light')

    device.state.hasWindow = true
    window.attachWindow(device.root, device.screen)

    expect(store.heard).toEqual(['dark'])
    expect(apis.Appearance.getColorScheme()).toBe('dark')
  })

  test('the listener is told once when NitroUI reports the same change, and once for each later one', async () => {
    const device = phone('dark')
    const { apis, window } = await load(device)
    const store = consumer(apis.Appearance)
    device.state.hasWindow = true
    window.attachWindow(device.root, device.screen)

    device.report('dark')
    expect(store.heard).toEqual(['dark'])
    device.report('light')
    device.report('dark')
    expect(store.heard).toEqual(['dark', 'light', 'dark'])
  })

  test('a change NitroUI reports first is not repeated when the window is attached', async () => {
    const device = phone('dark')
    const { apis, window } = await load(device)
    const store = consumer(apis.Appearance)

    device.state.hasWindow = true
    device.report('dark')
    window.attachWindow(device.root, device.screen)

    expect(store.heard).toEqual(['dark'])
  })

  test('is asked for again on the next turn when NitroUI cannot answer until the window is shown', async () => {
    const device = phone('dark')
    const { apis, window } = await load(device)
    const store = consumer(apis.Appearance)

    // The root callback attaches the window; NitroUI makes it visible after the callback returns.
    window.attachWindow(device.root, device.screen)
    expect(store.heard).toEqual([])
    device.state.hasWindow = true
    await nextTurn()

    expect(store.heard).toEqual(['dark'])
  })

  test('every listener is told, and a removed one is not', async () => {
    const device = phone('dark')
    const { apis, window } = await load(device)
    const kept = consumer(apis.Appearance)
    const removed = consumer(apis.Appearance)
    removed.subscription.remove()
    expect(device.hostListenerCount()).toBe(1)

    device.state.hasWindow = true
    window.attachWindow(device.root, device.screen)

    expect(kept.heard).toEqual(['dark'])
    expect(removed.heard).toEqual([])
  })
})

describe('a phone that switches scheme while nothing here follows it', () => {
  test('before the first listener: the scheme an earlier attach found was told to nobody', async () => {
    const device = phone('dark')
    const { apis, window } = await load(device)
    expect(apis.Appearance.getColorScheme()).toBe('light')
    device.state.hasWindow = true
    window.attachWindow(device.root, device.screen)
    device.report('light')

    const store = consumer(apis.Appearance)
    expect(store.first).toBe('light')
    device.report('dark')
    expect(store.heard).toEqual(['dark'])
  })

  test('between two windows: the listener is told when the second is attached, and of the next switch', async () => {
    const device = phone('dark')
    const { apis, window } = await load(device)
    const store = consumer(apis.Appearance)
    device.state.hasWindow = true
    const detach = window.attachWindow(device.root, device.screen)
    expect(store.heard).toEqual(['dark'])

    detach()
    device.state.scheme = 'light'
    window.attachWindow(device.root, device.screen)
    expect(store.heard).toEqual(['dark', 'light'])
    device.report('dark')
    expect(store.heard).toEqual(['dark', 'light', 'dark'])
  })

  test('between two windows, when the first answer was right and nothing had been told', async () => {
    const device = phone('light')
    const { apis, window } = await load(device)
    const store = consumer(apis.Appearance)
    device.state.hasWindow = true
    const detach = window.attachWindow(device.root, device.screen)

    detach()
    device.state.scheme = 'dark'
    window.attachWindow(device.root, device.screen)
    expect(store.heard).toEqual(['dark'])
  })

  test('between two windows, when NitroUI cannot answer for the second until it is shown', async () => {
    const device = phone('dark')
    const { apis, window } = await load(device)
    const store = consumer(apis.Appearance)
    device.state.hasWindow = true
    const detach = window.attachWindow(device.root, device.screen)

    detach()
    device.state.scheme = 'light'
    device.state.hasWindow = false
    window.attachWindow(device.root, device.screen)
    expect(store.heard).toEqual(['dark'])
    device.state.hasWindow = true
    await nextTurn()
    expect(store.heard).toEqual(['dark', 'light'])
  })
})

test('a listener removed by another one during a change is not told of it', async () => {
  const device = phone('light', { hasWindow: true })
  const { apis } = await load(device)
  const heard: string[] = []
  apis.Appearance.addChangeListener(() => {
    heard.push('first')
    second.remove()
  })
  const second = apis.Appearance.addChangeListener(() => heard.push('second'))
  apis.Appearance.addChangeListener(() => heard.push('third'))

  device.report('dark')
  expect(heard).toEqual(['first', 'third'])
})

describe('nothing is told', () => {
  test('on a light phone, where the answer before the window was right', async () => {
    const device = phone('light')
    const { apis, window } = await load(device)
    const store = consumer(apis.Appearance)

    device.state.hasWindow = true
    window.attachWindow(device.root, device.screen)
    await nextTurn()

    expect(store.first).toBe('light')
    expect(store.heard).toEqual([])
  })

  test('when NitroUI answered for itself from the start, as on Android', async () => {
    const device = phone('dark', { hasWindow: true })
    const { apis, window } = await load(device)
    const store = consumer(apis.Appearance)

    window.attachWindow(device.root, device.screen)
    await nextTurn()

    expect(store.first).toBe('dark')
    expect(store.heard).toEqual([])
  })
})

describe("the kit's theme store, which reads the scheme while the bundle loads", () => {
  test('follows a dark phone once the window is attached, with nothing else called', async () => {
    const device = phone('dark')
    const { window, store } = await loadRealModules<{
      window: typeof import('../src/rn/window')
      store: { useThemeStore: { getState(): { userTheme: string; systemTheme: Scheme } } }
    }>(
      { window: '~/rn/window', store: KIT_THEME_STORE },
      {
        standIns: {
          ...device.standIns,
          zustand: { create: zustand.create },
          '@react-native-async-storage/async-storage': {
            default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
          },
        },
        aliases: { 'react-native': '~/rn/apis' },
      },
    )
    expect(store.useThemeStore.getState().systemTheme).toBe('light')

    device.state.hasWindow = true
    window.attachWindow(device.root, device.screen)
    expect(store.useThemeStore.getState().systemTheme).toBe('dark')

    device.report('light')
    expect(store.useThemeStore.getState().systemTheme).toBe('light')
  })
})
