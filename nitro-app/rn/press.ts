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
 *
 * Who gets a tap follows React Native: the innermost view that wants it, and
 * nobody else. A tap on a button inside a pressable card presses the button
 * only, and a tap on a dialog's card does not reach the backdrop the card is
 * drawn in. UIKit already works that way: of the tap recognizers under the
 * finger it lets one recognize, innermost first, and moves on to the next when
 * that one declines. On Android NitroUI lets every recognizer under the finger
 * fire, outermost first, so there the taps of one touch are collected and
 * settled here (`settle`).
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Platform } from 'nitro-ui-core'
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

/** A view's part in deciding who gets a tap. */
export interface TapTarget {
  /** Whether the view takes the tap. Asked from the innermost view outwards until one says yes. */
  claims(): boolean
  /** Runs on the view that took the tap. */
  fire(): void
}

/** Android: the views one touch tapped, outermost first, until the touch has been delivered. */
const tapped: TapTarget[] = []
let settling: ReturnType<typeof setTimeout> | undefined

function settle(): void {
  settling = undefined
  const chain = tapped.splice(0)
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const target = chain[index]!
    if (target.claims()) {
      target.fire()
      return
    }
  }
}

/**
 * A tap recognizer that takes part in the rule above. `always` says the view takes every tap that
 * reaches it (a pressable), which saves asking.
 */
export function tapRecognizer(target: TapTarget, always: boolean): TapGestureRecognizer {
  const tap = new TapGestureRecognizer()
  if (Platform.OS === 'android') {
    tap.onTap = () => {
      tapped.push(target)
      // A timer, not a microtask: the recognizers of one touch are called one native call at a time.
      settling ??= setTimeout(settle, 0)
    }
  } else {
    if (!always) tap.gestureRecognizerShouldBegin = () => target.claims()
    tap.onTap = () => target.fire()
  }
  return tap
}

/** The event a responder callback receives. NitroUI reports that a tap landed, not where. */
export interface ResponderEvent {
  nativeEvent: {
    identifier: number
    timestamp: number
    pageX: number
    pageY: number
    locationX: number
    locationY: number
    touches: { identifier: number }[]
    changedTouches: { identifier: number }[]
  }
  stopPropagation(): void
  preventDefault(): void
  persist(): void
}

let touch: { start: ResponderEvent; end: ResponderEvent } | undefined
let lastStamp = 0

/**
 * The finger-down and finger-up events of the tap being delivered. Every view asked about one tap
 * gets the same pair, as in React Native, where code tells one touch from the next by comparing them.
 */
export function tapTouch(): { start: ResponderEvent; end: ResponderEvent } {
  if (touch === undefined) {
    lastStamp = Math.max(lastStamp + 2, Date.now())
    const event = (timestamp: number, down: boolean): ResponderEvent => ({
      nativeEvent: {
        identifier: 1, timestamp: timestamp, pageX: 0, pageY: 0, locationX: 0, locationY: 0,
        touches: down ? [{ identifier: 1 }] : [],
        changedTouches: [{ identifier: 1 }],
      },
      stopPropagation() {},
      preventDefault() {},
      persist() {},
    })
    touch = { start: event(lastStamp, true), end: event(lastStamp + 1, false) }
    setTimeout(() => {
      touch = undefined
    }, 0)
  }
  return touch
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
  /**
   * Take taps even with no handler, as React Native's `Pressable` does: an empty pressable around
   * a card is how a tap on the card is kept from the pressable behind it.
   */
  takesTaps?: boolean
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
  const wantsTap = !disabled && (config.takesTaps === true || config.onPress != null || config.onPressIn != null || config.onPressOut != null)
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
      const pressed: TapTarget = {
        claims: () => true,
        fire() {
          flash()
          latest.current.onPress?.(pressEvent())
        },
      }
      list.push(tapRecognizer(pressed, true))
    }
    return { list: list.length === 0 ? undefined : list, release: release }
  }, [wantsTap, wantsLongPress, delay])

  useLayoutEffect(() => recognizers.release, [recognizers])
  return recognizers.list
}
