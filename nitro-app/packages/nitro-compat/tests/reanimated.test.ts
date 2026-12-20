/**
 * Tests for `shims/react-native-reanimated.ts`: shared values, direct-view
 * `useAnimatedStyle` updates (zero React re-renders per frame), timing/spring/
 * delay/sequence/repeat/decay animations, `interpolate` / `interpolateColor`,
 * hooks, and entering/exiting/layout builders.
 */
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'
import { createRequire } from 'node:module'
import { createElement, useRef, type ReactNode } from 'react'

// Resolve `react-reconciler` from nitro-app's own `nitro-ui-renderer` so it shares the
// exact same `react@19.3.0` instance as `nitro-app` (not the parent Expo workspace's React).
const appRequire = createRequire(import.meta.url)
const Reconciler = appRequire(
  appRequire.resolve('react-reconciler', { paths: [appRequire.resolve('nitro-ui-renderer')] }),
) as typeof import('react-reconciler')

// --- Controllable direct-style and RN view mocks -------------------------------------------------

const appliedStyles: unknown[] = []
const renderedStyles: unknown[] = []
let directApplySucceeds = true
let mockReduceMotion = false
const reduceMotionListeners = new Set<(enabled: boolean) => void>()

mock.module('~/rn/direct', () => ({
  useDirectStyle() {
    const ref = useRef<unknown>({ native: { __mockNativeView: true } })
    const api = useRef<{
      ref: { current: unknown }
      rendered(style: unknown): void
      apply(style: unknown): boolean
    } | undefined>(undefined)
    api.current ??= {
      ref,
      rendered(style: unknown) {
        renderedStyles.push(style)
      },
      apply(style: unknown) {
        appliedStyles.push(style)
        return directApplySucceeds
      },
    }
    return api.current
  },
  mergeRefs(own: { current: unknown }, outer: unknown) {
    return (value: unknown) => {
      own.current = value
      if (typeof outer === 'function') (outer as (v: unknown) => void)(value)
      else if (outer !== null && typeof outer === 'object') (outer as { current: unknown }).current = value
    }
  },
}))

mock.module('~/rn/apis', () => ({
  AccessibilityInfo: {
    isReduceMotionEnabled: async () => mockReduceMotion,
    addEventListener(event: string, listener: (value: boolean) => void) {
      if (event === 'reduceMotionChanged') reduceMotionListeners.add(listener)
      return {
        remove() {
          reduceMotionListeners.delete(listener)
        },
      }
    },
  },
}))

function createMockHostComponent(name: string) {
  function MockComponent(props: Record<string, unknown>) {
    return createElement(name, props, props.children as ReactNode)
  }
  MockComponent.displayName = name
  return MockComponent
}

mock.module('~/rn/View', () => ({ View: createMockHostComponent('MockView') }))
mock.module('~/rn/Text', () => ({ Text: createMockHostComponent('MockText') }))
mock.module('~/rn/Image', () => ({ Image: createMockHostComponent('MockImage') }))
mock.module('~/rn/ScrollView', () => ({ ScrollView: createMockHostComponent('MockScrollView') }))
mock.module('~/rn/lists', () => ({ FlatList: createMockHostComponent('MockFlatList') }))

const Reanimated = await import('../src/shims/react-native-reanimated')
const {
  default: Animated,
  Easing,
  Extrapolation,
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  SlideInUp,
  ZoomIn,
  cancelAnimation,
  interpolate,
  interpolateColor,
  makeMutable,
  runOnJS,
  runOnUI,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} = Reanimated

// --- Minimal React 19 test reconciler (runs real hooks, effects & refs) --------------------------

interface TestNode {
  type: string
  props: Record<string, unknown>
  children: TestNode[]
}

