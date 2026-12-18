import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode, type Ref, type RefObject } from 'react'
import { GestureRecognizerState, PanGestureRecognizer, View as HostView } from 'nitro-ui-renderer'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { makeHandle, type NativeHandle } from './handle'
import { placeAboutOrigin } from './host'
import { checkLayout, trackLayout, type LayoutChangeEvent } from './layoutEvents'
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
  if (pointerEvents === 'box-none') noteUnsupported('pointerEvents box-none', 'the view takes the touches its children miss')
  return undefined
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

export function View(props: ViewProps) {
  const host = hostStyle(props.style)
  const native = useRef<NativeView | null>(null)
  useImperativeHandle(props.ref, () => makeHandle(() => native.current), [])
  useOnLayout(native, props.onLayout)
  useTransformOrigin(native, host.extras?.origin !== undefined)
  const pan = usePanResponder(props.__panResponder)
  const interactive = interactionFor(props.pointerEvents ?? host.pointerEvents)
  return (
    <HostView
      ref={native as Ref<never>}
      layout={host.layout}
      style={host.style}
      rn={host.extras}
      isUserInteractionEnabled={interactive}
      gestureRecognizers={pan}
    >
      {props.children}
      {host.borders === undefined ? null : borderStrips(host.borders)}
    </HostView>
  )
}

/** `SafeAreaView` from React Native: the kit pads for the safe area itself, so this is a plain view. */
export const SafeAreaView = View
