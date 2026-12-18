/** `PanResponder` on a NitroUI pan recognizer. Spread `panHandlers` on a `View`. */
export interface PanGestureState {
  dx: number
  dy: number
  vx: number
  vy: number
  /** NitroUI reports no touch position, only movement, so these stay 0. */
  moveX: number
  moveY: number
  x0: number
  y0: number
  numberActiveTouches: number
  stateID: number
}

type PanEvent = { nativeEvent: Record<string, unknown> }
type Decide = (event: PanEvent, state: PanGestureState) => boolean
type Handle = (event: PanEvent, state: PanGestureState) => void

export interface PanResponderConfig {
  onStartShouldSetPanResponder?: Decide
  onStartShouldSetPanResponderCapture?: Decide
  onMoveShouldSetPanResponder?: Decide
  onMoveShouldSetPanResponderCapture?: Decide
  onPanResponderGrant?: Handle
  onPanResponderMove?: Handle
  onPanResponderRelease?: Handle
  onPanResponderTerminate?: Handle
  onPanResponderTerminationRequest?: Decide
  onShouldBlockNativeResponder?: Decide
}

export const PanResponder = {
  create(config: PanResponderConfig) {
    return { panHandlers: { __panResponder: config } }
  },
}
