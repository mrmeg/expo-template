import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { setStatusBarStyle, type StatusBarStyle } from '@mrmeg/nitro-host'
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

export type RNStatusBarStyle = 'default' | 'light-content' | 'dark-content'

export interface StatusBarProps {
  barStyle?: RNStatusBarStyle | null
  animated?: boolean
  hidden?: boolean
  backgroundColor?: string
  translucent?: boolean
  [prop: string]: unknown
}

/** Maps React Native's `barStyle` values onto `app-host`'s `StatusBarStyle`. */
export function mapStatusBarStyle(style: string | null | undefined): StatusBarStyle {
  if (style === 'light-content') return 'light'
  if (style === 'dark-content') return 'dark'
  return 'auto'
}

function applyNativeStatusBar(style: StatusBarStyle): void {
  if (typeof setStatusBarStyle === 'function') {
    setStatusBarStyle(style)
  }
}

interface StatusBarEntry {
  barStyle: string | null | undefined
}

const statusBarStack: StatusBarEntry[] = []

function syncStatusBarStack(): void {
  const top = statusBarStack[statusBarStack.length - 1]
  applyNativeStatusBar(top === undefined ? 'auto' : mapStatusBarStyle(top.barStyle))
}

/**
 * Controls status bar icon appearance via `app-host`'s `setStatusBarStyle`.
 * Mounted instances stack like React Native's `StatusBar`: mounting a light-content
 * bar inside MediaViewer or fullscreen Video overrides the themed bar underneath,
 * and unmounting restores the previous mounted entry (or `'auto'` when none remain).
 */
export function StatusBar(props: StatusBarProps) {
  const entry = useRef<StatusBarEntry | null>(null)
  const barStyle = props.barStyle

  useLayoutEffect(() => {
    const current: StatusBarEntry = { barStyle: barStyle }
    entry.current = current
    statusBarStack.push(current)
    syncStatusBarStack()
    return () => {
      const index = statusBarStack.lastIndexOf(current)
      if (index !== -1) statusBarStack.splice(index, 1)
      entry.current = null
      syncStatusBarStack()
    }
  }, [])

  useLayoutEffect(() => {
    if (entry.current === null) return
    if (entry.current.barStyle === barStyle) return
    entry.current.barStyle = barStyle
    syncStatusBarStack()
  }, [barStyle])

  return null
}

StatusBar.setBarStyle = (style: string, _animated?: boolean) => {
  applyNativeStatusBar(mapStatusBarStyle(style))
}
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