const reconciler = Reconciler({
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  isPrimaryRenderer: false,
  createInstance(type: string, props: Record<string, unknown>): TestNode {
    return { type, props: { ...props }, children: [] }
  },
  createTextInstance(text: string): TestNode {
    return { type: '#text', props: { text }, children: [] }
  },
  appendInitialChild(parent: TestNode, child: TestNode) {
    parent.children.push(child)
  },
  appendChild(parent: TestNode, child: TestNode) {
    parent.children.push(child)
  },
  appendChildToContainer(container: TestNode, child: TestNode) {
    container.children.push(child)
  },
  removeChild(parent: TestNode, child: TestNode) {
    const idx = parent.children.indexOf(child)
    if (idx >= 0) parent.children.splice(idx, 1)
  },
  removeChildFromContainer(container: TestNode, child: TestNode) {
    const idx = container.children.indexOf(child)
    if (idx >= 0) container.children.splice(idx, 1)
  },
  insertBefore(parent: TestNode, child: TestNode, before: TestNode) {
    const idx = parent.children.indexOf(before)
    if (idx >= 0) parent.children.splice(idx, 0, child)
    else parent.children.push(child)
  },
  commitUpdate(instance: TestNode, _type: string, _prev: unknown, nextProps: Record<string, unknown>) {
    instance.props = { ...nextProps }
  },
  commitTextUpdate(instance: TestNode, _oldText: string, newText: string) {
    instance.props.text = newText
  },
  finalizeInitialChildren() {
    return false
  },
  prepareForCommit() {
    return null
  },
  resetAfterCommit() {},
  getRootHostContext() {
    return {}
  },
  getChildHostContext() {
    return {}
  },
  shouldSetTextContent() {
    return false
  },
  getPublicInstance(instance: TestNode) {
    return instance
  },
  clearContainer(container: TestNode) {
    container.children = []
  },
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  getCurrentEventPriority: () => 16,
  getInstanceFromNode: () => null,
  beforeActiveInstanceBlur() {},
  afterActiveInstanceBlur() {},
  prepareScopeUpdate() {},
  getInstanceFromScope: () => null,
  detachDeletedInstance() {},
  preparePortalMount() {},
  setCurrentUpdatePriority() {},
  getCurrentUpdatePriority: () => 16,
  resolveUpdatePriority: () => 16,
  maySuspendCommit: () => false,
  preloadInstance: () => true,
  startSuspendingCommit() {},
  suspendInstance() {},
  waitForCommitToBeReady: () => null,
  NotPendingTransition: null,
  HostTransitionContext: { $$typeof: Symbol.for('react.context'), _currentValue: null } as never,
  resetFormInstance() {},
  requestPostPaintCallback() {},
  shouldAttemptEagerTransition: () => false,
  trackSchedulerEvent() {},
  resolveEventType: () => null,
  resolveEventTimeStamp: () => -1.1,
} as never)

function mount(element: ReactNode) {
  const container: TestNode = { type: 'ROOT', props: {}, children: [] }
  const root = (reconciler as unknown as {
    createContainer: (...args: unknown[]) => unknown
    updateContainerSync: (el: ReactNode, container: unknown, parent: null, cb: null) => void
    flushSyncWork: () => void
    flushPassiveEffects: () => boolean
  }).createContainer(container, 0, null, false, null, '', () => {}, () => {}, () => {}, () => {})

  const flush = () => {
    const r = reconciler as unknown as { flushSyncWork?: () => void; flushPassiveEffects?: () => boolean }
    r.flushSyncWork?.()
    r.flushPassiveEffects?.()
  }

  const render = (next: ReactNode) => {
    ;(reconciler as unknown as { updateContainerSync: (el: ReactNode, c: unknown, p: null, cb: null) => void })
      .updateContainerSync(next, root, null, null)
    flush()
  }

  render(element)

  return {
    container,
    render,
    flush,
    unmount() {
      render(null)
    },
  }
}

// --- Deterministic virtual clock & RAF driver ----------------------------------------------------

const originalPerfNow = performance.now.bind(performance)
const originalRaf = globalThis.requestAnimationFrame
const originalCancelRaf = globalThis.cancelAnimationFrame

let virtualTime = 1000
let nextRafId = 1
const rafQueue = new Map<number, FrameRequestCallback>()

function installVirtualClock() {
  virtualTime = 1000
  nextRafId = 1
  rafQueue.clear()
  performance.now = () => virtualTime
  globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
    const id = nextRafId++
    rafQueue.set(id, cb)
    return id
  }
  globalThis.cancelAnimationFrame = (id: number) => {
    rafQueue.delete(id)
  }
}

function restoreClock() {
  rafQueue.clear()
  performance.now = originalPerfNow
  globalThis.requestAnimationFrame = originalRaf
  globalThis.cancelAnimationFrame = originalCancelRaf
}

