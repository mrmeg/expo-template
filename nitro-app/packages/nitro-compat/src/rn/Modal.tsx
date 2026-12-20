import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { AnimationCurve } from 'nitro-ui-renderer'
import { BackHandler } from './apis'
import type { NativeHandle } from './handle'
import { WindowPortal } from './portal'
import { View } from './View'
import { getWindowMetrics } from './window'

export interface ModalProps {
  visible?: boolean
  transparent?: boolean
  animationType?: 'none' | 'slide' | 'fade'
  onRequestClose?: () => void
  onShow?: () => void
  onDismiss?: () => void
  children?: ReactNode
  [prop: string]: unknown
}

/** React Native's `Modal`: its children over the whole window. */
export function Modal(props: ModalProps) {
  const visible = props.visible !== false
  const surface = useRef<NativeHandle | null>(null)
  const animation = props.animationType ?? 'none'
  const onRequestClose = props.onRequestClose
  const onShow = props.onShow

  useLayoutEffect(() => {
    if (!visible) return undefined
    const view = surface.current?.native
    if (view != null && animation !== 'none') {
      if (animation === 'fade') view.opacity = 0
      else view.setTranslation(0, getWindowMetrics().height, 0)
      view.animate(0.25, AnimationCurve.EaseOut, () => {
        if (animation === 'fade') view.opacity = 1
        else view.setTranslation(0, 0, 0)
      }).startAnimation()
    }
    onShow?.()
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onRequestClose?.()
      return true
    })
    return () => back.remove()
  }, [visible, animation, onRequestClose, onShow])

  if (!visible) return null
  return (
    <WindowPortal>
      <View
        ref={surface}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: props.transparent === true ? undefined : '#ffffff' }}
      >
        {props.children}
      </View>
    </WindowPortal>
  )
}
