import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode, type Ref, type RefObject } from 'react'
import { PassthroughView } from 'app-host'
import { Platform } from 'nitro-ui-core'
import { GestureRecognizerState, PanGestureRecognizer, View as HostView, type TapGestureRecognizer } from 'nitro-ui-renderer'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { makeHandle, type NativeHandle } from './handle'
import { placeAboutOrigin } from './host'
import { checkLayout, trackLayout, type LayoutChangeEvent } from './layoutEvents'
import { accessibilityOf, useAccessibility } from './native'
import { tapRecognizer, tapTouch, type ResponderEvent } from './press'
import { hostStyle, type BorderEdges } from './style'
import { noteUnsupported } from './unsupported'
import type { PanResponderConfig } from './PanResponder'

export interface ViewProps {
  style?: unknown
  children?: ReactNode
  ref?: Ref<NativeHandle>
  onLayout?: (event: LayoutChangeEvent) => void
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only'
  /** Set by spreading `PanResponder.create(...).panHandlers`. */
  __panResponder?: PanResponderConfig
  /** Whether the view takes a tap no view inside it took. Returning true keeps it from the views around. */
  onStartShouldSetResponder?: (event: ResponderEvent) => boolean
  onResponderGrant?: (event: ResponderEvent) => void
  onResponderRelease?: (event: ResponderEvent) => void
  onTouchStart?: (event: ResponderEvent) => void
  onTouchEnd?: (event: ResponderEvent) => void
  [prop: string]: unknown
}

/** Reports the view's frame to `onLayout` after mount and whenever it changes. */
export function useOnLayout(view: RefObject<NativeView | null>, onLayout: ((event: LayoutChangeEvent) => void) | undefined): void {
  const latest = useRef(onLayout)
  const listening = onLayout !== undefined
  useLayoutEffect(() => {
    latest.current = onLayout
  })
  useLayoutEffect(() => {
    const native = view.current
    if (!listening || native === null) return undefined
    return trackLayout(native, event => latest.current?.(event))
  }, [listening, view])
  useLayoutEffect(() => {
    if (listening && view.current !== null) checkLayout(view.current)
  })
}

/** Keeps a `transformOrigin` transform in place as the view's size changes (`host.ts`). */
export function useTransformOrigin(view: RefObject<NativeView | null>, active: boolean): void {
  useLayoutEffect(() => {
    const native = view.current
    if (!active || native === null) return undefined
    return trackLayout(native, () => placeAboutOrigin(native))
  }, [active, view])
}

/** Per-side borders, drawn as strips over the edges the layout engine reserved for them. */
export function borderStrips(borders: BorderEdges): ReactNode[] {
  const strips: ReactNode[] = []
  const { top, right, bottom, left } = borders
  if (top > 0 && borders.topColor != null) {
    strips.push(<HostView key="rn-border-top" isUserInteractionEnabled={false} layout={{ position: 'absolute', top: -top, left: -left, right: -right, height: top }} style={{ background: borders.topColor as string }} />)
  }
  if (bottom > 0 && borders.bottomColor != null) {
    strips.push(<HostView key="rn-border-bottom" isUserInteractionEnabled={false} layout={{ position: 'absolute', bottom: -bottom, left: -left, right: -right, height: bottom }} style={{ background: borders.bottomColor as string }} />)
  }
  if (left > 0 && borders.leftColor != null) {
    strips.push(<HostView key="rn-border-left" isUserInteractionEnabled={false} layout={{ position: 'absolute', left: -left, top: -top, bottom: -bottom, width: left }} style={{ background: borders.leftColor as string }} />)
  }
  if (right > 0 && borders.rightColor != null) {
    strips.push(<HostView key="rn-border-right" isUserInteractionEnabled={false} layout={{ position: 'absolute', right: -right, top: -top, bottom: -bottom, width: right }} style={{ background: borders.rightColor as string }} />)
  }
  return strips
}

/** Whether touches reach the view, from React Native's `pointerEvents`. */
export function interactionFor(pointerEvents: unknown): boolean | undefined {
  if (pointerEvents === 'none') return false
  return undefined
}

let blocker: PanGestureRecognizer[] | undefined

/**
 * What makes a view without gestures take the touches that land on it, on Android.
 *
 * A React Native view is in the way of what is behind it: a tap on a dialog's card does not reach
 * the backdrop under the card. On iOS a NitroUI view is too. On Android a NitroUI view takes a touch
 * only while it has a gesture recognizer (`NitroViewGroup.dispatchTouchEvent`), and otherwise the
 * touch goes on to whatever is drawn behind. One recognizer that is switched off, shared by every
 * such view, makes the view take the touch and does nothing else: ancestors' recognizers watch the
 * touch on its way down, so they still fire.
 */
export function touchBlocker(): PanGestureRecognizer[] | undefined {
  if (Platform.OS !== 'android') return undefined
  if (blocker === undefined) {
    const off = new PanGestureRecognizer()
    off.isEnabled = false
    blocker = [off]
  }
  return blocker
}

/**
 * The host view for a `pointerEvents` value. `box-none` (children take touches, the view itself
 * lets them through) is the app module's `PassthroughView` on iOS; on Android it is a plain view
 * with no recognizer, which already behaves that way. `PassthroughView` draws no gradient or
 * shadow, so a `box-none` view with one stays a plain view and is reported.
 */