function advanceFrames(totalMs: number, stepMs = 16) {
  const end = virtualTime + totalMs
  while (virtualTime < end) {
    virtualTime = Math.min(end, virtualTime + stepMs)
    const callbacks = [...rafQueue.entries()]
    rafQueue.clear()
    for (const [, cb] of callbacks) cb(virtualTime)
    if (rafQueue.size === 0 && virtualTime < end) {
      virtualTime = end
      break
    }
  }
}

beforeEach(() => {
  appliedStyles.length = 0
  renderedStyles.length = 0
  directApplySucceeds = true
  mockReduceMotion = false
  reduceMotionListeners.clear()
  installVirtualClock()
})

afterEach(() => {
  restoreClock()
})

// --- Tests ---------------------------------------------------------------------------------------

describe('SharedValue and makeMutable', () => {
  test('supports .value, .get(), .set(), listeners, and modify()', () => {
    const sv = makeMutable(10)
    const seen: number[] = []
    sv.addListener(1, val => seen.push(val))

    expect(sv.value).toBe(10)
    expect(sv.get()).toBe(10)

    sv.value = 20
    expect(sv.get()).toBe(20)

    sv.set(prev => prev + 5)
    expect(sv.value).toBe(25)

    sv.modify(v => v * 2)
    expect(sv.value).toBe(50)

    sv.removeListener(1)
    sv.value = 60
    expect(seen).toEqual([20, 25, 50])
  })

  test('runOnJS and runOnUI invoke functions inline on the main thread', () => {
    const add = (a: number, b: number) => a + b
    expect(runOnJS(add)(2, 3)).toBe(5)
    expect(runOnUI(add)(4, 6)).toBe(10)
  })
})

