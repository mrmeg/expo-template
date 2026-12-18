/**
 * Keyboard pieces for NitroUI. The native file re-exports
 * `react-native-keyboard-controller`; here the scroll view pads its content by
 * the keyboard's height, which NitroUI reports per view controller, and brings
 * the field that has focus above the keyboard.
 */
import { useEffect, useImperativeHandle, useRef, useState, type ReactElement, type ReactNode, type Ref } from 'react'
import { Keyboard, ScrollView, View, type ScrollViewProps, type ViewStyle } from 'react-native'
import { getContentOffset, scrollTo } from 'app-host'
import type { ScrollView as NativeScrollView, View as NativeView } from 'nitro-ui-renderer/hybrids'
import { focusedInput } from '~/rn/focus'
import type { ScrollViewHandle } from '~/rn/ScrollView'
import { getKeyboardInset, getWindowMetrics, subscribeKeyboard } from '~/rn/window'

/** Space kept between the field and the keyboard, on top of `bottomOffset`. */
const GAP = 12
/** How often focus is read while the keyboard is up. NitroUI 0.6.1 reports no focus change. */
const FOCUS_CHECK_MS = 200

export function KeyboardProvider({ children }: { children: ReactNode }): ReactElement {
  return children as ReactElement
}

function useKeyboardInset(): number {
  const [inset, setInset] = useState(getKeyboardInset)
  useEffect(() => subscribeKeyboard(setInset), [])
  return inset
}

export function useKeyboardVisible(): boolean {
  return useKeyboardInset() > 0
}

type AwareProps = ScrollViewProps & { bottomOffset?: number; ref?: Ref<unknown>; [key: string]: unknown }

/**
 * How far to scroll so the field shows between the scroll view's top and the keyboard: positive
 * scrolls down. Zero when it already shows, or when it is not in this scroll view's columns
 * (something drawn beside or over the page).
 */
function distanceToShow(view: NativeScrollView, field: NativeView, inset: number, bottomOffset: number): number {
  const frame = view.getFrameInWindow()
  const target = field.getFrameInWindow()
  if (target.x + target.width <= frame.x || target.x >= frame.x + frame.width) return 0
  const bottom = Math.min(frame.y + frame.height, getWindowMetrics().height - inset)
  const below = target.y + target.height + bottomOffset + GAP - bottom
  if (below > 0) return below
  const above = frame.y + GAP - target.y
  return above > 0 ? -above : 0
}

/** A scroll view that keeps its content reachable above the keyboard and the focused field in view. */
export function KeyboardAwareScrollView({ contentContainerStyle, bottomOffset = 0, children, ref, ...rest }: AwareProps): ReactElement {
  const inset = useKeyboardInset()
  const scroll = useRef<ScrollViewHandle | null>(null)
  useImperativeHandle(ref, () => scroll.current, [])

  // The keyboard came up or changed height, or focus moved to another field while it is up. The
  // first look comes after the keyboard has settled and the padding below has been laid out.
  useEffect(() => {
    if (inset <= 0) return undefined
    let shown: NativeView | null = null
    const timer = setInterval(() => {
      const field = focusedInput() as NativeView | null
      if (field === shown) return
      shown = field
      const handle = scroll.current
      const view = (handle?.native ?? null) as NativeScrollView | null
      if (field === null || handle === null || view === null) return
      const move = distanceToShow(view, field, inset, bottomOffset)
      if (Math.abs(move) < 1) return
      const content = handle.getInnerViewNode() as { getFrame(): { height: number } } | null
      const furthest = content === null ? Number.POSITIVE_INFINITY : Math.max(0, content.getFrame().height - view.getFrame().height)
      const offset = getContentOffset(view)
      scrollTo(view, offset.x, Math.max(0, Math.min(furthest, offset.y + move)), true)
    }, FOCUS_CHECK_MS)
    return () => clearInterval(timer)
  }, [inset, bottomOffset])

  return (
    <ScrollView {...rest} ref={scroll as never} contentContainerStyle={[contentContainerStyle, inset > 0 ? { paddingBottom: inset + bottomOffset } : null]}>
      {children}
    </ScrollView>
  )
}

export function KeyboardDismissBoundary({ children, style }: { children: ReactNode; style?: ViewStyle }): ReactElement {
  return <View style={style}>{children}</View>
}

export { Keyboard }
