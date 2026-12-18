import { useEffect, useState, type ReactNode } from 'react'
import { Animated, AnimatedValue, loopAnimation, timing } from './Animated'
import { Easing } from './Easing'
import { hostStyle } from './style'
import { View } from './View'
import { getKeyboardInset, subscribeKeyboard } from './window'

export interface ActivityIndicatorProps {
  size?: 'small' | 'large' | number
  color?: string
  animating?: boolean
  hidesWhenStopped?: boolean
  style?: unknown
  [prop: string]: unknown
}

/** A spinner: NitroUI has no native one, so this is a ring with a dot that turns. */
export function ActivityIndicator(props: ActivityIndicatorProps) {
  const size = typeof props.size === 'number' ? props.size : props.size === 'large' ? 36 : 20
  const color = props.color ?? '#8e8e93'
  const animating = props.animating !== false
  const [turn] = useState(() => new AnimatedValue(0))
  useEffect(() => {
    if (!animating) return undefined
    const spin = loopAnimation(timing(turn, { toValue: 1, duration: 900, easing: Easing.linear }))
    spin.start()
    return () => spin.stop()
  }, [animating, turn])
  if (!animating && props.hidesWhenStopped !== false) return <View style={[{ width: size, height: size }, props.style]} />
  const stroke = Math.max(2, Math.round(size / 10))
  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, props.style]}>
      <Animated.View
        style={{
          width: size,
          height: size,
          transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
        }}
      >
        <View style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: size / 2, borderWidth: stroke, borderColor: color, opacity: 0.25 }} />
        <View style={{ position: 'absolute', left: size / 2 - stroke, top: -stroke / 2, width: stroke * 2, height: stroke * 2, borderRadius: stroke, backgroundColor: color }} />
      </Animated.View>
    </View>
  )
}

/** The status bar follows the app's colour scheme on NitroUI, so this draws nothing. */
export function StatusBar(_props: Record<string, unknown>) {
  return null
}
StatusBar.setBarStyle = (_style: string, _animated?: boolean) => {}
StatusBar.setBackgroundColor = (_color: string, _animated?: boolean) => {}
StatusBar.setHidden = (_hidden: boolean, _animation?: string) => {}
StatusBar.setTranslucent = (_translucent: boolean) => {}
StatusBar.currentHeight = 0

/** Pads its bottom by the height of the keyboard. */
export function KeyboardAvoidingView(props: { style?: unknown; children?: ReactNode; behavior?: string; keyboardVerticalOffset?: number; enabled?: boolean }) {
  const [inset, setInset] = useState(getKeyboardInset)
  useEffect(() => subscribeKeyboard(setInset), [])
  const enabled = props.enabled !== false && props.behavior !== undefined
  return <View style={[props.style, enabled && inset > 0 ? { paddingBottom: inset } : null]}>{props.children}</View>
}

/** Converts a style for a caller that needs the NitroUI props, such as an overlay component. */
export { hostStyle }
