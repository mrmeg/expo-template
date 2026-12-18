/**
 * Press handling on NitroUI gesture recognizers.
 *
 * A tap recognizer fires `onPress`: it fails when the finger moves, so a row in
 * a scrolling page still scrolls. NitroUI 0.6.1 recognizes one gesture per
 * touch, so nothing can watch the finger go down alongside the tap without
 * taking the scroll away from the page. The pressed state is therefore shown
 * as a short flash when the tap lands, not while the finger rests. (NitroUI's
 * main branch adds `shouldRecognizeSimultaneouslyWith`, which makes a real
 * pressed state possible.)
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  GestureRecognizerState,
  LongPressGestureRecognizer,
  TapGestureRecognizer,
} from 'nitro-ui-renderer'

type Recognizer = TapGestureRecognizer | LongPressGestureRecognizer

export interface PressEvent {
  nativeEvent: { pageX: number; pageY: number; locationX: number; locationY: number; timestamp: number }
  stopPropagation(): void
  preventDefault(): void
  persist(): void
  defaultPrevented: boolean
}

export function pressEvent(): PressEvent {
  return {
    nativeEvent: { pageX: 0, pageY: 0, locationX: 0, locationY: 0, timestamp: Date.now() },
    stopPropagation() {},
    preventDefault() {},
    persist() {},
    defaultPrevented: false,
  }
}

export interface PressConfig {
  disabled?: boolean | null
  onPress?: ((event: PressEvent) => void) | null
  onLongPress?: ((event: PressEvent) => void) | null
  onPressIn?: ((event: PressEvent) => void) | null
  onPressOut?: ((event: PressEvent) => void) | null
  delayLongPress?: number
  /** Receives the pressed state, for a style that depends on it. */
  onPressedChange?: (pressed: boolean) => void
}

/** How long a tapped view stays drawn as pressed. */
const FLASH_MS = 110

/** Views currently drawn as pressed. A scroll that starts under the finger releases them. */
const pressedNow = new Set<() => void>()

/** Ends every pressed state. A scroll view calls it when it starts to move. */
export function releasePresses(): void {
  if (pressedNow.size === 0) return
  for (const release of [...pressedNow]) release()
}

/** The gesture recognizers for a pressable view, or undefined when it needs none. */
export function usePress(config: PressConfig): Recognizer[] | undefined {
  const latest = useRef(config)
  useLayoutEffect(() => {
    latest.current = config
  })

  const disabled = config.disabled === true
  const wantsTap = !disabled && (config.onPress != null || config.onPressIn != null || config.onPressOut != null)
  const wantsLongPress = !disabled && config.onLongPress != null
  const delay = config.delayLongPress ?? 500

  const recognizers = useMemo(() => {
    const list: Recognizer[] = []
    let timer: ReturnType<typeof setTimeout> | undefined
    const release = () => {
      if (timer === undefined) return
      clearTimeout(timer)
      timer = undefined
      pressedNow.delete(release)
      latest.current.onPressedChange?.(false)
      latest.current.onPressOut?.(pressEvent())
    }
    const flash = () => {
      if (timer !== undefined) clearTimeout(timer)
      else {
        pressedNow.add(release)
        latest.current.onPressedChange?.(true)
        latest.current.onPressIn?.(pressEvent())
      }
      timer = setTimeout(release, FLASH_MS)
    }
    if (wantsLongPress) {
      const hold = new LongPressGestureRecognizer()
      hold.minimumPressDuration = delay / 1000
      hold.onLongPress = recognizer => {
        if (recognizer.state !== GestureRecognizerState.Began) return
        flash()
        latest.current.onLongPress?.(pressEvent())
      }
      list.push(hold)
    }
    if (wantsTap) {
      const tap = new TapGestureRecognizer()
      tap.onTap = () => {
        flash()
        latest.current.onPress?.(pressEvent())
      }
      list.push(tap)
    }
    return { list: list.length === 0 ? undefined : list, release: release }
  }, [wantsTap, wantsLongPress, delay])

  useLayoutEffect(() => recognizers.release, [recognizers])
  return recognizers.list
}
