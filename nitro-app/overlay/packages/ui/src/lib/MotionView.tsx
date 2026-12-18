'use no memo'
/**
 * `MotionView` for NitroUI: a `View` whose `transition*` styles animate.
 *
 * The web file leaves the transition to CSS and the native file to Reanimated.
 * NitroUI has neither, so this one runs the transition itself: when a
 * transitioned property (`opacity`, `height`, `transform`) changes between two
 * renders, it draws the frames between the old value and the new one.
 *
 * A value that is not a number on either side (`height: undefined` to a
 * measured height) is applied at once, as CSS does for `auto`.
 */
import { useEffect, useLayoutEffect, useReducer, useRef } from 'react'
import { Easing, StyleSheet, View } from 'react-native'
import { mergeRefs, useDirectStyle } from '~/rn/direct'
import type { MotionViewProps } from 'original:packages/ui/src/lib/MotionView.tsx'

export type { MotionStyle, MotionViewProps, NativeAnimatedStyle } from 'original:packages/ui/src/lib/MotionView.tsx'

type Values = Record<string, number>
type Flat = Record<string, unknown>

interface Track {
  from: number
  to: number
  start: number
  duration: number
  ease: (t: number) => number
}

const EASINGS: Record<string, (t: number) => number> = {
  linear: Easing.linear,
  ease: Easing.bezier(0.25, 0.1, 0.25, 1),
  'ease-in': Easing.bezier(0.42, 0, 1, 1),
  'ease-out': Easing.bezier(0, 0, 0.58, 1),
  'ease-in-out': Easing.bezier(0.42, 0, 0.58, 1),
}

const TRANSFORM_KEYS = ['translateX', 'translateY', 'scale', 'scaleX', 'scaleY', 'rotate'] as const

function milliseconds(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value !== 'string') return 0
  const amount = Number.parseFloat(value)
  if (Number.isNaN(amount)) return 0
  return value.endsWith('ms') ? amount : value.endsWith('s') ? amount * 1000 : amount
}

function degrees(value: unknown): number | undefined {
  if (typeof value === 'number') return value
  if (typeof value !== 'string') return undefined
  const amount = Number.parseFloat(value)
  if (Number.isNaN(amount)) return undefined
  return value.endsWith('rad') ? (amount * 180) / Math.PI : amount
}

/** The numbers a style asks for, by the name each is animated under. */
function targetsOf(flat: Flat): Values {
  const values: Values = {}
  if (typeof flat.opacity === 'number') values.opacity = flat.opacity
  if (typeof flat.height === 'number') values.height = flat.height
  if (Array.isArray(flat.transform)) {
    for (const entry of flat.transform as Record<string, unknown>[]) {
      for (const key of TRANSFORM_KEYS) {
        if (!(key in entry)) continue
        const value = key === 'rotate' ? degrees(entry[key]) : entry[key]
        if (typeof value === 'number') values[`transform.${key}`] = value
      }
    }
  }
  return values
}

function transitioned(flat: Flat): Set<string> {
  const property = flat.transitionProperty
  const names = Array.isArray(property) ? (property as string[]) : typeof property === 'string' ? property.split(',').map(name => name.trim()) : []
  return new Set(names)
}


function valueAt(track: Track, time: number): number {
  const progress = track.duration <= 0 ? 1 : Math.min(1, Math.max(0, (time - track.start) / track.duration))
  return track.from + (track.to - track.from) * track.ease(progress)
}

/** `flat` with the properties in transition replaced by their values at `time`. */
function styleAt(flat: Flat, tracks: ReadonlyMap<string, Track>, time: number): Flat {
  if (tracks.size === 0) return flat
  const drawn: Flat = { ...flat }
  const moving: Values = {}
  for (const [key, track] of tracks) moving[key] = valueAt(track, time)
  if (moving.opacity !== undefined) drawn.opacity = moving.opacity
  if (moving.height !== undefined) drawn.height = moving.height
  if (Array.isArray(flat.transform)) {
    drawn.transform = (flat.transform as Record<string, unknown>[]).map(entry => {
      const next: Record<string, unknown> = { ...entry }
      for (const key of TRANSFORM_KEYS) {
        const value = moving[`transform.${key}`]
        if (key in entry && value !== undefined) next[key] = key === 'rotate' ? `${value}deg` : value
      }
      return next
    })
  }
  return drawn
}

export function MotionView({ onTransitionEnd, style, ...props }: MotionViewProps) {
  const [, redraw] = useReducer((count: number) => count + 1, 0)
  const tracks = useRef(new Map<string, Track>())
  const previous = useRef<Values | undefined>(undefined)
  const frame = useRef<number | undefined>(undefined)
  const ended = useRef(onTransitionEnd)
  const target = useDirectStyle()

  const flat = (StyleSheet.flatten(style as never) ?? {}) as Flat
  const latest = useRef(flat)
  latest.current = flat
  const targets = targetsOf(flat)
  const now = Date.now()

  // Started during render, so the frame that carries a new target already draws the old value.
  const before = previous.current
  if (before !== undefined) {
    const properties = transitioned(flat)
    const duration = milliseconds(flat.transitionDuration)
    const delay = milliseconds(flat.transitionDelay)
    const ease = EASINGS[String(flat.transitionTimingFunction ?? 'ease')] ?? (EASINGS.ease as (t: number) => number)
    for (const key of new Set([...Object.keys(before), ...Object.keys(targets)])) {
      const from = before[key]
      const to = targets[key]
      if (from === to) continue
      const property = key.startsWith('transform.') ? 'transform' : key
      const running = tracks.current.get(key)
      if (from === undefined || to === undefined || duration <= 0 || !(properties.has(property) || properties.has('all'))) {
        tracks.current.delete(key)
        continue
      }
      const current = running === undefined ? from : valueAt(running, now)
      tracks.current.set(key, { from: current, to: to, start: now + delay, duration: duration, ease: ease })
    }
  }
  previous.current = targets

  useLayoutEffect(() => {
    ended.current = onTransitionEnd
  })

  useEffect(() => {
    if (tracks.current.size === 0 || frame.current !== undefined) return undefined
    const step = () => {
      frame.current = undefined
      const time = Date.now()
      let finished = false
      for (const [key, track] of tracks.current) {
        if (time >= track.start + track.duration) {
          tracks.current.delete(key)
          finished = true
        }
      }
      // Drawn on the view itself; a render only when the view cannot take it (see `rn/direct.ts`).
      if (!target.apply(styleAt(latest.current, tracks.current, time))) redraw()
      if (finished) ended.current?.()
      if (tracks.current.size > 0) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
    return undefined
  })

  useEffect(() => () => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current)
  }, [])

  const drawn = styleAt(flat, tracks.current, now)
  useLayoutEffect(() => {
    target.rendered(drawn)
  })

  return <View style={drawn} {...props} ref={mergeRefs(target.ref, (props as { ref?: unknown }).ref) as never} />
}
