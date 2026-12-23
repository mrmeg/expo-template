/**
 * `shims/react-native-safe-area-context.tsx`: the window's insets by default, and the insets an
 * app sets for part of the tree with the library's own `SafeAreaInsetsContext.Provider`, as an
 * app does that draws its own bar under the stack, on the home indicator.
 */
import { beforeAll, describe, expect, test } from 'bun:test'
import { createContext, createElement, type ReactNode } from 'react'
import { loadRealModules } from './realModules'
import { mountTree } from './renderTree'

type Insets = { top: number; right: number; bottom: number; left: number }

/** An iPhone with an island and a home indicator. */
const WINDOW: Insets = { top: 59, right: 0, bottom: 34, left: 0 }
/** The closest view controller's: a stack screen under its navigation bar, which covers the top. */
const SCREEN: Insets = { top: 0, right: 0, bottom: 34, left: 0 }
/** What the app sets for the screens above its own bar. */
const ABOVE_BAR: Insets = { ...WINDOW, bottom: 0 }

const windowController = {
  view: {
    safeAreaInsets: WINDOW,
    getFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
    appendChild() {},
    removeChild() {},
  },
  keyboardInset: 0,
  addOnSizeChangedListener: () => ({ remove() {} }),
  addOnKeyboardInsetChangedListener: () => ({ remove() {} }),
  addOnSafeAreaInsetsChangedListener: () => ({ remove() {} }),
}

const ViewControllerContext = createContext<unknown>(undefined)

let shim: typeof import('../src/shims/react-native-safe-area-context')
let portal: typeof import('../src/rn/portal')

beforeAll(async () => {
  // `WindowPortal` sizes its view through NitroUI's layout global.
  ;(globalThis as Record<string, unknown>).nitroLayout = { NLSetWidth() {}, NLSetHeight() {}, NLPoint: 0 }
  const loaded = await loadRealModules<{
    shim: typeof import('../src/shims/react-native-safe-area-context')
    portal: typeof import('../src/rn/portal')
    window: typeof import('../src/rn/window')
  }>(
    { shim: '~/shims/react-native-safe-area-context', portal: '~/rn/portal', window: '~/rn/window' },
    {
      standIns: {
        'nitro-ui-renderer': {
          useSafeAreaInsets: () => SCREEN,
          useRootContext: () => windowController,
          getViewLayoutNode: () => ({}),
          ViewControllerContext: ViewControllerContext,
        },
        'nitro-ui-renderer/hybrids': { Application: { createView: () => ({ isUserInteractionEnabled: true }) } },
        // The renderer's portal draws elsewhere on screen; the React tree is the same, so it renders in place here.
        'nitro-ui-renderer-internal/RendererContext': {
          RendererContext: createContext({ createPortal: (children: ReactNode) => children }),
        },
        '~/rn/direct': { addLayoutRoot: () => () => {} },
        '~/rn/View': { View: (props: { children?: ReactNode }) => createElement('View', props) },
      },
    },
  )
  shim = loaded.shim
  portal = loaded.portal
  loaded.window.attachWindow(windowController as never, { size: { width: 390, height: 844 }, displayScale: 3 })
})

/** Renders `around(reader)` and gives what the reader's hook returned. */
function read<Value>(hook: () => Value, around: (reader: ReactNode) => ReactNode = reader => reader): Value {
  let seen: Value | undefined
  function Reader() {
    seen = hook()
    return null
  }
  mountTree(around(createElement(Reader))).unmount()
  return seen as Value
}

const withInsets = (value: Insets | null) => (children: ReactNode) => createElement(shim.SafeAreaInsetsContext.Provider, { value: value }, children)

describe('useSafeAreaInsets', () => {
  test("answers with the window's insets when none are set", () => {
    expect(read(() => shim.useSafeAreaInsets())).toEqual(WINDOW)
  })

  test('answers with the insets set above it', () => {
    expect(read(() => shim.useSafeAreaInsets(), withInsets(ABOVE_BAR))).toEqual(ABOVE_BAR)
  })

  test('follows the set insets as they change, and the window again when they are taken away', () => {
    const seen: Insets[] = []
    function Reader() {
      seen.push(shim.useSafeAreaInsets())
      return null
    }
    const tree = mountTree(withInsets(ABOVE_BAR)(createElement(Reader)))
    tree.rerender(withInsets(WINDOW)(createElement(Reader)))
    tree.rerender(withInsets(null)(createElement(Reader)))
    tree.unmount()
    expect(seen.map(insets => insets.bottom)).toEqual([0, 34, 34])
  })

  test('the closest provider wins', () => {
    const inner: Insets = { top: 0, right: 0, bottom: 12, left: 0 }
    expect(read(() => shim.useSafeAreaInsets(), reader => withInsets(ABOVE_BAR)(withInsets(inner)(reader)))).toEqual(inner)
  })
})

