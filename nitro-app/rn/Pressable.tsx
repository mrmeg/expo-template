import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { makeHandle, type NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { usePress, type PressEvent } from './press'
import { hostStyle } from './style'
import { accessibilityOf, useAccessibility } from './native'
import { drawnBorders, hostFor, interactionFor, touchBlocker, useOnLayout } from './View'

export interface PressableState {
  pressed: boolean
  hovered: boolean
  focused: boolean
}

export interface PressableProps {
  style?: unknown | ((state: PressableState) => unknown)
  children?: ReactNode | ((state: PressableState) => ReactNode)
  ref?: Ref<NativeHandle>
  disabled?: boolean | null
  onPress?: ((event: PressEvent) => void) | null
  onLongPress?: ((event: PressEvent) => void) | null
  onPressIn?: ((event: PressEvent) => void) | null
  onPressOut?: ((event: PressEvent) => void) | null
  delayLongPress?: number
  onLayout?: (event: LayoutChangeEvent) => void
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only'
  [prop: string]: unknown
}

export function Pressable(props: PressableProps) {
  const [pressed, setPressed] = useState(false)
  const native = useRef<NativeView | null>(null)
  useImperativeHandle(props.ref, () => makeHandle(() => native.current), [])
  useOnLayout(native, props.onLayout)

  const styleDependsOnPress = typeof props.style === 'function' || typeof props.children === 'function'
  const recognizers = usePress({
    disabled: props.disabled,
    onPress: props.onPress,
    onLongPress: props.onLongPress,
    onPressIn: props.onPressIn,
    onPressOut: props.onPressOut,
    delayLongPress: props.delayLongPress,
    onPressedChange: styleDependsOnPress ? setPressed : undefined,
    takesTaps: true,
  })

  const state: PressableState = { pressed: pressed && props.disabled !== true, hovered: false, focused: false }
  const style = typeof props.style === 'function' ? (props.style as (state: PressableState) => unknown)(state) : props.style
  const children = typeof props.children === 'function' ? props.children(state) : props.children
  const host = hostStyle(style)
  const pointerEvents = props.pointerEvents ?? host.pointerEvents
  const interactive = interactionFor(pointerEvents)
  // React Native's Pressable is one accessibility element unless told otherwise.
  useAccessibility(native, accessibilityOf(props, { accessible: props.accessible !== false, disabled: props.disabled === true, children: children }))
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
      {children}
      {host.borders === undefined ? null : drawnBorders(host.borders, host.style)}
    </Host>
  )
}

/** The older touchables, for packages that still import them. */
export function TouchableOpacity(props: PressableProps & { activeOpacity?: number }) {
  const { style, activeOpacity = 0.2, ...rest } = props
  return <Pressable {...rest} style={({ pressed }: PressableState) => [style, pressed ? { opacity: activeOpacity } : null]} />
}

export const TouchableWithoutFeedback = Pressable
export const TouchableHighlight = Pressable
