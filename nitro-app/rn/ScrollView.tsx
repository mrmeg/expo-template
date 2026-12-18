import { useImperativeHandle, useRef, type ReactElement, type ReactNode, type Ref } from 'react'
import { ScrollView as HostScrollView, ScrollViewContent, type ScrollEvent } from 'nitro-ui-renderer'
import type { ScrollView as NativeScrollView } from 'nitro-ui-renderer/hybrids'
import { makeHandle, type NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { releasePresses } from './press'
import { SnapScrollView, snaps } from './SnapScrollView'
import { hostStyle } from './style'
import { noteUnsupported } from './unsupported'
import { borderStrips, useOnLayout } from './View'

export interface NativeScrollEvent {
  nativeEvent: {
    contentOffset: { x: number; y: number }
    contentSize: { width: number; height: number }
    layoutMeasurement: { width: number; height: number }
    contentInset: { top: number; left: number; bottom: number; right: number }
  }
}

export interface ScrollViewHandle extends NativeHandle {
  scrollTo(target?: { x?: number; y?: number; animated?: boolean } | number): void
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

  useImperativeHandle(props.ref, () => ({
    ...makeHandle(() => native.current),
    scrollTo() {
      noteUnsupported('ScrollView.scrollTo', 'NitroUI has no way to scroll from code')
    },
    scrollToEnd() {
      noteUnsupported('ScrollView.scrollToEnd', 'NitroUI has no way to scroll from code')
    },
    flashScrollIndicators() {},
    getScrollableNode: () => native.current,
    getInnerViewNode: () => contentView.current,
    getScrollResponder: () => native.current,
  }), [])
  useOnLayout(native, props.onLayout)

  const onContentSizeChange = props.onContentSizeChange
  useOnLayout(contentView as never, onContentSizeChange === undefined ? undefined : event => {
    onContentSizeChange(event.nativeEvent.layout.width, event.nativeEvent.layout.height)
  })

  if (props.refreshControl != null) noteUnsupported('ScrollView refreshControl', 'pull to refresh exists on List only')
  if (props.stickyHeaderIndices !== undefined && props.stickyHeaderIndices.length > 0) noteUnsupported('ScrollView stickyHeaderIndices')
  if (props.scrollEnabled === false) noteUnsupported('ScrollView scrollEnabled false', 'NitroUI 0.6.1 cannot stop a scroll view from scrolling')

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
  const sizing = host.layout.flex !== undefined ? {} : { flexGrow: horizontal ? 0 : 1, flexShrink: 1 }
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
