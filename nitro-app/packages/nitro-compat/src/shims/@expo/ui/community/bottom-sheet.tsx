/**
 * The sheet the kit's `BottomSheet` presents. On React Native this is
 * `@expo/ui`'s native sheet; on NitroUI it is drawn over the window: a scrim
 * and a panel that rises from the bottom edge to the snap point. A pull on its
 * top edge moves it between the snap points or closes it, a tap there steps
 * through them, and a tap outside or Android Back closes it.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Animated, BackHandler, Easing } from '~/rn/index'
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
const SNAP_MS = 220
/** The strip at the top edge that takes the pull and the tap, as a native sheet's grabber does. */
const GRAB_HEIGHT = 28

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
  // How far the panel sits below its tallest snap point: the current snap point's share, plus the finger's.
  const [lowered] = useState(() => new Animated.Value(0))
  const [drag] = useState(() => new Animated.Value(0))

  const metrics = getWindowMetrics()
  const keyboard = getKeyboardInset()
  const points = snapPoints === undefined || snapPoints.length === 0 ? [undefined] : snapPoints
  const heights = points.map(point => Math.min(metrics.height - TOP_GAP, heightFor(point, metrics.height) + keyboard))
  const tallest = Math.max(...heights)
  const shown = Math.min(heights.length - 1, Math.max(0, index))
  const rest = tallest - (heights[shown] as number)

  const live = useRef({ onClose: onClose, onChange: onChange, closable: enablePanDownToClose, heights: heights, tallest: tallest, rest: rest, shown: shown, open: open })
  live.current = { onClose: onClose, onChange: onChange, closable: enablePanDownToClose, heights: heights, tallest: tallest, rest: rest, shown: shown, open: open }

  useEffect(() => {
    const window = subscribeWindow(() => redraw(count => count + 1))
    const keyboardChanges = subscribeKeyboard(() => redraw(count => count + 1))
    return () => {
      window()
      keyboardChanges()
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
      live.current.onClose?.()
    })
  }, [open, mounted, progress, drag])

  // A new snap point (the kit's handle, or a pull that settled) slides the panel to it.
  const opened = useRef(false)
  useEffect(() => {
    if (!mounted || !open) {
      opened.current = false
      return
    }
    if (!opened.current) {
      opened.current = true
      lowered.setValue(rest)
      return
    }
    Animated.timing(lowered, { toValue: rest, duration: SNAP_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start()
  }, [mounted, open, rest, lowered])

  const dismiss = () => {
    if (!live.current.closable) return
    live.current.onChange?.(-1)
    // A controlled parent closes by changing `index`; an uncontrolled one hears `onClose` after the slide.
    Animated.timing(progress, { toValue: 0, duration: CLOSE_MS, easing: Easing.in(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
      if (!finished) return
      setMounted(false)
      live.current.onClose?.()
    })
  }

  // Android Back closes the sheet and stops there.
  useEffect(() => {
    if (!mounted || !open) return undefined
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss()
      return true
    })
    return () => back.remove()
    // `dismiss` reads the latest props from `live`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, open])

  const [responder] = useState(() => PanResponder.create({
    // The strip is the grabber and nothing else, so every pull on it is the sheet's. (NitroUI asks
    // before the finger has moved, when the gesture has no direction yet to judge it by.)
    onMoveShouldSetPanResponder: () => true,
    // Up as far as the tallest snap point, down as far as the finger goes.
    onPanResponderMove: (_event, gesture) => drag.setValue(Math.max(-live.current.rest, gesture.dy)),
    onPanResponderRelease: (_event, gesture) => {
      const current = live.current
      const position = Math.max(0, current.rest + gesture.dy)
      // Where the panel would coast to, then the nearest place it can rest: a snap point, or closed.
      const coasting = position + gesture.vy * 140
      let target = current.shown
      let distance = Number.POSITIVE_INFINITY
      current.heights.forEach((height, at) => {
        const away = Math.abs(coasting - (current.tallest - height))
        if (away < distance) {
          distance = away
          target = at
        }
      })
      const lowest = Math.min(...current.heights)
      if (current.closable && coasting > current.tallest - lowest / 2) {
        dismiss()
        return
      }
      // The finger's share becomes the panel's own, so nothing jumps while it settles.
      lowered.setValue(position)
      drag.setValue(0)
      if (target === current.shown) {
        Animated.timing(lowered, { toValue: current.rest, duration: SNAP_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start()
        return
      }
      Animated.timing(lowered, { toValue: current.tallest - (current.heights[target] as number), duration: SNAP_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start()
      current.onChange?.(target)
    },
    onPanResponderTerminate: () => drag.setValue(0),
  }))

  if (!mounted) return null

  const surface = flattenStyle(backgroundStyle) ?? {}
  const radius = (surface.borderTopLeftRadius as number | undefined) ?? 20
  const translateY = Animated.add(Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [tallest, 0] }), lowered), drag)
  const ownGrabber = handleComponent !== null
  // A tap on the grabber steps through the snap points, which is what the kit's own handle does under it.
  const cycle = () => {
    const current = live.current
    if (current.heights.length > 1) current.onChange?.((current.shown + 1) % current.heights.length)
  }

  return (
    <WindowPortal>
      <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', opacity: progress }}>
        <Pressable style={{ flex: 1 }} onPress={dismiss} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[
          { position: 'absolute', left: 0, right: 0, bottom: 0, height: tallest, borderTopLeftRadius: radius, borderTopRightRadius: radius, overflow: 'hidden', backgroundColor: '#ffffff' },
          surface,
          { transform: [{ translateY: translateY }] },
        ]}
      >
        {/* The part of the panel in view: what is below the current snap point is off the bottom edge. */}
        <View style={{ height: (heights[shown] as number), paddingTop: ownGrabber ? 20 : 0, paddingBottom: keyboard }}>
          <View style={{ flex: 1 }}>{children}</View>
        </View>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: GRAB_HEIGHT, alignItems: 'center', justifyContent: 'center' }} {...responder.panHandlers}>
          <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={cycle} accessibilityLabel="Change sheet height" />
          {ownGrabber ? <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(127,127,127,0.5)' }} pointerEvents="none" /> : null}
        </View>
      </Animated.View>
    </WindowPortal>
  )
}
