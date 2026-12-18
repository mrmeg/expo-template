/**
 * A horizontal scroll view that pages or snaps, moved from JavaScript.
 *
 * NitroUI 0.6.1's scroll view cannot page, snap, or scroll from code, so a
 * carousel has nothing to stand on. This draws the content in a clipped row
 * and moves it with a pan recognizer and a transform, which gives
 * `pagingEnabled`, `snapToInterval`, `scrollTo` and the scroll events a
 * carousel listens to. It always settles on a page or an interval; a free
 * horizontal scroll stays on the native scroll view.
 */
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Animated, AnimatedValue, timing, type CompositeAnimation } from './Animated'
import { Easing } from './Easing'
import type { NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { PanResponder } from './PanResponder'
import { releasePresses } from './press'
import type { NativeScrollEvent, ScrollViewProps } from './ScrollView'
import { flattenStyle } from './style'
import { View } from './View'

const SETTLE_MS = 320
/** How far ahead a release looks, in milliseconds of the finger's speed. */
const PROJECTION_MS = 160

const ease = Easing.out(Easing.cubic)

export function snaps(props: ScrollViewProps): boolean {
  if (props.horizontal !== true) return false
  return props.pagingEnabled === true || (typeof props.snapToInterval === 'number' && props.snapToInterval > 0)
}

export function SnapScrollView(props: ScrollViewProps) {
  const [position] = useState(() => new AnimatedValue(0))
  const outer = useRef<NativeHandle | null>(null)
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })

  const state = useRef({
    offset: 0,
    viewport: 0,
    content: 0,
    contentHeight: 0,
    viewportHeight: 0,
    dragStart: 0,
    /** A `scrollTo` that arrived before the first layout. */
    pending: undefined as number | undefined,
    animation: undefined as CompositeAnimation | undefined,
  })

  const controls = useMemo(() => {
    const s = state.current
    const limit = () => Math.max(0, s.content - s.viewport)
    const clamp = (x: number) => Math.max(0, Math.min(limit(), x))
    const step = () => {
      const current = latest.current
      if (current.pagingEnabled === true) return s.viewport
      return typeof current.snapToInterval === 'number' ? current.snapToInterval : 0
    }
    const event = (): NativeScrollEvent => ({
      nativeEvent: {
        contentOffset: { x: s.offset, y: 0 },
        contentSize: { width: s.content, height: s.contentHeight },
        layoutMeasurement: { width: s.viewport, height: s.viewportHeight },
        contentInset: { top: 0, left: 0, bottom: 0, right: 0 },
      },
    })
    const call = (name: string) => {
      const handler = latest.current[name]
      if (typeof handler === 'function') (handler as (e: NativeScrollEvent) => void)(event())
    }
    const place = (x: number) => {
      if (x === s.offset) return
      s.offset = x
      position.setValue(-x)
      latest.current.onScroll?.(event())
    }
    const stop = () => {
      const animation = s.animation
      s.animation = undefined
      animation?.stop()
    }
    const glide = (target: number) => {
      stop()
      if (Math.abs(target - s.offset) < 0.5) {
        place(target)
        call('onMomentumScrollEnd')
        return
      }
      call('onMomentumScrollBegin')
      const animation = timing(position, { toValue: -target, duration: SETTLE_MS, easing: ease, useNativeDriver: false })
      s.animation = animation
      animation.start(result => {
        if (s.animation === animation) s.animation = undefined
        if (result.finished) call('onMomentumScrollEnd')
      })
    }
    const scrollTo = (x: number, animated: boolean) => {
      if (s.viewport === 0) {
        s.pending = x
        return
      }
      const target = clamp(x)
      if (animated) {
        glide(target)
        return
      }
      stop()
      place(target)
    }
    const settle = (velocity: number) => {
      const size = step()
      if (size <= 0) {
        call('onMomentumScrollEnd')
        return
      }
      const from = Math.round(s.dragStart / size)
      let index = Math.round((s.offset - velocity * PROJECTION_MS) / size)
      // One page per swipe, as a paging scroll view gives.
      if (latest.current.pagingEnabled === true) index = Math.max(from - 1, Math.min(from + 1, index))
      glide(clamp(index * size))
    }
    return { clamp: clamp, place: place, stop: stop, scrollTo: scrollTo, settle: settle, call: call, step: step, limit: limit }
  }, [position])

  // The animation moves `position`; this keeps the offset and `onScroll` in step with it.
  useLayoutEffect(() => {
    const s = state.current
    const id = position.addListener(({ value }) => {
      const x = -value
      if (x === s.offset) return
      s.offset = x
      latest.current.onScroll?.({
        nativeEvent: {
          contentOffset: { x: x, y: 0 },
          contentSize: { width: s.content, height: s.contentHeight },
          layoutMeasurement: { width: s.viewport, height: s.viewportHeight },
          contentInset: { top: 0, left: 0, bottom: 0, right: 0 },
        },
      })
    })
    return () => {
      position.removeListener(id)
      controls.stop()
    }
  }, [position, controls])

  useImperativeHandle(props.ref, () => ({
    get native() {
      return outer.current?.native ?? null
    },
    measure: callback => outer.current?.measure(callback),
    measureInWindow: callback => outer.current?.measureInWindow(callback),
    measureLayout: (relativeTo, onSuccess, onFail) => outer.current?.measureLayout(relativeTo, onSuccess, onFail),
    getBoundingClientRect: () => outer.current?.getBoundingClientRect() ?? { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
    setNativeProps() {},
    focus() {},
    blur() {},
    scrollTo(target) {
      if (typeof target === 'number') return
      controls.scrollTo(target?.x ?? 0, target?.animated !== false)
    },
    scrollToEnd(options) {
      controls.scrollTo(controls.limit(), options?.animated !== false)
    },
    flashScrollIndicators() {},
    getScrollableNode: () => outer.current?.native ?? null,
    getInnerViewNode: () => outer.current?.native ?? null,
    getScrollResponder: () => outer.current?.native ?? null,
  }), [controls])

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) =>
      latest.current.scrollEnabled !== false && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderGrant: () => {
      controls.stop()
      releasePresses()
      state.current.dragStart = state.current.offset
      controls.call('onScrollBeginDrag')
    },
    onPanResponderMove: (_event, gesture) => {
      controls.place(controls.clamp(state.current.dragStart - gesture.dx))
    },
    onPanResponderRelease: (_event, gesture) => {
      controls.call('onScrollEndDrag')
      controls.settle(gesture.vx)
    },
    onPanResponderTerminate: () => {
      controls.call('onScrollEndDrag')
      controls.settle(0)
    },
  }), [controls])

  const onViewportLayout = (event: LayoutChangeEvent) => {
    const s = state.current
    const { width, height } = event.nativeEvent.layout
    const previous = s.viewport
    s.viewport = width
    s.viewportHeight = height
    if (s.pending !== undefined) {
      const target = s.pending
      s.pending = undefined
      controls.scrollTo(target, false)
    } else if (previous > 0 && previous !== width && latest.current.pagingEnabled === true) {
      // The page keeps its place when the window changes size.
      controls.stop()
      controls.place(controls.clamp(Math.round(s.offset / previous) * width))
    }
    props.onLayout?.(event)
  }

  const onContentLayout = (event: LayoutChangeEvent) => {
    const s = state.current
    const { width, height } = event.nativeEvent.layout
    const changed = width !== s.content || height !== s.contentHeight
    s.content = width
    s.contentHeight = height
    if (s.offset > controls.limit() && s.animation === undefined) controls.place(controls.limit())
    if (changed) props.onContentSizeChange?.(width, height)
  }

  // A style that sets `flex` decides growth itself; a default `flexGrow` beside it would override it.
  const sizing = flattenStyle(props.style)?.flex === undefined ? { flexGrow: 0, flexShrink: 1 } : undefined

  return (
    <View
      ref={outer as never}
      // `scroll` clips like `hidden` and, as on a real scroll view, lets the content be wider than the view.
      style={[sizing, props.style, { flexDirection: 'row', overflow: 'scroll' }]}
      onLayout={onViewportLayout}
      {...pan.panHandlers}
    >
      <Animated.View
        style={[{ flexDirection: 'row', flexShrink: 0 }, props.contentContainerStyle, { transform: [{ translateX: position }] }]}
        onLayout={onContentLayout}
      >
        {props.children}
      </Animated.View>
    </View>
  )
}