describe('SafeAreaProvider', () => {
  test('passes set insets through, and its initialMetrics are not taken for insets', () => {
    const zeros = { insets: { top: 0, right: 0, bottom: 0, left: 0 }, frame: { x: 0, y: 0, width: 0, height: 0 } }
    const provider = (children: ReactNode) => createElement(shim.SafeAreaProvider, { initialMetrics: zeros }, children)
    expect(read(() => shim.useSafeAreaInsets(), provider)).toEqual(WINDOW)
    expect(read(() => shim.useSafeAreaInsets(), reader => withInsets(ABOVE_BAR)(provider(reader)))).toEqual(ABOVE_BAR)
  })
})

describe('useSafeAreaFrame', () => {
  test("answers with the window's frame, or the frame set above it", () => {
    const frame = { x: 0, y: 0, width: 390, height: 761 }
    expect(read(() => shim.useSafeAreaFrame())).toEqual({ x: 0, y: 0, width: 390, height: 844 })
    expect(read(() => shim.useSafeAreaFrame(), reader => createElement(shim.SafeAreaFrameContext.Provider, { value: frame }, reader))).toEqual(frame)
  })
})

describe('SafeAreaView', () => {
  function paddingOf(around: (view: ReactNode) => ReactNode = view => view, edges?: readonly ('top' | 'right' | 'bottom' | 'left')[]) {
    const tree = mountTree(around(createElement(shim.SafeAreaView, { edges: edges })))
    const view = tree.container.children[0] as { props: { style: [Record<string, number>, unknown] } }
    const padding = view.props.style[0]
    tree.unmount()
    return padding
  }

  test("pads by the closest view controller's insets when none are set", () => {
    expect(paddingOf()).toEqual({ paddingTop: 0, paddingRight: 0, paddingBottom: 34, paddingLeft: 0 })
  })

  test('does not pad again an edge the set insets leave out', () => {
    expect(paddingOf(withInsets(ABOVE_BAR))).toEqual({ paddingTop: 0, paddingRight: 0, paddingBottom: 0, paddingLeft: 0 })
  })

  test("never pads more than its own view controller's insets, whatever is set", () => {
    // The set insets carry the window's top; under a navigation bar the screen's own is none.
    expect(paddingOf(withInsets(WINDOW)).paddingTop).toBe(0)
  })

  test('leaves out the edges it is not asked for', () => {
    expect(paddingOf(view => view, ['top']).paddingBottom).toBe(0)
  })
})

describe('an overlay that covers the window', () => {
  test('useOverlayInsets answers for the window under set insets', () => {
    expect(read(() => portal.useOverlayInsets(), withInsets(ABOVE_BAR))).toEqual(WINDOW)
  })

  test('inside WindowPortal, set insets and a set frame do not apply', () => {
    const frame = { x: 0, y: 0, width: 390, height: 761 }
    const inOverlay = (reader: ReactNode) =>
      withInsets(ABOVE_BAR)(
        createElement(shim.SafeAreaFrameContext.Provider, { value: frame }, createElement(portal.WindowPortal, null, reader)),
      )
    expect(read(() => shim.useSafeAreaInsets(), inOverlay)).toEqual(WINDOW)
    expect(read(() => shim.useSafeAreaFrame(), inOverlay)).toEqual({ x: 0, y: 0, width: 390, height: 844 })
  })

  test('insets set inside the overlay apply there', () => {
    const sheet: Insets = { top: 0, right: 0, bottom: 20, left: 0 }
    const inOverlay = (reader: ReactNode) => withInsets(ABOVE_BAR)(createElement(portal.WindowPortal, null, withInsets(sheet)(reader)))
    expect(read(() => shim.useSafeAreaInsets(), inOverlay)).toEqual(sheet)
  })
})
