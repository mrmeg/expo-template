import {
  Children,
  isValidElement,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import {
  clearScrollRefreshControl,
  configureScroll,
  scrollTo,
  setScrollEdgeEffectsHidden,
  setScrollRefreshControl,
  type ScrollOptions,
} from '@mrmeg/nitro-host'
import { Keyboard as HostKeyboard, ScrollView as HostScrollView, ScrollViewContent, type ScrollEvent } from 'nitro-ui-renderer'
import type { ScrollView as NativeScrollView } from 'nitro-ui-renderer/hybrids'
import { useDirectStyle } from './direct'
import { makeHandle, type NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { accessibilityOf, rgba, useAccessibility } from './native'
import { releasePresses, tapRecognizer } from './press'
import { SnapScrollView, snaps } from './SnapScrollView'
import { hostStyle } from './style'
import { borderStrips, useOnLayout, View } from './View'
import { getKeyboardInset } from './window'

export interface NativeScrollEvent {
  nativeEvent: {
    contentOffset: { x: number; y: number }
    contentSize: { width: number; height: number }
    layoutMeasurement: { width: number; height: number }
    contentInset: { top: number; left: number; bottom: number; right: number }
  }
}

export interface ScrollViewHandle extends NativeHandle {
  scrollTo(target?: { x?: number; y?: number; animated?: boolean } | number, x?: number, animated?: boolean): void
  scrollToEnd(options?: { animated?: boolean }): void
  flashScrollIndicators(): void
  getScrollableNode(): unknown
  getInnerViewNode(): unknown
  getScrollResponder(): unknown
}

export interface RefreshControlProps {
  refreshing: boolean
  onRefresh?: () => void
  tintColor?: unknown
  colors?: unknown[]
  progressBackgroundColor?: unknown
  progressViewOffset?: number
  title?: string
  titleColor?: unknown
  enabled?: boolean
  size?: number
  style?: unknown
  [prop: string]: unknown
}

export interface ExtractedRefreshControl {
  refreshing: boolean
  onRefresh: () => void
  tintColor?: unknown
  progressViewOffset?: number
}

/**
 * Pull-to-refresh configuration element passed via `ScrollView` / `FlatList` / `SectionList`'s
 * `refreshControl` prop. Its props are read by the enclosing scroll view or recycling list and
 * forwarded to native `UIRefreshControl` / `SwipeRefreshLayout`.
 */
export function RefreshControl(_props: RefreshControlProps) {
  return null
}

/** Extracts native pull-to-refresh options from a `<RefreshControl />` React element. */
export function extractRefreshControl(element: ReactElement | null | undefined): ExtractedRefreshControl | undefined {
  if (!isValidElement(element)) return undefined
  const props = element.props as Partial<RefreshControlProps> | null | undefined
  if (props === null || props === undefined) return undefined
  if (props.enabled === false) return undefined
  const tintColor = props.tintColor ?? (Array.isArray(props.colors) ? props.colors[0] : undefined)
  const progressViewOffset =
    typeof props.progressViewOffset === 'number' && Number.isFinite(props.progressViewOffset)
      ? props.progressViewOffset
      : undefined
  return {
    refreshing: props.refreshing === true,
    onRefresh: typeof props.onRefresh === 'function' ? props.onRefresh : () => {},
    tintColor: tintColor,
    progressViewOffset: progressViewOffset,
  }
}

export interface StickyHeaderFrame {
  index: number
  y: number
  height: number
}

/**
 * Computes per-index `translateY` values for `stickyHeaderIndices` at `scrollY`.
 * Each sticky header pins to the top once `scrollY > y` and is pushed up smoothly
 * when the next sticky header approaches `y + height`.
 */
export function computeStickyOffsets(
  scrollY: number,
  headers: readonly StickyHeaderFrame[],
): Map<number, number> {
  const result = new Map<number, number>()
  if (headers.length === 0) return result
  const sorted = [...headers].sort((a, b) => a.y - b.y || a.index - b.index)
  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i]!
    if (scrollY <= current.y) {
      result.set(current.index, 0)
      continue
    }
    let translateY = scrollY - current.y
    const next = sorted[i + 1]
    if (next !== undefined) {
      const maxTranslate = Math.max(0, next.y - current.y - current.height)
      if (translateY > maxTranslate) translateY = maxTranslate
    }
    result.set(current.index, translateY)
  }
  return result
}

