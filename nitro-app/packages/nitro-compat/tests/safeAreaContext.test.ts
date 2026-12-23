/**
 * `shims/react-native-safe-area-context.tsx`: the window's insets by default, and the insets an
 * app sets for part of the tree with the library's own `SafeAreaInsetsContext.Provider`, as an
 * app does that draws its own bar under the stack, on the home indicator.
 */
import { afterEach, beforeAll, describe, expect, test } from 'bun:test'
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

/** What NitroUI answers for the closest view controller. A test of another screen sets it and puts it back. */
let screen: Insets = SCREEN

const sizeListeners = new Set<(size: { width: number; height: number }) => void>()
/** The window changing size, as it does when the phone turns. */
const resizeWindow = (width: number, height: number) => {
  for (const listener of [...sizeListeners]) listener({ width: width, height: height })
}

const windowController = {
  view: {
    safeAreaInsets: WINDOW,
    getFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
    appendChild() {},
    removeChild() {},
  },
  keyboardInset: 0,
  addOnSizeChangedListener: (listener: (size: { width: number; height: number }) => void) => {
    sizeListeners.add(listener)
    return { remove: () => void sizeListeners.delete(listener) }
  },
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
          useSafeAreaInsets: () => screen,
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
        '~/rn/unsupported': { noteUnsupported() {} },
        // The props are read as they reach `View`, `ref` among them, which React would take off a host element.
        '~/rn/View': { View: ({ ref, ...props }: Record<string, unknown>) => createElement('View', { ...props, viewRef: ref }) },
      },
    },
  )
  shim = loaded.shim
  portal = loaded.portal
  loaded.window.attachWindow(windowController as never, { size: { width: 390, height: 844 }, displayScale: 3 })
})

afterEach(() => {
  screen = SCREEN
  resizeWindow(390, 844)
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

  test('is one object until the window changes size, and then the new size', () => {
    const seen: unknown[] = []
    function Reader() {
      seen.push(shim.useSafeAreaFrame())
      return null
    }
    const tree = mountTree(createElement(Reader))
    tree.rerender(createElement(Reader))
    expect(seen.length).toBe(2)
    expect(seen[1]).toBe(seen[0])

    resizeWindow(844, 390)
    tree.rerender(createElement(Reader))
    expect(seen.at(-1)).toEqual({ x: 0, y: 0, width: 844, height: 390 })
    tree.unmount()
  })

  test('renders its reader again when the window changes size', async () => {
    const seen: number[] = []
    function Reader() {
      seen.push(shim.useSafeAreaFrame().width)
      return null
    }
    const tree = mountTree(createElement(Reader))
    resizeWindow(844, 390)
    await new Promise(resolve => setTimeout(resolve, 0))
    tree.unmount()
    expect(seen).toEqual([390, 844])
  })
})

