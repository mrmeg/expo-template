/**
 * The sheet the kit's `BottomSheet` presents. On React Native this is
 * `@expo/ui`'s native sheet; on NitroUI it is drawn over the window: a scrim
 * and a panel that rises from the bottom edge to the snap point, and closes
 * on a tap outside or a pull down on its top edge.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Animated, Easing } from '~/rn/index'
import { PanResponder } from '~/rn/PanResponder'
import { Pressable } from '~/rn/Pressable'
import { View } from '~/rn/View'
import { WindowPortal } from '~/rn/portal'
import { flattenStyle } from '~/rn/style'
import { getKeyboardInset, getWindowMetrics, subscribeKeyboard, subscribeWindow } from '~/rn/window'

export interface BottomSheetProps {
  /** The snap point shown, or -1 for closed. */
  index?: number
  snapPoints?: (string | number)[]
  /** `null` hides the grabber; the kit then draws its own. */
  handleComponent?: null | undefined
  enablePanDownToClose?: boolean
  onChange?: (index: number) => void
  onClose?: () => void
  backgroundStyle?: unknown
  children?: ReactNode
}

const TOP_GAP = 56
const OPEN_MS = 300
const CLOSE_MS = 220

function heightFor(point: string | number | undefined, windowHeight: number): number {
  const limit = windowHeight - TOP_GAP
  if (typeof point === 'number') return Math.min(limit, point)
  if (typeof point === 'string' && point.endsWith('%')) return Math.min(limit, (windowHeight * Number.parseFloat(point)) / 100)
  return Math.min(limit, windowHeight * 0.5)
}

export function BottomSheet({ index = -1, snapPoints, handleComponent, enablePanDownToClose = true, onChange, onClose, backgroundStyle, children }: BottomSheetProps) {
  const open = index >= 0
  const [mounted, setMounted] = useState(open)
  const [, redraw] = useState(0)
  const [progress] = useState(() => new Animated.Value(0))
  const [drag] = useState(() => new Animated.Value(0))
  const handlers = useRef({ onClose: onClose, onChange: onChange, closable: enablePanDownToClose })
  handlers.current = { onClose: onClose, onChange: onChange, closable: enablePanDownToClose }

  useEffect(() => {
    const window = subscribeWindow(() => redraw(count => count + 1))
    const keyboard = subscribeKeyboard(() => redraw(count => count + 1))
    return () => {
      window()
      keyboard()
    }
  }, [])

  if (open && !mounted) setMounted(true)

  useEffect(() => {
    if (!mounted) return
    if (open) {
      drag.setValue(0)
      Animated.timing(progress, { toValue: 1, duration: OPEN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start()
      return
    }
    Animated.timing(progress, { toValue: 0, duration: CLOSE_MS, easing: Easing.in(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
      if (!finished) return
      setMounted(false)
      handlers.current.onClose?.()
    })
  }, [open, mounted, progress, drag])

  const dismiss = () => {
    if (!handlers.current.closable) return
    handlers.current.onChange?.(-1)
    // A controlled parent closes by changing `index`; an uncontrolled one hears `onClose` after the slide.
    Animated.timing(progress, { toValue: 0, duration: CLOSE_MS, easing: Easing.in(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
      if (!finished) return
      setMounted(false)
      handlers.current.onClose?.()
    })
  }

  const [responder] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => handlers.current.closable && gesture.dy > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderMove: (_event, gesture) => drag.setValue(Math.max(0, gesture.dy)),
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dy > 90 || gesture.vy > 0.8) dismiss()
      else Animated.timing(drag, { toValue: 0, duration: 160, useNativeDriver: false }).start()
    },
    onPanResponderTerminate: () => drag.setValue(0),
  }))

  if (!mounted) return null

  const metrics = getWindowMetrics()
  const keyboard = getKeyboardInset()
  const height = Math.min(metrics.height - TOP_GAP, heightFor(snapPoints?.[Math.max(0, index)] ?? snapPoints?.[snapPoints.length - 1], metrics.height) + keyboard)
  const surface = flattenStyle(backgroundStyle) ?? {}
  const radius = (surface.borderTopLeftRadius as number | undefined) ?? 20
  const translateY = Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag)

  return (
    <WindowPortal>
      <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', opacity: progress }}>
        <Pressable style={{ flex: 1 }} onPress={dismiss} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[
          { position: 'absolute', left: 0, right: 0, bottom: 0, height: height, paddingBottom: keyboard, borderTopLeftRadius: radius, borderTopRightRadius: radius, overflow: 'hidden', backgroundColor: '#ffffff' },
          surface,
          { transform: [{ translateY: translateY }] },
        ]}
      >
        <View style={{ height: handleComponent === null ? 12 : 20, alignItems: 'center', justifyContent: 'center' }} {...responder.panHandlers}>
          {handleComponent === null ? null : <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(127,127,127,0.5)' }} />}
        </View>
        <View style={{ flex: 1 }}>{children}</View>
      </Animated.View>
    </WindowPortal>
  )
}
