/**
 * The slider's control for NitroUI. The other files hand it to `@expo/ui`'s
 * SwiftUI or Compose slider; NitroUI has no slider, so this one is a track
 * and a thumb moved by a pan.
 */
import { useRef, useState } from 'react'
import { PanResponder, View, type StyleProp, type ViewStyle } from 'react-native'

export interface NativeSliderProps {
  value: number
  minimumValue: number
  maximumValue: number
  step: number
  disabled: boolean
  onValueChange: (value: number) => void
  minimumTrackTintColor: string
  maximumTrackTintColor: string
  thumbTintColor: string
  activeTickColor: string
  inactiveTickColor: string
  style?: StyleProp<ViewStyle>
}

const THUMB = 24
const TRACK = 4
const HEIGHT = 32

export function NativeSlider({ value, minimumValue, maximumValue, step, disabled, onValueChange, minimumTrackTintColor, maximumTrackTintColor, thumbTintColor, style }: NativeSliderProps) {
  const [width, setWidth] = useState(0)
  const latest = useRef({ value: value, width: width, start: value })
  latest.current.value = value
  latest.current.width = width

  const span = maximumValue - minimumValue
  const ratio = span <= 0 ? 0 : Math.min(1, Math.max(0, (value - minimumValue) / span))
  const travel = Math.max(0, width - THUMB)

  const [responder] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) >= Math.abs(gesture.dy),
    onPanResponderGrant: () => {
      latest.current.start = latest.current.value
    },
    onPanResponderMove: (_event, gesture) => {
      const usable = Math.max(1, latest.current.width - THUMB)
      let next = latest.current.start + (gesture.dx / usable) * span
      if (step > 0) next = Math.round((next - minimumValue) / step) * step + minimumValue
      next = Math.min(maximumValue, Math.max(minimumValue, next))
      if (next !== latest.current.value) onValueChange(next)
    },
  }))

  return (
    <View
      style={[{ height: HEIGHT, justifyContent: 'center', opacity: disabled ? 0.5 : 1 }, style]}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      pointerEvents={disabled ? 'none' : 'auto'}
      {...responder.panHandlers}
    >
      <View style={{ height: TRACK, borderRadius: TRACK / 2, backgroundColor: maximumTrackTintColor, marginHorizontal: THUMB / 2 }}>
        <View style={{ height: TRACK, borderRadius: TRACK / 2, backgroundColor: minimumTrackTintColor, width: `${ratio * 100}%` }} />
      </View>
      <View
        style={{
          position: 'absolute',
          left: travel * ratio,
          top: (HEIGHT - THUMB) / 2,
          width: THUMB,
          height: THUMB,
          borderRadius: THUMB / 2,
          backgroundColor: thumbTintColor,
          boxShadow: '0px 1px 3px rgba(0,0,0,0.25)',
        }}
        pointerEvents="none"
      />
    </View>
  )
}