export function hostFor(pointerEvents: unknown, style: { background?: unknown; boxShadow?: unknown } | undefined): typeof HostView {
  if (pointerEvents !== 'box-none' || Platform.OS !== 'ios') return HostView
  if (style?.boxShadow !== undefined || (typeof style?.background === 'object' && style.background !== null)) {
    noteUnsupported('pointerEvents box-none with a gradient or shadow', 'the view takes the touches its children miss')
    return HostView
  }
  return PassthroughView as unknown as typeof HostView
}

function usePanResponder(config: PanResponderConfig | undefined): PanGestureRecognizer[] | undefined {
  const latest = useRef(config)
  useLayoutEffect(() => {
    latest.current = config
  })
  const active = config !== undefined
  return useMemo(() => {
    if (!active) return undefined
    const pan = new PanGestureRecognizer()
    const stateOf = (recognizer: PanGestureRecognizer, view: NativeView) => {
      const translation = recognizer.translation(view)
      const velocity = recognizer.velocity(view)
      return {
        dx: translation.x, dy: translation.y,
        vx: velocity.x / 1000, vy: velocity.y / 1000,
        moveX: 0, moveY: 0, x0: 0, y0: 0,
        numberActiveTouches: recognizer.numberOfTouches,
        stateID: 0,
      }
    }
    const event = { nativeEvent: { pageX: 0, pageY: 0, locationX: 0, locationY: 0, touches: [] }, stopPropagation() {}, preventDefault() {} }
    pan.gestureRecognizerShouldBegin = (recognizer, view) => {
      const handlers = latest.current
      if (handlers === undefined) return false
      const state = stateOf(recognizer, view)
      if (handlers.onMoveShouldSetPanResponder !== undefined) return handlers.onMoveShouldSetPanResponder(event, state) === true
      if (handlers.onMoveShouldSetPanResponderCapture !== undefined) return handlers.onMoveShouldSetPanResponderCapture(event, state) === true
      if (handlers.onStartShouldSetPanResponder !== undefined) return handlers.onStartShouldSetPanResponder(event, state) === true
      return true
    }
    pan.onPan = (recognizer, view) => {
      const handlers = latest.current
      if (handlers === undefined) return
      const state = stateOf(recognizer, view)
      switch (recognizer.state) {
        case GestureRecognizerState.Began:
          handlers.onPanResponderGrant?.(event, state)
          handlers.onPanResponderMove?.(event, state)
          break
        case GestureRecognizerState.Changed:
          handlers.onPanResponderMove?.(event, state)
          break
        case GestureRecognizerState.Ended:
          handlers.onPanResponderRelease?.(event, state)
          break
        case GestureRecognizerState.Cancelled:
        case GestureRecognizerState.Failed:
          handlers.onPanResponderTerminate?.(event, state)
          break
        default:
      }
    }
    return [pan]
  }, [active])
}

/**
 * React Native's responder props, for taps. A view with `onStartShouldSetResponder` is asked when
 * a tap lands on it that nothing inside it took; saying yes keeps the tap from the views around it
 * (a dialog's card inside its backdrop). The touch handlers run for the views that are asked, with
 * the finger going down and up at once: NitroUI reports a tap when it has happened.
 */
function useResponder(props: ViewProps): TapGestureRecognizer[] | undefined {
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })
  const active = typeof props.onStartShouldSetResponder === 'function'
  return useMemo(() => {
    if (!active) return undefined
    const recognizer = tapRecognizer({
      claims() {
        const { start, end } = tapTouch()
        const now = latest.current
        const took = now.onStartShouldSetResponder?.(start) === true
        if (took) now.onResponderGrant?.(start)
        now.onTouchStart?.(start)
        now.onTouchEnd?.(end)
        return took
      },
      fire() {
        latest.current.onResponderRelease?.(tapTouch().end)
      },
    }, false)
    return [recognizer]
  }, [active])
}

export function View(props: ViewProps) {
  const host = hostStyle(props.style)
  const native = useRef<NativeView | null>(null)
  useImperativeHandle(props.ref, () => makeHandle(() => native.current), [])
  useOnLayout(native, props.onLayout)
  useTransformOrigin(native, host.extras?.origin !== undefined)
  const pan = usePanResponder(props.__panResponder)
  const responder = useResponder(props)
  const recognizers = useMemo(() => (pan === undefined || responder === undefined ? pan ?? responder : [...pan, ...responder]), [pan, responder])
  useAccessibility(native, accessibilityOf(props, { children: props.children }))
  const pointerEvents = props.pointerEvents ?? host.pointerEvents
  const interactive = interactionFor(pointerEvents)
  const Host = hostFor(pointerEvents, host.style as { background?: unknown; boxShadow?: unknown } | undefined)
  return (
    <Host
      ref={native as Ref<never>}
      layout={host.layout}
      style={host.style}
      rn={host.extras}
      isUserInteractionEnabled={interactive}
      gestureRecognizers={recognizers ?? (pointerEvents === 'box-none' ? undefined : touchBlocker())}
    >
      {props.children}
      {host.borders === undefined ? null : borderStrips(host.borders)}
    </Host>
  )
}

/** `SafeAreaView` from React Native: the kit pads for the safe area itself, so this is a plain view. */
export const SafeAreaView = View