describe('Animation primitives', () => {
  test('withTiming interpolates linearly over duration and fires completion callback', () => {
    const sv = makeMutable(0)
    const results: Array<[boolean | undefined, unknown]> = []

    sv.value = withTiming(100, { duration: 200, easing: Easing.linear }, (finished, current) => {
      results.push([finished, current])
    })

    expect(sv.value).toBe(0)
    advanceFrames(100, 20)
    expect(sv.value).toBeCloseTo(50, 3)
    expect(results).toEqual([])

    advanceFrames(100, 20)
    expect(sv.value).toBe(100)
    expect(results).toEqual([[true, 100]])
  })

  test('withTiming animates color strings and suffixed unit strings', () => {
    const color = makeMutable('#000000')
    color.value = withTiming('#ffffff', { duration: 100, easing: Easing.linear })
    advanceFrames(50, 50)
    expect(color.value).toBe('rgba(128, 128, 128, 1)')
    advanceFrames(50, 50)
    expect(color.value).toBe('#ffffff')

    const angle = makeMutable('0deg')
    angle.value = withTiming('180deg', { duration: 100, easing: Easing.linear })
    advanceFrames(50, 50)
    expect(angle.value).toBe('90deg')
    advanceFrames(50, 50)
    expect(angle.value).toBe('180deg')
  })

  test('withSpring runs a real damped harmonic oscillator and settles accurately', () => {
    // Mirrors Matt's useScalePress (small span 1 -> 0.97)
    const scale = makeMutable(1)
    let done: boolean | undefined
    const samples: number[] = []
    scale.addListener(1, v => samples.push(v))

    scale.value = withSpring(0.97, { damping: 20, stiffness: 300 }, finished => {
      done = finished
    })

    // First frame moves partway, not snapping instantly
    advanceFrames(16, 16)
    expect(scale.value).toBeLessThan(1)
    expect(scale.value).toBeGreaterThan(0.97)
    expect(done).toBeUndefined()

    // Underdamped spring settles smoothly to target
    advanceFrames(1200, 16)
    expect(scale.value).toBe(0.97)
    expect(done).toBe(true)
    expect(samples.length).toBeGreaterThan(5)
  })

  test('withSpring supports overshootClamping', () => {
    const x = makeMutable(0)
    const samples: number[] = []
    x.addListener(1, v => samples.push(v))

    x.value = withSpring(100, { damping: 5, stiffness: 200, overshootClamping: true })
    advanceFrames(1000, 16)

    expect(x.value).toBe(100)
    expect(Math.max(...samples)).toBeLessThanOrEqual(100)
  })

  test('withDelay waits before starting inner animation', () => {
    const sv = makeMutable(0)
    sv.value = withDelay(100, withTiming(100, { duration: 100, easing: Easing.linear }))

    advanceFrames(80, 20)
    expect(sv.value).toBe(0)

    advanceFrames(70, 10) // 150ms total -> 50ms into 100ms timing
    expect(sv.value).toBeCloseTo(50, 2)

    advanceFrames(60, 10)
    expect(sv.value).toBe(100)
  })

  test('withSequence chains multiple animations in order', () => {
    const scale = makeMutable(1)
    scale.value = withSequence(
      withTiming(1.2, { duration: 100, easing: Easing.linear }),
      withTiming(1, { duration: 100, easing: Easing.linear }),
    )

    advanceFrames(100, 20)
    expect(scale.value).toBeCloseTo(1.2, 4)

    advanceFrames(50, 25)
    expect(scale.value).toBeCloseTo(1.1, 4)

    advanceFrames(50, 25)
    expect(scale.value).toBe(1)
  })

  test('withRepeat supports finite reversed cycles and completion callback', () => {
    const sv = makeMutable(0)
    let done: boolean | undefined
    sv.value = withRepeat(
      withTiming(10, { duration: 100, easing: Easing.linear }),
      2,
      true,
      finished => {
        done = finished
      },
    )

    advanceFrames(50, 25)
    expect(sv.value).toBeCloseTo(5, 3)

    advanceFrames(50, 25) // end of rep 1 (at 10), start rep 2 reversed
    expect(sv.value).toBeCloseTo(10, 3)

    advanceFrames(50, 25) // halfway back to 0
    expect(sv.value).toBeCloseTo(5, 3)

    advanceFrames(50, 25) // finished rep 2
    expect(sv.value).toBe(0)
    expect(done).toBe(true)
  })

  test('cancelAnimation stops an active animation and reports finished=false', () => {
    const sv = makeMutable(0)
    const callbacks: Array<boolean | undefined> = []
    sv.value = withTiming(100, { duration: 200, easing: Easing.linear }, finished => {
      callbacks.push(finished)
    })

    advanceFrames(60, 20)
    const frozenAt = sv.value
    expect(frozenAt).toBeCloseTo(30, 2)

    cancelAnimation(sv)
    expect(callbacks).toEqual([false])

    advanceFrames(200, 20)
    expect(sv.value).toBe(frozenAt)
  })

  test('withDecay decelerates with optional clamp', () => {
    const x = makeMutable(0)
    x.value = withDecay({ velocity: 1000, deceleration: 0.995, clamp: [0, 80] })
    advanceFrames(500, 16)
    expect(x.value).toBe(80)
  })
})

describe('interpolate and interpolateColor', () => {
  test('interpolate handles multi-segment ranges and CLAMP / EXTEND / IDENTITY', () => {
    expect(interpolate(0.5, [0, 1], [0, 100])).toBe(50)
    expect(interpolate(1.5, [0, 1], [0, 100], Extrapolation.EXTEND)).toBe(150)
    expect(interpolate(1.5, [0, 1], [0, 100], Extrapolation.CLAMP)).toBe(100)
    expect(interpolate(-5, [0, 1], [10, 20], { extrapolateLeft: Extrapolation.IDENTITY })).toBe(-5)
    expect(interpolate(15, [0, 10, 20], [0, 100, 50])).toBe(75)
  })

  test('interpolateColor supports hex, rgba, clamping, and HSV space', () => {
    expect(interpolateColor(0, [0, 1], ['#000000', '#ffffff'])).toBe('rgba(0, 0, 0, 1)')
    expect(interpolateColor(0.5, [0, 1], ['#000000', '#ffffff'])).toBe('rgba(128, 128, 128, 1)')
    expect(interpolateColor(2, [0, 1], ['rgba(255, 0, 0, 0)', 'rgba(0, 0, 255, 1)'])).toBe(
      'rgba(0, 0, 255, 1)',
    )
    // Red (0 deg) to Green (120 deg) midpoint in HSV is Yellow (60 deg)
    expect(interpolateColor(0.5, [0, 1], ['#ff0000', '#00ff00'], 'HSV')).toBe('rgba(255, 255, 0, 1)')
  })
})

