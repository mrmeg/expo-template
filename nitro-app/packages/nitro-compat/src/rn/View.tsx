import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode, type Ref, type RefObject } from 'react'
import { PassthroughView } from '@mrmeg/nitro-host'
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

type CornerName = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
const CORNER_SIDES: Record<CornerName, readonly ['top' | 'bottom', 'left' | 'right']> = {
  topLeft: ['top', 'left'], topRight: ['top', 'right'], bottomLeft: ['bottom', 'left'], bottomRight: ['bottom', 'right'],
}
const ALL_CORNERS: CornerName[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']

/**
 * Per-side borders of a view with rounded corners, where a native border can draw them.
 *
 * A strip is straight, so around a rounded corner it leaves the corner square: the last item of an
 * outline ToggleGroup (no left border, right corners rounded) showed a rounded fill in a square
 * frame. When the sides that have a border share one width and colour, and every rounded corner
 * lies between two of them, a native border draws them: a view the size of this one, pushed out
 * past each side that has no border, inside a view that cuts those sides off.
 */
function borderFrame(borders: BorderEdges, style: { cornerRadius?: unknown; maskedCorners?: unknown } | undefined): ReactNode | undefined {
  const radius = typeof style?.cornerRadius === 'number' ? style.cornerRadius : 0
  if (radius <= 0) return undefined
  const sides = [
    { width: borders.top, color: borders.topColor },
    { width: borders.right, color: borders.rightColor },
    { width: borders.bottom, color: borders.bottomColor },
    { width: borders.left, color: borders.leftColor },
  ].filter(side => side.width > 0)
  const first = sides[0]
  if (first === undefined || first.color == null) return undefined
  if (sides.some(side => side.width !== first.width || side.color !== first.color)) return undefined
  const rounded = Array.isArray(style?.maskedCorners) ? style.maskedCorners as CornerName[] : ALL_CORNERS
  if (rounded.some(corner => CORNER_SIDES[corner].some(side => borders[side] <= 0))) return undefined
  const width = first.width
  const past = (side: number) => (side > 0 ? 0 : -width)
  return (
    <HostView
      key="rn-border-frame"
      isUserInteractionEnabled={false}
      layout={{ position: 'absolute', top: -borders.top, right: -borders.right, bottom: -borders.bottom, left: -borders.left, overflow: 'hidden' }}
    >
      <HostView
        isUserInteractionEnabled={false}
        layout={{ position: 'absolute', top: past(borders.top), right: past(borders.right), bottom: past(borders.bottom), left: past(borders.left), borderWidth: width }}
        style={{ borderColor: first.color as string, cornerRadius: radius, maskedCorners: rounded }}
      />
    </HostView>
  )
}

/** Per-side borders: one native border where that can draw them (`borderFrame`), else strips. */
export function drawnBorders(borders: BorderEdges, style: unknown): ReactNode {
  return borderFrame(borders, style as { cornerRadius?: unknown; maskedCorners?: unknown } | undefined) ?? borderStrips(borders)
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

/** How far a drag is taken to have gone when a view is asked whether it wants the drag. */
const CLAIM_TRAVEL = 24

type PanState = { dx: number; dy: number; vx: number; vy: number }

/**
 * The gesture state a view is asked about, once, when the drag starts.
 *
 * React Native asks `onMoveShouldSetPanResponder` on every move, so a rule such as the Drawer's
 * "more than 10 points sideways" passes a few moves in. A NitroUI pan recognizer asks once, at the
 * moment the system decides the finger is dragging, and its translation is then close to zero (iOS
 * measures from that moment; Android from the touch, a slop's width away). The direction is known
 * all the same, from the velocity. So the question is put as React Native would put it a few moves
 * later: the same direction, `CLAIM_TRAVEL` points along it. The moves and the release that follow
 * carry the recognizer's real translation.
 */
function claimState<State extends PanState>(state: State): State {
  const travelled = Math.hypot(state.dx, state.dy)
  if (travelled >= CLAIM_TRAVEL) return state
  const speed = Math.hypot(state.vx, state.vy)
  if (speed > 0) return { ...state, dx: (state.vx / speed) * CLAIM_TRAVEL, dy: (state.vy / speed) * CLAIM_TRAVEL }
  if (travelled > 0) return { ...state, dx: (state.dx / travelled) * CLAIM_TRAVEL, dy: (state.dy / travelled) * CLAIM_TRAVEL }
  return state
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
      const state = claimState(stateOf(recognizer, view))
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
  // `display: "contents"`: no box. NitroUI's layout has no such mode, and leaving the view out gives
  // the same result: its children are laid out in its parent. The kit wraps a Button, Badge and
  // ThemeSelector in such a view, so that `fullWidth` and `flex: 1` reach the parent row or column.
  if (host.contents) return <>{props.children}</>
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
      {host.borders === undefined ? null : drawnBorders(host.borders, host.style)}
    </Host>
  )
}

/** `SafeAreaView` from React Native: the kit pads for the safe area itself, so this is a plain view. */
export const SafeAreaView = View