interface StickyEntry extends StickyHeaderFrame {
  applyTranslateY: (translateY: number) => void
}

function StickyHeaderSlot({
  index,
  registry,
  onMeasured,
  children,
}: {
  index: number
  registry: RefObject<Map<number, StickyEntry>>
  onMeasured: () => void
  children: ReactNode
}) {
  const direct = useDirectStyle()
  const lastTranslate = useRef(0)

  const entry = useRef<StickyEntry | undefined>(undefined)
  entry.current ??= {
    index: index,
    y: 0,
    height: 0,
    applyTranslateY(translateY: number) {
      if (translateY === lastTranslate.current) return
      lastTranslate.current = translateY
      direct.apply(translateY === 0 ? undefined : { transform: [{ translateY: translateY }] })
    },
  }
  entry.current.index = index

  useLayoutEffect(() => {
    direct.rendered(undefined)
    const current = entry.current!
    const map = registry.current
    map.set(index, current)
    return () => {
      if (map.get(index) === current) map.delete(index)
    }
  }, [direct, index, registry])

  const handleLayout = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout
    const current = entry.current!
    if (current.y === y && current.height === height) return
    current.y = y
    current.height = height
    onMeasured()
  }

  // Outer view stays untransformed so its Yoga `onLayout` frame always reports natural (y, height);
  // inner view receives the direct translateY without triggering React re-renders.
  return (
    <View onLayout={handleLayout}>
      <View ref={direct.ref}>{children}</View>
    </View>
  )
}

export interface ScrollViewProps {
  style?: unknown
  contentContainerStyle?: unknown
  children?: ReactNode
  ref?: Ref<ScrollViewHandle>
  horizontal?: boolean | null
  onScroll?: (event: NativeScrollEvent) => void
  onLayout?: (event: LayoutChangeEvent) => void
  onContentSizeChange?: (width: number, height: number) => void
  showsVerticalScrollIndicator?: boolean
  showsHorizontalScrollIndicator?: boolean
  scrollEnabled?: boolean
  bounces?: boolean
  alwaysBounceVertical?: boolean
  alwaysBounceHorizontal?: boolean
  keyboardDismissMode?: 'none' | 'on-drag' | 'interactive'
  /**
   * Whether a tap in the scroll view leaves the keyboard up. Unless it is `always`, a tap that no
   * view inside took puts the keyboard away. (React Native's default, `never`, also keeps that tap
   * from a button it lands on; here the button is pressed and the keyboard stays, as with `handled`.)
   */
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled' | boolean
  /** Set by an inverted list, which is drawn mirrored: UIKit's edge effect would blur the whole of it. */
  __noEdgeEffects?: boolean
  contentInsetAdjustmentBehavior?: 'automatic' | 'scrollableAxes' | 'never' | 'always'
  refreshControl?: ReactElement | null
  stickyHeaderIndices?: number[]
  [prop: string]: unknown
}

const ZERO_INSET = { top: 0, left: 0, bottom: 0, right: 0 }

export function ScrollView(props: ScrollViewProps) {
  // Paging and snapping are not in NitroUI's scroll view; those lists are moved from JavaScript.
  if (snaps(props)) return <SnapScrollView {...props} />
  return <NativeScroll {...props} />
}