describe('React hooks and zero-re-render direct style updates', () => {
  test('useAnimatedStyle evaluates synchronously for first paint and updates via direct.apply without re-rendering', () => {
    let renders = 0
    let sharedOpacity!: ReturnType<typeof useSharedValue<number>>
    let sharedScale!: ReturnType<typeof useSharedValue<number>>

    function Box() {
      renders++
      sharedOpacity = useSharedValue(0.2)
      sharedScale = useSharedValue(1)
      const style = useAnimatedStyle(() => ({
        opacity: sharedOpacity.value,
        transform: [{ scale: sharedScale.value }],
      }))
      return createElement(Animated.View, { style: [{ width: 50 }, style] })
    }

    const mounted = mount(createElement(Box))
    try {
      expect(renders).toBe(1)

      // Synchronous first-paint style
      const firstStyle = mounted.container.children[0]!.props.style as unknown[]
      expect(firstStyle[1]).toEqual({ opacity: 0.2, transform: [{ scale: 1 }] })

      // Animate BOTH shared values simultaneously: frames coalesce to 1 direct apply per frame, 0 React renders!
      sharedOpacity.value = withTiming(1, { duration: 100, easing: Easing.linear })
      sharedScale.value = withTiming(0.9, { duration: 100, easing: Easing.linear })

      advanceFrames(50, 50)
      expect(renders).toBe(1)
      expect(appliedStyles.length).toBe(1)
      const mid = (appliedStyles[0] as unknown[])[1] as { opacity: number; transform: Array<{ scale: number }> }
      expect(mid.opacity).toBeCloseTo(0.6, 5)
      expect(mid.transform[0]!.scale).toBeCloseTo(0.95, 5)

      advanceFrames(50, 50)
      expect(renders).toBe(1)
      expect(appliedStyles.length).toBe(2)
      const end = (appliedStyles[1] as unknown[])[1] as { opacity: number; transform: Array<{ scale: number }> }
      expect(end.opacity).toBe(1)
      expect(end.transform[0]!.scale).toBe(0.9)
    } finally {
      mounted.unmount()
    }
  })

  test('useDerivedValue and useAnimatedReaction stay reactive without React re-renders', () => {
    let renders = 0
    let base!: ReturnType<typeof useSharedValue<number>>
    let derived!: ReturnType<typeof useDerivedValue<number>>
    const reactions: Array<[number, number | null]> = []

    function Reactive() {
      renders++
      base = useSharedValue(2)
      derived = useDerivedValue(() => base.value * 3)
      useAnimatedReaction(
        () => derived.value,
        (next, prev) => {
          reactions.push([next, prev])
        },
      )
      const style = useAnimatedStyle(() => ({ width: derived.value }))
      return createElement(Animated.View, { style })
    }

    const mounted = mount(createElement(Reactive))
    expect(renders).toBe(1)
    expect(derived.value).toBe(6)
    expect(reactions).toEqual([[6, null]])

    base.value = 5
    expect(renders).toBe(1)
    expect(derived.value).toBe(15)
    expect(reactions).toEqual([
      [6, null],
      [15, 6],
    ])
    expect(appliedStyles[appliedStyles.length - 1]).toEqual({ width: 15 })

    mounted.unmount()
  })

  test('useAnimatedProps and useAnimatedScrollHandler work with Animated.ScrollView', () => {
    let scrollY!: ReturnType<typeof useSharedValue<number>>
    const dragEnded: number[] = []
    let capturedOnScroll: ((e: unknown) => void) | undefined
    let capturedOnEndDrag: ((e: unknown) => void) | undefined

    function Scroller() {
      scrollY = useSharedValue(0)
      const handler = useAnimatedScrollHandler<{ lastY?: number }>({
        onScroll: (event, ctx) => {
          scrollY.value = event.contentOffset.y
          ctx.lastY = event.contentOffset.y
        },
        onEndDrag: (_event, ctx) => {
          dragEnded.push(ctx.lastY ?? -1)
        },
      })
      const aProps = useAnimatedProps(() => ({
        scrollEnabled: scrollY.value < 500,
      }))
      return createElement(Animated.ScrollView, {
        onScroll: handler,
        animatedProps: aProps,
      })
    }

    const mounted = mount(createElement(Scroller))
    const node = mounted.container.children[0]!
    expect(node.props.scrollEnabled).toBe(true)

    capturedOnScroll = node.props.onScroll as (e: unknown) => void
    capturedOnEndDrag = node.props.onScrollEndDrag as (e: unknown) => void

    capturedOnScroll({
      nativeEvent: {
        contentOffset: { x: 0, y: 120 },
        contentSize: { width: 390, height: 1200 },
        layoutMeasurement: { width: 390, height: 800 },
        contentInset: { top: 0, left: 0, bottom: 0, right: 0 },
      },
    })
    expect(scrollY.value).toBe(120)

    capturedOnEndDrag({
      nativeEvent: {
        contentOffset: { x: 0, y: 120 },
        contentSize: { width: 390, height: 1200 },
        layoutMeasurement: { width: 390, height: 800 },
        contentInset: { top: 0, left: 0, bottom: 0, right: 0 },
      },
    })
    expect(dragEnded).toEqual([120])
    mounted.unmount()
  })

  test('useReducedMotion defaults to false and reflects AccessibilityInfo', async () => {
    mockReduceMotion = true
    let value = false
    function Probe() {
      value = useReducedMotion()
      return createElement(Animated.View)
    }
    const mounted = mount(createElement(Probe))
    try {
      await new Promise(resolve => setTimeout(resolve, 10))
      mounted.flush()
      expect(value).toBe(true)
    } finally {
      mounted.unmount()
    }
  })
})

