import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactElement, type ReactNode, type Ref } from 'react'
import { configureScroll, scrollTo, setScrollEdgeEffectsHidden, type ScrollOptions } from 'app-host'
import { Keyboard as HostKeyboard, ScrollView as HostScrollView, ScrollViewContent, type ScrollEvent } from 'nitro-ui-renderer'
import type { ScrollView as NativeScrollView } from 'nitro-ui-renderer/hybrids'
import { makeHandle, type NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { accessibilityOf, useAccessibility } from './native'
import { releasePresses, tapRecognizer } from './press'
import { SnapScrollView, snaps } from './SnapScrollView'
import { hostStyle } from './style'
import { noteUnsupported } from './unsupported'
import { borderStrips, useOnLayout } from './View'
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

  if (props.refreshControl != null) noteUnsupported('ScrollView refreshControl', 'pull to refresh exists on List only')
  if (props.stickyHeaderIndices !== undefined && props.stickyHeaderIndices.length > 0) noteUnsupported('ScrollView stickyHeaderIndices')

  const onScroll = props.onScroll
  const handleScroll = (event: ScrollEvent) => {
    const moved = Math.abs(event.contentOffset.x - offset.current.x) + Math.abs(event.contentOffset.y - offset.current.y)
    offset.current = event.contentOffset
    if (moved > 1) releasePresses()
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

  // React Native's scroll view grows and shrinks to its space, and sizes to its content along a row.
  // UIKit's `automatic` skips a scroll view whose content fits, unless it always bounces. React
  // Native's vertical scroll view always bounces, so there `automatic` means every time; NitroUI's
  // does not, so short screens would sit under the navigation bar. `always` gives React Native's result.
  const requested = props.contentInsetAdjustmentBehavior ?? 'never'
  const insetAdjustment = requested === 'automatic' && !horizontal ? 'always' : requested

  // A style that sets `flex` decides growth itself; a default `flexGrow` beside it would override it.
  // React Native's scroll view grows in both directions (`baseVertical` and `baseHorizontal` are
  // both `flexGrow: 1, flexShrink: 1`): a carousel in a column with room to spare fills it.
  const sizing = host.layout.flex !== undefined ? {} : { flexGrow: 1, flexShrink: 1 }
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
        {props.children}
        {content.borders === undefined ? null : borderStrips(content.borders)}
      </ScrollViewContent>
    </HostScrollView>
  )
}

/** Pull to refresh. NitroUI offers it on `List` only, so on a scroll view this draws nothing. */
export function RefreshControl(_props: Record<string, unknown>) {
  return null
}