function NativeScroll(props: ScrollViewProps) {
  const horizontal = props.horizontal === true
  const host = hostStyle(props.style)
  const content = hostStyle(props.contentContainerStyle)
  const native = useRef<NativeScrollView | null>(null)
  const contentView = useRef<{ getFrame(): { width: number; height: number } } | null>(null)
  const offset = useRef({ x: 0, y: 0 })
  const stickyRegistry = useRef(new Map<number, StickyEntry>())

  // NitroUI 0.6.1 has no way to scroll from code; the app's native module moves the native scroll view.
  useImperativeHandle(props.ref, () => ({
    ...makeHandle(() => native.current),
    scrollTo(target, y, animated) {
      const view = native.current
      if (view === null) return
      // The older call shape is `scrollTo(y, x, animated)`.
      const to = typeof target === 'number' ? { y: target, x: typeof y === 'number' ? y : 0, animated: animated } : (target ?? {})
      scrollTo(view, to.x ?? 0, to.y ?? 0, to.animated !== false)
    },
    scrollToEnd(options) {
      const view = native.current
      const inner = contentView.current
      if (view === null || inner === null) return
      const frame = view.getFrame()
      const size = inner.getFrame()
      const x = horizontal ? Math.max(0, size.width - frame.width) : 0
      const y = horizontal ? 0 : Math.max(0, size.height - frame.height)
      scrollTo(view, x, y, options?.animated !== false)
    },
    flashScrollIndicators() {},
    getScrollableNode: () => native.current,
    getInnerViewNode: () => contentView.current,
    getScrollResponder: () => native.current,
  }), [horizontal])
  useOnLayout(native, props.onLayout)
  useAccessibility(native as never, accessibilityOf(props))

  // What the native scroll view is told beyond NitroUI's props, sent when any of it changes.
  const scrolling: ScrollOptions = {
    scrollEnabled: props.scrollEnabled !== false,
    ...(props.bounces === undefined ? null : { bounces: props.bounces }),
    ...(props.alwaysBounceVertical === undefined ? null : { alwaysBounceVertical: props.alwaysBounceVertical }),
    ...(props.alwaysBounceHorizontal === undefined ? null : { alwaysBounceHorizontal: props.alwaysBounceHorizontal }),
    keyboardDismissMode: props.keyboardDismissMode ?? 'none',
  }
  const scrollingKey = JSON.stringify(scrolling)
  const plain = scrollingKey === '{"scrollEnabled":true,"keyboardDismissMode":"none"}'
  const configured = useRef<{ view: NativeScrollView | null; key: string }>({ view: null, key: '' })
  useLayoutEffect(() => {
    const view = native.current
    if (view === null) return
    const last = configured.current
    if (last.view === view && last.key === scrollingKey) return
    // A scroll view that asks for nothing is left as NitroUI made it.
    const untouched = last.view !== view
    configured.current = { view: view, key: scrollingKey }
    if (untouched && plain) return
    configureScroll(view, scrolling)
  })

  const noEdgeEffects = props.__noEdgeEffects === true
  useLayoutEffect(() => {
    const view = native.current
    if (view === null || !noEdgeEffects) return undefined
    setScrollEdgeEffectsHidden(view, { top: true, bottom: true })
    return () => setScrollEdgeEffectsHidden(view, { top: false, bottom: false })
  }, [noEdgeEffects])

  // Native pull-to-refresh on vertical ScrollViews via `app-host`.
  const refresh = horizontal ? undefined : extractRefreshControl(props.refreshControl)
  const refreshTint = refresh === undefined ? undefined : rgba(refresh.tintColor)
  const latestOnRefresh = useRef<() => void>(() => {})
  latestOnRefresh.current = refresh?.onRefresh ?? (() => {})
  const refreshApplied = useRef<{ view: NativeScrollView | null; active: boolean; refreshing: boolean; tint: number | undefined }>({
    view: null,
    active: false,
    refreshing: false,
    tint: undefined,
  })
  useLayoutEffect(() => {
    const view = native.current
    if (view === null) return
    const last = refreshApplied.current
    if (refresh !== undefined) {
      if (last.view === view && last.active && last.refreshing === refresh.refreshing && last.tint === refreshTint) return
      refreshApplied.current = { view: view, active: true, refreshing: refresh.refreshing, tint: refreshTint }
      if (typeof setScrollRefreshControl === 'function') {
        setScrollRefreshControl(view, {
          refreshing: refresh.refreshing,
          tintColor: refreshTint,
          onRefresh: () => latestOnRefresh.current(),
        })
      }
    } else if (last.view === view && last.active) {
      refreshApplied.current = { view: view, active: false, refreshing: false, tint: undefined }
      if (typeof clearScrollRefreshControl === 'function') clearScrollRefreshControl(view)
    }
  })
  useLayoutEffect(() => {
    return () => {
      const last = refreshApplied.current
      if (last.active && last.view !== null && typeof clearScrollRefreshControl === 'function') {
        clearScrollRefreshControl(last.view)
      }
      refreshApplied.current = { view: null, active: false, refreshing: false, tint: undefined }
    }
  }, [])

  const persists = props.keyboardShouldPersistTaps === 'always' || props.keyboardShouldPersistTaps === true
  const dismissing = useMemo(() => {
    if (persists) return undefined
    const tap = tapRecognizer({
      claims() {
        if (getKeyboardInset() > 0) void HostKeyboard.dismiss()
        return false
      },
      fire() {},
    }, false)
    return [tap]
  }, [persists])

  const onContentSizeChange = props.onContentSizeChange
  useOnLayout(contentView as never, onContentSizeChange === undefined ? undefined : event => {
    onContentSizeChange(event.nativeEvent.layout.width, event.nativeEvent.layout.height)
  })

  const applySticky = (scrollY: number) => {
    const entries = stickyRegistry.current
    if (entries.size === 0) return
    const offsets = computeStickyOffsets(scrollY, [...entries.values()])
    for (const [index, entry] of entries) {
      entry.applyTranslateY(offsets.get(index) ?? 0)
    }
  }

  const onScroll = props.onScroll
  const handleScroll = (event: ScrollEvent) => {
    const moved = Math.abs(event.contentOffset.x - offset.current.x) + Math.abs(event.contentOffset.y - offset.current.y)
    offset.current = event.contentOffset
    if (moved > 1) releasePresses()
    if (!horizontal && stickyRegistry.current.size > 0) {
      applySticky(event.contentOffset.y)
    }
    if (onScroll === undefined) return
    const view = native.current
    const inner = contentView.current
    const frame = view === null ? { width: 0, height: 0 } : view.getFrame()
    const size = inner === null ? { width: 0, height: 0 } : inner.getFrame()
    onScroll({
      nativeEvent: {
        contentOffset: { x: event.contentOffset.x, y: event.contentOffset.y },
        contentSize: { width: size.width, height: size.height },
        layoutMeasurement: { width: frame.width, height: frame.height },
        contentInset: ZERO_INSET,
      },
    })
  }

  const stickySet = useMemo(() => {
    if (horizontal || props.stickyHeaderIndices === undefined || props.stickyHeaderIndices.length === 0) return undefined
    const set = new Set<number>()
    for (const index of props.stickyHeaderIndices) {
      if (Number.isInteger(index) && index >= 0) set.add(index)
    }
    return set.size > 0 ? set : undefined
  }, [horizontal, props.stickyHeaderIndices])

  const renderedChildren = stickySet === undefined
    ? props.children
    : Children.toArray(props.children).map((child, index) => (
        stickySet.has(index)
          ? (
              <StickyHeaderSlot
                key={`sticky-${index}`}
                index={index}
                registry={stickyRegistry}
                onMeasured={() => applySticky(offset.current.y)}
              >
                {child}
              </StickyHeaderSlot>
            )
          : child
      ))

  // React Native's scroll view grows and shrinks to its space, and sizes to its content along a row.
  // UIKit's `automatic` skips a scroll view whose content fits, unless it always bounces. React
  // Native's vertical scroll view always bounces, so there `automatic` means every time; NitroUI's
  // does not, so short screens would sit under the navigation bar. `always` gives React Native's result.
  const requested = props.contentInsetAdjustmentBehavior ?? 'never'
  const insetAdjustment = requested === 'automatic' && !horizontal ? 'always' : requested

  // A style that sets `flex` decides growth itself; otherwise explicitly clear `HostScrollView`'s
  // default `flex: 1` (which forces `flexBasis: 0` in Yoga) so the scroll view keeps React Native's
  // `{ flexGrow: 1, flexShrink: 1 }` with `flexBasis: auto`.
  const sizing = host.layout.flex !== undefined
    ? {}
    : { flex: undefined, flexGrow: 1, flexShrink: 1 }
  const layout = horizontal
    ? { ...sizing, flexDirection: 'row' as const, overflow: 'scroll' as const, ...host.layout }
    : { ...sizing, overflow: 'scroll' as const, ...host.layout }
  const contentLayout = horizontal
    ? { flexDirection: 'row' as const, flexShrink: 0, ...content.layout }
    : content.layout

  return (
    <HostScrollView
      ref={native}
      layout={layout}
      style={host.style as never}
      rn={host.extras}
      onScroll={handleScroll}
      showsVerticalScrollIndicator={props.showsVerticalScrollIndicator}
      showsHorizontalScrollIndicator={props.showsHorizontalScrollIndicator}
      contentInsetAdjustmentBehavior={insetAdjustment}
      gestureRecognizers={dismissing}
    >
      <ScrollViewContent ref={contentView as Ref<never>} layout={contentLayout} style={content.style as never} rn={content.extras}>
        {renderedChildren}
        {content.borders === undefined ? null : borderStrips(content.borders)}
      </ScrollViewContent>
    </HostScrollView>
  )
}