describe('Entering, exiting, and layout builders', () => {
  test('chainable modifiers are immutable and preserve config', () => {
    const custom = FadeInDown.duration(250)
      .delay(40)
      .springify()
      .damping(15)
      .stiffness(220)
      .mass(1.2)
      .easing(Easing.ease)
      .reduceMotion(ReduceMotion.Never)

    expect(FadeInDown.__config.duration).toBeUndefined()
    expect(custom.__config).toMatchObject({
      kind: 'FadeInDown',
      duration: 250,
      delay: 40,
      springified: true,
      damping: 15,
      stiffness: 220,
      mass: 1.2,
      reduceMotion: ReduceMotion.Never,
    })

    // Other preset builders exist and chain cleanly
    expect(FadeIn.duration(150).__config.kind).toBe('FadeIn')
    expect(FadeOut.duration(150).__config.kind).toBe('FadeOut')
    expect(SlideInUp.duration(200).__config.kind).toBe('SlideInUp')
    expect(ZoomIn.springify().__config.kind).toBe('ZoomIn')
    expect(LinearTransition.duration(200).__config.kind).toBe('LinearTransition')
  })

  test('entering animates opacity and translateY on mount via direct style without re-rendering', () => {
    let renders = 0
    let finishedFlag: boolean | undefined

    function EnteringBox() {
      renders++
      return createElement(Animated.View, {
        entering: FadeInDown.duration(100)
          .easing(Easing.linear)
          .reduceMotion(ReduceMotion.Never)
          .withCallback(finished => {
            finishedFlag = finished
          }),
        style: { width: 100 },
      })
    }

    const mounted = mount(createElement(EnteringBox))
    try {
      expect(renders).toBe(1)

      // Initial render starts at opacity 0, translateY 25
      const initial = mounted.container.children[0]!.props.style as unknown[]
      expect(initial[1]).toEqual({ opacity: 0, transform: [{ translateY: 25 }] })

      advanceFrames(50, 50)
      expect(renders).toBe(1)
      const halfway = appliedStyles[appliedStyles.length - 1] as unknown[]
      expect(halfway[1]).toEqual({ opacity: 0.5, transform: [{ translateY: 12.5 }] })
      expect(finishedFlag).toBeUndefined()

      advanceFrames(50, 50)
      expect(renders).toBe(1)
      // Entering override removed upon completion, leaving original style intact
      expect(appliedStyles[appliedStyles.length - 1]).toEqual({ width: 100 })
      expect(finishedFlag).toBe(true)
    } finally {
      mounted.unmount()
    }
  })
})