describe('SafeAreaView', () => {
  type Style = Record<string, unknown>
  type Around = (view: ReactNode) => ReactNode

  /** The props the shim's `View` gets for `props`. */
  function viewProps(props: Record<string, unknown> = {}, around: Around = view => view): Record<string, unknown> {
    const tree = mountTree(around(createElement(shim.SafeAreaView, props)))
    const view = tree.container.children[0] as { props: Record<string, unknown> }
    tree.unmount()
    return view.props
  }

  const flatten = (style: unknown): Style =>
    Array.isArray(style) ? Object.assign({}, ...style.map(flatten)) : ((style || {}) as Style)

  /** The style, flattened as `View` flattens it: only what was written. */
  const styleOf = (props?: Record<string, unknown>, around?: Around) => flatten(viewProps(props, around).style)

  /** What each edge lays out at: the edge's own value, else its axis's, else the shorthand's. */
  function edges(style: Style, kind: 'padding' | 'margin' = 'padding') {
    const all = style[kind] ?? 0
    const vertical = style[`${kind}Vertical`] ?? all
    const horizontal = style[`${kind}Horizontal`] ?? all
    return {
      top: style[`${kind}Top`] ?? vertical,
      right: style[`${kind}Right`] ?? horizontal,
      bottom: style[`${kind}Bottom`] ?? vertical,
      left: style[`${kind}Left`] ?? horizontal,
    }
  }

  const paddingOf = (props?: Record<string, unknown>, around?: Around) => edges(styleOf(props, around))

  test("pads by the closest view controller's insets when none are set", () => {
    expect(paddingOf()).toEqual({ top: 0, right: 0, bottom: 34, left: 0 })
  })

  describe('under set insets, gives up what they take from the window', () => {
    test('and does not pad again an edge the app covers', () => {
      expect(paddingOf({}, withInsets(ABOVE_BAR))).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
    })

    test("a screen pushed under a translucent navigation bar keeps the bar's height", () => {
      screen = { ...WINDOW, top: 103 }
      expect(paddingOf({}, withInsets(ABOVE_BAR))).toEqual({ top: 103, right: 0, bottom: 0, left: 0 })
    })

    test("a tab's screen keeps both bars when the set insets are the window's", () => {
      screen = { ...WINDOW, top: 103, bottom: 83 }
      expect(paddingOf({}, withInsets(WINDOW))).toEqual({ top: 103, right: 0, bottom: 83, left: 0 })
    })

    test("the window's top is not added under an opaque navigation bar", () => {
      expect(paddingOf({}, withInsets(WINDOW)).top).toBe(0)
    })

    test("a set inset larger than the window's adds nothing", () => {
      expect(paddingOf({}, withInsets({ ...WINDOW, bottom: 80 })).bottom).toBe(34)
    })

    test('an edge gives up part of its inset when part of it is covered', () => {
      expect(paddingOf({}, withInsets({ ...WINDOW, bottom: 20 })).bottom).toBe(20)
    })
  })

  describe('edges', () => {
    test('a list names the edges that are padded', () => {
      expect(paddingOf({ edges: ['top'] }).bottom).toBe(0)
      expect(paddingOf({ edges: ['bottom'] }).bottom).toBe(34)
    })

    test('a record gives each edge its mode, and an edge it leaves out is off', () => {
      screen = { ...WINDOW }
      const padding = { padding: 20 }
      expect(paddingOf({ style: padding, edges: { top: 'additive', bottom: 'off' } })).toEqual({ top: 79, right: 20, bottom: 20, left: 20 })
      expect(paddingOf({ style: padding, edges: { bottom: 'maximum' } })).toEqual({ top: 20, right: 20, bottom: 34, left: 20 })
      expect(paddingOf({ style: { padding: 50 }, edges: { bottom: 'maximum' } }).bottom).toBe(50)
    })
  })

  describe("the caller's own style", () => {
    test('an inset is added to the closest value given for its edge', () => {
      expect(paddingOf({ style: { paddingBottom: 6, paddingVertical: 10, padding: 20 } }).bottom).toBe(40)
      expect(paddingOf({ style: { paddingVertical: 10, padding: 20 } }).bottom).toBe(44)
      expect(paddingOf({ style: [{ padding: 20 }, { padding: 4 }] })).toEqual({ top: 4, right: 4, bottom: 38, left: 4 })
      screen = { top: 0, right: 59, bottom: 21, left: 59 }
      expect(paddingOf({ style: { paddingHorizontal: 10, paddingLeft: 1 } })).toEqual({ top: 0, right: 69, bottom: 21, left: 60 })
    })

    test('a value that is not a number counts as none', () => {
      expect(paddingOf({ style: { padding: '10%' } }).bottom).toBe(34)
    })

    test('nothing is written for an edge that is off, or that has no inset', () => {
      expect(styleOf({ style: { paddingStart: 16 }, edges: { top: 'additive' } })).toEqual({ paddingStart: 16 })
      expect(styleOf({ style: { paddingStart: 16 } })).toEqual({ paddingStart: 16, paddingBottom: 34 })
    })
  })

  test('mode="margin" puts the insets in the margins', () => {
    const style = styleOf({ mode: 'margin', style: { margin: 8, padding: 5 } })
    expect(edges(style, 'margin')).toEqual({ top: 8, right: 8, bottom: 42, left: 8 })
    expect(edges(style)).toEqual({ top: 5, right: 5, bottom: 5, left: 5 })
  })

  test('hands its other props to the View, and keeps its own', () => {
    const onLayout = () => {}
    const ref = { current: null }
    const props = viewProps({ testID: 'screen', onLayout: onLayout, pointerEvents: 'box-none', accessibilityLabel: 'Screen', ref: ref, edges: ['top'], mode: 'padding' })
    expect(props).toMatchObject({ testID: 'screen', onLayout: onLayout, pointerEvents: 'box-none', accessibilityLabel: 'Screen' })
    expect(props.viewRef).toBe(ref)
    expect(props).not.toHaveProperty('edges')
    expect(props).not.toHaveProperty('mode')
  })
})

describe('withSafeAreaInsets', () => {
  test('gives the component the insets the hook answers with, and its own props', () => {
    const seen: unknown[] = []
    const Wrapped = shim.withSafeAreaInsets((props: { title: string; insets: Insets }) => {
      seen.push(props)
      return null
    })
    mountTree(createElement(Wrapped, { title: 'Inbox' })).unmount()
    mountTree(withInsets(ABOVE_BAR)(createElement(Wrapped, { title: 'Inbox' }))).unmount()
    expect(seen).toEqual([{ title: 'Inbox', insets: WINDOW }, { title: 'Inbox', insets: ABOVE_BAR }])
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
