/**
 * Main-thread `react-native-reanimated` compatibility shim for NitroUI.
 *
 * NitroUI executes JavaScript directly on the UI thread, so worklets and
 * `runOnJS` / `runOnUI` run inline without thread hops. Animated views apply
 * frame updates straight onto their native view handles via `~/rn/direct`
 * (`useDirectStyle`), avoiding React state updates per frame so Suspense and
 * lazy routes are never starved.
 */
import {
  createElement,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type ComponentType,
  type Ref,
} from 'react'
import { AccessibilityInfo } from '~/rn/apis'
import { mergeRefs, useDirectStyle } from '~/rn/direct'
import { Easing as BaseEasing, type EasingFunction } from '~/rn/Easing'
import { Image, type ImageProps } from '~/rn/Image'
import { FlatList, type FlatListProps } from '~/rn/lists'
import { ScrollView, type NativeScrollEvent, type ScrollViewProps } from '~/rn/ScrollView'
import { Text, type TextProps } from '~/rn/Text'
import { View, type ViewProps } from '~/rn/View'

// --- Types ---------------------------------------------------------------------------------------

export type AnimatableValue = number | string | number[]
export type AnimationCallback = (finished?: boolean, current?: AnimatableValue) => void

export enum ReduceMotion {
  System = 'system',
  Always = 'always',
  Never = 'never',
}

export const Extrapolation = {
  EXTEND: 'extend',
  CLAMP: 'clamp',
  IDENTITY: 'identity',
} as const

export type ExtrapolationMode = (typeof Extrapolation)[keyof typeof Extrapolation]
export type ExtrapolationType =
  | ExtrapolationMode
  | {
      extrapolateLeft?: ExtrapolationMode
      extrapolateRight?: ExtrapolationMode
    }

/** Reanimated v2/v3 alias. */
export const Extrapolate = Extrapolation

export interface WithTimingConfig {
  duration?: number
  easing?: EasingFunction
  reduceMotion?: ReduceMotion
}

export interface WithSpringConfig {
  mass?: number
  damping?: number
  stiffness?: number
  velocity?: number
  overshootClamping?: boolean
  restDisplacementThreshold?: number
  restSpeedThreshold?: number
  duration?: number
  dampingRatio?: number
  clamp?: { min?: number; max?: number }
  reduceMotion?: ReduceMotion
}

export interface WithDecayConfig {
  velocity?: number
  deceleration?: number
  clamp?: [number, number]
  velocityFactor?: number
  rubberBandEffect?: boolean
  rubberBandFactor?: number
  reduceMotion?: ReduceMotion
}

export interface SharedValue<T = unknown> {
  value: T
  get(): T
  set(value: T | ((value: T) => T)): void
  addListener(listenerID: number, listener: (value: T) => void): void
  removeListener(listenerID: number): void
  modify(modifier?: <U extends T>(value: U) => U, forceUpdate?: boolean): void
}

export type DerivedValue<T> = Readonly<SharedValue<T>>
export type AnimatedStyle<T = Record<string, unknown>> = T
export type AnimatedProps<T = Record<string, unknown>> = Partial<T>
export type EntryExitAnimationFunction = LayoutAnimationBuilder | BaseAnimationBuilder
export type LayoutAnimationFunction = LayoutAnimationBuilder | BaseAnimationBuilder

// --- Clock, reduced motion, and shared RAF loop --------------------------------------------------

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

let cachedReducedMotion = false

function shouldReduceMotion(policy?: ReduceMotion): boolean {
  if (policy === ReduceMotion.Always) return true
  if (policy === ReduceMotion.Never) return false
  return cachedReducedMotion
}

type FrameStep = (now: number) => boolean
const activeSteps = new Set<FrameStep>()
let scheduledFrame: ReturnType<typeof setTimeout> | number | undefined
let scheduledWithTimeout = false
let inFrameBatch = false
const batchedFlushes = new Set<() => void>()

function scheduleNextFrame(): void {
  if (scheduledFrame !== undefined) return
  if (typeof globalThis.requestAnimationFrame === 'function') {
    scheduledWithTimeout = false
    scheduledFrame = globalThis.requestAnimationFrame(runFrame)
  } else {
    scheduledWithTimeout = true
    scheduledFrame = setTimeout(runFrame, 16)
  }
}

function runFrame(): void {
  scheduledFrame = undefined
  scheduledWithTimeout = false
  const now = nowMs()
  inFrameBatch = true
  try {
    for (const step of [...activeSteps]) {
      if (!activeSteps.has(step)) continue
      let keepRunning = false
      try {
        keepRunning = step(now)
      } catch (error) {
        console.error(error)
      }
      if (!keepRunning) activeSteps.delete(step)
    }
  } finally {
    inFrameBatch = false
    flushBatchedNotifications()
  }
  if (activeSteps.size > 0) scheduleNextFrame()
}

function flushBatchedNotifications(): void {
  if (batchedFlushes.size === 0) return
  const pending = [...batchedFlushes]
  batchedFlushes.clear()
  for (const notify of pending) {
    try {
      notify()
    } catch (error) {
      console.error(error)
    }
  }
}

function enqueueBatchedFlush(fn: () => void): void {
  if (inFrameBatch) {
    batchedFlushes.add(fn)
  } else {
    fn()
  }
}

function addFrameStep(step: FrameStep): () => void {
  activeSteps.add(step)
  scheduleNextFrame()
  return () => {
    activeSteps.delete(step)
    if (activeSteps.size === 0 && scheduledFrame !== undefined) {
      if (scheduledWithTimeout) clearTimeout(scheduledFrame as ReturnType<typeof setTimeout>)
      else if (typeof globalThis.cancelAnimationFrame === 'function') {
        globalThis.cancelAnimationFrame(scheduledFrame as number)
      }
      scheduledFrame = undefined
      scheduledWithTimeout = false
    }
  }
}

// --- Easing --------------------------------------------------------------------------------------

export type BezierEasingResult = EasingFunction & { factory: () => EasingFunction }

function bezier(x1: number, y1: number, x2: number, y2: number): BezierEasingResult {
  const fn = BaseEasing.bezier(x1, y1, x2, y2) as BezierEasingResult
  fn.factory = () => fn
  return fn
}

export const Easing = {
  ...BaseEasing,
  bezier,
  bezierFn: BaseEasing.bezier,
}

export type { EasingFunction }

// --- Color parsing & interpolation ---------------------------------------------------------------

type RGBA = [number, number, number, number]

const NAMED_COLORS: Record<string, RGBA> = {
  transparent: [0, 0, 0, 0],
  black: [0, 0, 0, 1],
  white: [255, 255, 255, 1],
  red: [255, 0, 0, 1],
  green: [0, 128, 0, 1],
  blue: [0, 0, 255, 1],
  yellow: [255, 255, 0, 1],
  cyan: [0, 255, 255, 1],
  magenta: [255, 0, 255, 1],
  gray: [128, 128, 128, 1],
  grey: [128, 128, 128, 1],
  orange: [255, 165, 0, 1],
  purple: [128, 0, 128, 1],
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = (((h % 360) + 360) % 360) / 360
  const sat = Math.max(0, Math.min(1, s))
  const light = Math.max(0, Math.min(1, l))
  if (sat === 0) {
    const v = Math.round(light * 255)
    return [v, v, v]
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat
  const p = 2 * light - q
  const hue2rgb = (t: number) => {
    let x = t
    if (x < 0) x += 1
    if (x > 1) x -= 1
    if (x < 1 / 6) return p + (q - p) * 6 * x
    if (x < 1 / 2) return q
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
    return p
  }
  return [
    Math.round(hue2rgb(hue + 1 / 3) * 255),
    Math.round(hue2rgb(hue) * 255),
    Math.round(hue2rgb(hue - 1 / 3) * 255),
  ]
}

function parseColor(input: string): RGBA | undefined {
  const trimmed = input.trim().toLowerCase()
  if (trimmed in NAMED_COLORS) return NAMED_COLORS[trimmed]

  const hex = /^#([0-9a-f]{3,8})$/i.exec(trimmed)
  if (hex !== null) {
    let digits = hex[1]!
    if (digits.length === 3 || digits.length === 4) {
      digits = [...digits].map(ch => ch + ch).join('')
    }
    if (digits.length === 6) {
      const n = Number.parseInt(digits, 16)
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]
    }
    if (digits.length === 8) {
      const n = Number.parseInt(digits, 16)
      return [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, (n & 255) / 255]
    }
    return undefined
  }

  const rgb = /^rgba?\(([^)]+)\)$/i.exec(trimmed)
  if (rgb !== null) {
    const parts = rgb[1]!.split(/[\s,/]+/).filter(Boolean).map(Number)
    if (parts.length < 3 || parts.some(part => !Number.isFinite(part))) return undefined
    return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1]
  }

  const hsl = /^hsla?\(([^)]+)\)$/i.exec(trimmed)
  if (hsl !== null) {
    const tokens = hsl[1]!.split(/[\s,/]+/).filter(Boolean)
    if (tokens.length < 3) return undefined
    const h = Number.parseFloat(tokens[0]!)
    const s = Number.parseFloat(tokens[1]!) / (tokens[1]!.endsWith('%') ? 100 : 1)
    const l = Number.parseFloat(tokens[2]!) / (tokens[2]!.endsWith('%') ? 100 : 1)
    const a = tokens[3] !== undefined ? Number.parseFloat(tokens[3]) : 1
    if (![h, s, l, a].every(Number.isFinite)) return undefined
    const [r, g, b] = hslToRgb(h, s, l)
    return [r, g, b, a]
  }

  return undefined
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
    else if (max === gn) h = ((bn - rn) / d + 2) / 6
    else h = ((rn - gn) / d + 4) / 6
  }
  const s = max === 0 ? 0 : d / max
  return [h, s, max]
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6)
  const f = h * 6 - i
  const p = v * (1 - s)
  const q = v * (1 - f * s)
  const t = v * (1 - (1 - f) * s)
  let r = 0
  let g = 0
  let b = 0
  switch (((i % 6) + 6) % 6) {
    case 0: r = v; g = t; b = p; break
    case 1: r = q; g = v; b = p; break
    case 2: r = p; g = v; b = t; break
    case 3: r = p; g = q; b = v; break
    case 4: r = t; g = p; b = v; break
    case 5: r = v; g = p; b = q; break
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)]
}

function formatRgba(r: number, g: number, b: number, a: number): string {
  const cr = Math.round(Math.max(0, Math.min(255, r)))
  const cg = Math.round(Math.max(0, Math.min(255, g)))
  const cb = Math.round(Math.max(0, Math.min(255, b)))
  const ca = Math.round(Math.max(0, Math.min(1, a)) * 1000) / 1000
  return `rgba(${cr}, ${cg}, ${cb}, ${ca})`
}

export function interpolate(
  value: number,
  inputRange: readonly number[],
  outputRange: readonly number[],
  extrapolation?: ExtrapolationType,
): number {
  const len = Math.min(inputRange.length, outputRange.length)
  if (len === 0) return value
  if (len === 1) return outputRange[0]!

  const left: ExtrapolationMode =
    typeof extrapolation === 'string'
      ? extrapolation
      : (extrapolation?.extrapolateLeft ?? Extrapolation.EXTEND)
  const right: ExtrapolationMode =
    typeof extrapolation === 'string'
      ? extrapolation
      : (extrapolation?.extrapolateRight ?? Extrapolation.EXTEND)

  let segment = 1
  while (segment < len - 1 && value > inputRange[segment]!) segment++

  const inputMin = inputRange[segment - 1]!
  const inputMax = inputRange[segment]!
  const outputMin = outputRange[segment - 1]!
  const outputMax = outputRange[segment]!

  if (value < inputRange[0]!) {
    if (left === Extrapolation.IDENTITY) return value
    if (left === Extrapolation.CLAMP) return outputRange[0]!
  }
  if (value > inputRange[len - 1]!) {
    if (right === Extrapolation.IDENTITY) return value
    if (right === Extrapolation.CLAMP) return outputRange[len - 1]!
  }

  if (outputMin === outputMax) return outputMin
  if (inputMin === inputMax) return value <= inputMin ? outputMin : outputMax

  const progress = (value - inputMin) / (inputMax - inputMin)
  return outputMin + progress * (outputMax - outputMin)
}

export function interpolateColor(
  value: number,
  inputRange: readonly number[],
  outputRange: readonly string[],
  colorSpace: 'RGB' | 'HSV' = 'RGB',
): string {
  const len = Math.min(inputRange.length, outputRange.length)
  if (len === 0) return 'rgba(0, 0, 0, 0)'
  const parsed = outputRange.slice(0, len).map(c => parseColor(c) ?? [0, 0, 0, 1] as RGBA)
  if (len === 1) return formatRgba(...parsed[0]!)

  if (value <= inputRange[0]!) return formatRgba(...parsed[0]!)
  if (value >= inputRange[len - 1]!) return formatRgba(...parsed[len - 1]!)

  let segment = 1
  while (segment < len - 1 && value > inputRange[segment]!) segment++

  const inMin = inputRange[segment - 1]!
  const inMax = inputRange[segment]!
  const t = inMin === inMax ? 0 : Math.max(0, Math.min(1, (value - inMin) / (inMax - inMin)))
  const from = parsed[segment - 1]!
  const to = parsed[segment]!
  const alpha = from[3] + (to[3] - from[3]) * t

  if (colorSpace === 'HSV') {
    const [h1, s1, v1] = rgbToHsv(from[0], from[1], from[2])
    const [h2, s2, v2] = rgbToHsv(to[0], to[1], to[2])
    let dh = h2 - h1
    if (dh > 0.5) dh -= 1
    else if (dh < -0.5) dh += 1
    const h = (((h1 + dh * t) % 1) + 1) % 1
    const s = s1 + (s2 - s1) * t
    const v = v1 + (v2 - v1) * t
    const [r, g, b] = hsvToRgb(h, s, v)
    return formatRgba(r, g, b, alpha)
  }

  return formatRgba(
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t,
    alpha,
  )
}

// --- Animation descriptors -----------------------------------------------------------------------

const ANIMATION_TAG = Symbol.for('nitro.reanimated.animation')

interface AnimationRunner {
  velocity: number
  /** Returns true if finished synchronously at start. */
  start(current: unknown, startTime: number, previousVelocity: number): { value: unknown; finished: boolean }
  step(now: number): { value: unknown; finished: boolean }
  cancel(current: unknown): void
}

interface AnimationDescriptor<T = number> {
  readonly [ANIMATION_TAG]: true
  readonly __toValue: T
  create(): AnimationRunner
  reverse?(target: T): AnimationDescriptor<T>
}

function isAnimationDescriptor(value: unknown): value is AnimationDescriptor<unknown> {
  return value !== null && typeof value === 'object' && (value as Record<symbol, unknown>)[ANIMATION_TAG] === true
}

function parseSuffixed(value: unknown): { num: number; suffix: string } | undefined {
  if (typeof value !== 'string') return undefined
  const match = /^(-?\d*\.?\d+)([a-z%]+)$/i.exec(value.trim())
  if (match === null) return undefined
  const num = Number.parseFloat(match[1]!)
  return Number.isFinite(num) ? { num, suffix: match[2]! } : undefined
}

const DEFAULT_TIMING_EASING = Easing.inOut(Easing.quad)

export function withTiming<T extends AnimatableValue>(
  toValue: T,
  userConfig?: WithTimingConfig,
  callback?: AnimationCallback,
): T {
  const duration = userConfig?.duration ?? 300
  const easing = userConfig?.easing ?? DEFAULT_TIMING_EASING
  const reduceMotion = userConfig?.reduceMotion

  const descriptor: AnimationDescriptor<T> = {
    [ANIMATION_TAG]: true,
    __toValue: toValue,
    create(): AnimationRunner {
      let fromValue: unknown = toValue
      let startAt = 0
      let lastTime = 0
      let lastNum = 0
      let finished = false
      let fromColor: RGBA | undefined
      let toColor: RGBA | undefined
      let fromSuffixed: { num: number; suffix: string } | undefined
      let toSuffixed: { num: number; suffix: string } | undefined

      const notifyOnce = (done: boolean, current: unknown) => {
        if (finished) return
        finished = true
        callback?.(done, current as AnimatableValue)
      }

      const runner: AnimationRunner = {
        velocity: 0,
        start(current, startTime) {
          fromValue = current
          startAt = startTime
          lastTime = startTime
          if (typeof current === 'number') lastNum = current

          if (shouldReduceMotion(reduceMotion) || duration <= 0 || Object.is(current, toValue)) {
            notifyOnce(true, toValue)
            return { value: toValue, finished: true }
          }

          if (typeof toValue === 'string' && typeof current === 'string') {
            const fc = parseColor(current)
            const tc = parseColor(toValue)
            if (fc !== undefined && tc !== undefined) {
              fromColor = fc
              toColor = tc
            } else {
              const fs = parseSuffixed(current)
              const ts = parseSuffixed(toValue)
              if (fs !== undefined && ts !== undefined && fs.suffix === ts.suffix) {
                fromSuffixed = fs
                toSuffixed = ts
              }
            }
          }

          return { value: current, finished: false }
        },
        step(now) {
          if (finished) return { value: toValue, finished: true }
          const progress = Math.min(1, Math.max(0, (now - startAt) / duration))
          const eased = easing(progress)
          let next: unknown = toValue

          if (progress >= 1) {
            runner.velocity = 0
            notifyOnce(true, toValue)
            return { value: toValue, finished: true }
          }

          if (typeof fromValue === 'number' && typeof toValue === 'number') {
            next = fromValue + (toValue - fromValue) * eased
            const dt = (now - lastTime) / 1000
            if (dt > 0) runner.velocity = ((next as number) - lastNum) / dt
            lastNum = next as number
            lastTime = now
          } else if (fromColor !== undefined && toColor !== undefined) {
            next = formatRgba(
              fromColor[0] + (toColor[0] - fromColor[0]) * eased,
              fromColor[1] + (toColor[1] - fromColor[1]) * eased,
              fromColor[2] + (toColor[2] - fromColor[2]) * eased,
              fromColor[3] + (toColor[3] - fromColor[3]) * eased,
            )
          } else if (fromSuffixed !== undefined && toSuffixed !== undefined) {
            const interpolated = fromSuffixed.num + (toSuffixed.num - fromSuffixed.num) * eased
            next = `${interpolated}${toSuffixed.suffix}`
          } else if (Array.isArray(fromValue) && Array.isArray(toValue)) {
            next = (toValue as number[]).map((target, index) => {
              const start = (fromValue as number[])[index] ?? 0
              return start + (target - start) * eased
            })
          }

          return { value: next, finished: false }
        },
        cancel(current) {
          notifyOnce(false, current)
        },
      }
      return runner
    },
    reverse(target: T) {
      return withTiming(target, userConfig) as unknown as AnimationDescriptor<T>
    },
  }

  return descriptor as unknown as T
}

function resolveSpringPhysics(config: WithSpringConfig | undefined): {
  mass: number
  stiffness: number
  damping: number
} {
  const mass = Math.max(0.01, config?.mass ?? 1)
  if (config?.stiffness !== undefined || config?.damping !== undefined) {
    return {
      mass,
      stiffness: Math.max(0.01, config?.stiffness ?? 100),
      damping: Math.max(0.01, config?.damping ?? 10),
    }
  }
  if (config?.duration !== undefined || config?.dampingRatio !== undefined) {
    const durationSec = Math.max(0.01, (config?.duration ?? 500) / 1000)
    const dampingRatio = Math.max(0.05, config?.dampingRatio ?? 0.5)
    // Perceptual spring duration mapping matching Reanimated / SwiftUI feel.
    const omega0 = (2 * Math.PI) / durationSec
    const stiffness = mass * omega0 * omega0
    const damping = 2 * dampingRatio * Math.sqrt(stiffness * mass)
    return { mass, stiffness, damping }
  }
  return { mass, stiffness: 100, damping: 10 }
}

const MAX_SPRING_DURATION_MS = 60_000

export function withSpring<T extends AnimatableValue>(
  toValue: T,
  userConfig?: WithSpringConfig,
  callback?: AnimationCallback,
): T {
  const { mass, stiffness, damping } = resolveSpringPhysics(userConfig)
  const overshootClamping = userConfig?.overshootClamping === true
  const clampRange = userConfig?.clamp
  const reduceMotion = userConfig?.reduceMotion

  const descriptor: AnimationDescriptor<T> = {
    [ANIMATION_TAG]: true,
    __toValue: toValue,
    create(): AnimationRunner {
      let from = 0
      let target = 0
      let position = 0
      let velocity = 0
      let suffix: string | undefined
      let startAt = 0
      let lastTime = 0
      let restDisplacement = 0.001
      let restSpeed = 0.001
      let finished = false

      const notifyOnce = (done: boolean, current: unknown) => {
        if (finished) return
        finished = true
        callback?.(done, current as AnimatableValue)
      }

      const format = (num: number): unknown => (suffix !== undefined ? `${num}${suffix}` : num)

      const runner: AnimationRunner = {
        velocity: 0,
        start(current, startTime, previousVelocity) {
          startAt = startTime
          lastTime = startTime
          if (shouldReduceMotion(reduceMotion)) {
            notifyOnce(true, toValue)
            return { value: toValue, finished: true }
          }

          if (typeof toValue === 'number' && typeof current === 'number') {
            from = current
            target = toValue
          } else {
            const fs = parseSuffixed(current)
            const ts = parseSuffixed(toValue)
            if (fs !== undefined && ts !== undefined && fs.suffix === ts.suffix) {
              from = fs.num
              target = ts.num
              suffix = ts.suffix
            } else {
              notifyOnce(true, toValue)
              return { value: toValue, finished: true }
            }
          }

          position = from
          velocity = userConfig?.velocity ?? previousVelocity ?? 0
          runner.velocity = velocity

          const span = Math.max(Math.abs(target - from), 1e-6)
          // Scale default thresholds with span so small ranges (e.g. scale 1 -> 0.97)
          // animate smoothly instead of snapping on frame 1.
          restDisplacement = userConfig?.restDisplacementThreshold ?? Math.min(0.001, span * 0.001)
          restSpeed = userConfig?.restSpeedThreshold ?? Math.min(0.001, span * 0.01)

          if (Math.abs(position - target) < restDisplacement && Math.abs(velocity) < restSpeed) {
            notifyOnce(true, toValue)
            return { value: toValue, finished: true }
          }

          return { value: current, finished: false }
        },
        step(now) {
          if (finished) return { value: toValue, finished: true }
          const dtMs = Math.min(64, Math.max(1, now - lastTime))
          lastTime = now

          // Sub-step semi-implicit Euler at 1 ms for unconditional stability even on stiff springs.
          const subSteps = Math.max(1, Math.ceil(dtMs))
          const stepSec = dtMs / (subSteps * 1000)

          for (let i = 0; i < subSteps; i++) {
            const displacement = position - target
            const force = -stiffness * displacement - damping * velocity
            velocity += (force / mass) * stepSec
            position += velocity * stepSec
          }

          if (clampRange !== undefined) {
            if (clampRange.min !== undefined && position < clampRange.min) {
              position = clampRange.min
              velocity = 0
            }
            if (clampRange.max !== undefined && position > clampRange.max) {
              position = clampRange.max
              velocity = 0
            }
          }

          runner.velocity = velocity

          const overshot =
            overshootClamping &&
            ((from < target && position > target) || (from > target && position < target))
          const atRest =
            Math.abs(position - target) <= restDisplacement && Math.abs(velocity) <= restSpeed
          const timedOut = now - startAt >= MAX_SPRING_DURATION_MS

          if (overshot || atRest || timedOut) {
            runner.velocity = 0
            notifyOnce(true, toValue)
            return { value: toValue, finished: true }
          }

          return { value: format(position), finished: false }
        },
        cancel(current) {
          notifyOnce(false, current)
        },
      }
      return runner
    },
    reverse(target: T) {
      return withSpring(target, userConfig) as unknown as AnimationDescriptor<T>
    },
  }

  return descriptor as unknown as T
}

export function withDecay(userConfig: WithDecayConfig, callback?: AnimationCallback): number {
  const deceleration = userConfig.deceleration ?? 0.998
  const velocityFactor = userConfig.velocityFactor ?? 1
  const clamp = userConfig.clamp
  const reduceMotion = userConfig.reduceMotion

  const descriptor: AnimationDescriptor<number> = {
    [ANIMATION_TAG]: true,
    __toValue: 0,
    create(): AnimationRunner {
      let position = 0
      let velocity = 0
      let lastTime = 0
      let finished = false

      const notifyOnce = (done: boolean, current: number) => {
        if (finished) return
        finished = true
        callback?.(done, current)
      }

      const runner: AnimationRunner = {
        velocity: 0,
        start(current, startTime, previousVelocity) {
          position = typeof current === 'number' ? current : 0
          velocity = (userConfig.velocity ?? previousVelocity ?? 0) * velocityFactor
          runner.velocity = velocity
          lastTime = startTime
          if (shouldReduceMotion(reduceMotion) || Math.abs(velocity) < 1) {
            notifyOnce(true, position)
            return { value: position, finished: true }
          }
          return { value: position, finished: false }
        },
        step(now) {
          if (finished) return { value: position, finished: true }
          const dtMs = Math.min(64, Math.max(1, now - lastTime))
          lastTime = now
          const kv = Math.pow(deceleration, dtMs)
          const kx = (deceleration * (1 - kv)) / (1 - deceleration)
          // velocity is in units/second -> convert to units/ms
          const vPerMs = velocity / 1000
          position += vPerMs * kx
          velocity = vPerMs * kv * 1000
          runner.velocity = velocity

          let clamped = false
          if (clamp !== undefined) {
            if (position < clamp[0]) {
              position = clamp[0]
              clamped = true
            } else if (position > clamp[1]) {
              position = clamp[1]
              clamped = true
            }
          }

          if (clamped || Math.abs(velocity) < 1) {
            runner.velocity = 0
            notifyOnce(true, position)
            return { value: position, finished: true }
          }
          return { value: position, finished: false }
        },
        cancel(current) {
          notifyOnce(false, typeof current === 'number' ? current : position)
        },
      }
      return runner
    },
  }

  return descriptor as unknown as number
}

function toDescriptor<T>(item: T): AnimationDescriptor<T> {
  if (isAnimationDescriptor(item)) return item as AnimationDescriptor<T>
  return {
    [ANIMATION_TAG]: true,
    __toValue: item,
    create(): AnimationRunner {
      return {
        velocity: 0,
        start() {
          return { value: item, finished: true }
        },
        step() {
          return { value: item, finished: true }
        },
        cancel() {},
      }
    },
  }
}

export function withDelay<T>(delayMs: number, delayedAnimation: T): T {
  const innerDescriptor = toDescriptor(delayedAnimation)
  const delay = Math.max(0, delayMs)

  const descriptor: AnimationDescriptor<T> = {
    [ANIMATION_TAG]: true,
    __toValue: innerDescriptor.__toValue,
    create(): AnimationRunner {
      let inner: AnimationRunner | undefined
      let startAt = 0
      let initial: unknown
      let prevVel = 0
      let cancelled = false

      const runner: AnimationRunner = {
        velocity: 0,
        start(current, startTime, previousVelocity) {
          initial = current
          startAt = startTime
          prevVel = previousVelocity
          if (delay <= 0) {
            inner = innerDescriptor.create()
            const res = inner.start(current, startTime, previousVelocity)
            runner.velocity = inner.velocity
            return res
          }
          return { value: current, finished: false }
        },
        step(now) {
          if (cancelled) return { value: initial, finished: true }
          if (inner === undefined) {
            if (now - startAt < delay) return { value: initial, finished: false }
            inner = innerDescriptor.create()
            const started = inner.start(initial, startAt + delay, prevVel)
            runner.velocity = inner.velocity
            if (started.finished) return started
          }
          const res = inner.step(now)
          runner.velocity = inner.velocity
          return res
        },
        cancel(current) {
          cancelled = true
          if (inner !== undefined) {
            inner.cancel(current)
          } else {
            // Notify any wrapped callback that the delayed animation was cancelled.
            const created = innerDescriptor.create()
            created.cancel(current)
          }
        },
      }
      return runner
    },
    reverse(target: T) {
      const rev = innerDescriptor.reverse ? innerDescriptor.reverse(target) : toDescriptor(target)
      return withDelay(delay, rev as unknown as T) as unknown as AnimationDescriptor<T>
    },
  }

  return descriptor as unknown as T
}

export function withSequence<T>(...animations: T[]): T {
  const descriptors = animations.map(toDescriptor)
  const lastToValue = (descriptors.length > 0 ? descriptors[descriptors.length - 1]!.__toValue : 0) as T

  const descriptor: AnimationDescriptor<T> = {
    [ANIMATION_TAG]: true,
    __toValue: lastToValue,
    create(): AnimationRunner {
      let index = 0
      let currentRunner: AnimationRunner | undefined
      let lastValue: unknown
      let cancelled = false

      const advance = (from: unknown, time: number, prevVel: number): { value: unknown; finished: boolean } => {
        while (index < descriptors.length) {
          const next = descriptors[index]!.create()
          currentRunner = next
          const res = next.start(from, time, prevVel)
          lastValue = res.value
          runner.velocity = next.velocity
          if (!res.finished) return res
          from = res.value
          prevVel = next.velocity
          index++
        }
        currentRunner = undefined
        return { value: from, finished: true }
      }

      const runner: AnimationRunner = {
        velocity: 0,
        start(current, startTime, previousVelocity) {
          index = 0
          lastValue = current
          if (descriptors.length === 0) return { value: current, finished: true }
          return advance(current, startTime, previousVelocity)
        },
        step(now) {
          if (cancelled || currentRunner === undefined) {
            return { value: lastValue, finished: true }
          }
          const res = currentRunner.step(now)
          lastValue = res.value
          runner.velocity = currentRunner.velocity
          if (!res.finished) return res
          index++
          return advance(res.value, now, currentRunner.velocity)
        },
        cancel(current) {
          cancelled = true
          currentRunner?.cancel(current)
          currentRunner = undefined
        },
      }
      return runner
    },
  }

  return descriptor as unknown as T
}

export function withRepeat<T>(
  animation: T,
  numberOfReps = 2,
  reverse = false,
  callback?: AnimationCallback,
  reduceMotion?: ReduceMotion,
): T {
  const forwardDescriptor = toDescriptor(animation)

  const descriptor: AnimationDescriptor<T> = {
    [ANIMATION_TAG]: true,
    __toValue: forwardDescriptor.__toValue,
    create(): AnimationRunner {
      let initial: unknown
      let currentRunner: AnimationRunner | undefined
      let completedReps = 0
      let lastValue: unknown
      let finished = false
      const infinite = numberOfReps <= 0

      const notifyOnce = (done: boolean, current: unknown) => {
        if (finished) return
        finished = true
        callback?.(done, current as AnimatableValue)
      }

      const startRep = (repIndex: number, from: unknown, time: number, prevVel: number) => {
        const isReversed = reverse && repIndex % 2 === 1
        const repDescriptor =
          isReversed && forwardDescriptor.reverse !== undefined
            ? forwardDescriptor.reverse(initial as T)
            : forwardDescriptor
        const repStartFrom = !reverse && repIndex > 0 ? initial : from
        currentRunner = repDescriptor.create()
        const res = currentRunner.start(repStartFrom, time, prevVel)
        lastValue = res.value
        runner.velocity = currentRunner.velocity
        return res
      }

      const runner: AnimationRunner = {
        velocity: 0,
        start(current, startTime, previousVelocity) {
          initial = current
          lastValue = current
          completedReps = 0
          if (shouldReduceMotion(reduceMotion)) {
            const finalVal = reverse && !infinite && numberOfReps % 2 === 0 ? initial : forwardDescriptor.__toValue
            notifyOnce(true, finalVal)
            return { value: finalVal, finished: true }
          }
          const res = startRep(0, current, startTime, previousVelocity)
          if (res.finished) {
            completedReps = 1
            if (!infinite && completedReps >= numberOfReps) {
              notifyOnce(true, res.value)
              return { value: res.value, finished: true }
            }
          }
          return { value: res.value, finished: false }
        },
        step(now) {
          if (finished || currentRunner === undefined) return { value: lastValue, finished: true }
          const res = currentRunner.step(now)
          lastValue = res.value
          runner.velocity = currentRunner.velocity
          if (!res.finished) return res

          completedReps++
          if (!infinite && completedReps >= numberOfReps) {
            notifyOnce(true, res.value)
            return { value: res.value, finished: true }
          }

          const nextRes = startRep(completedReps, res.value, now, currentRunner.velocity)
          if (nextRes.finished) {
            completedReps++
            if (!infinite && completedReps >= numberOfReps) {
              notifyOnce(true, nextRes.value)
              return { value: nextRes.value, finished: true }
            }
          }
          return { value: nextRes.value, finished: false }
        },
        cancel(current) {
          currentRunner?.cancel(current)
          currentRunner = undefined
          notifyOnce(false, current)
        },
      }
      return runner
    },
  }

  return descriptor as unknown as T
}

// --- SharedValue & dependency tracking -----------------------------------------------------------

const trackerStack: Set<SharedValueImpl<unknown>>[] = []

function trackRead(sv: SharedValueImpl<unknown>): void {
  const current = trackerStack[trackerStack.length - 1]
  if (current !== undefined) current.add(sv)
}

function runWithTracking<T>(fn: () => T): { result: T; deps: Set<SharedValueImpl<unknown>> } {
  const deps = new Set<SharedValueImpl<unknown>>()
  trackerStack.push(deps)
  try {
    return { result: fn(), deps }
  } finally {
    trackerStack.pop()
  }
}

class SharedValueImpl<T> implements SharedValue<T> {
  private _value: T
  private _eagerSubscribers = new Set<() => void>()
  private _batchedSubscribers = new Set<() => void>()
  private _listeners = new Map<number, (value: T) => void>()
  private _running: { runner: AnimationRunner; stop: () => void } | undefined

  constructor(initialValue: T) {
    this._value = initialValue
  }

  get value(): T {
    trackRead(this as SharedValueImpl<unknown>)
    return this._value
  }

  set value(next: T) {
    this._assign(next)
  }

  get(): T {
    trackRead(this as SharedValueImpl<unknown>)
    return this._value
  }

  set(next: T | ((value: T) => T)): void {
    const resolved =
      typeof next === 'function' && !isAnimationDescriptor(next)
        ? (next as (value: T) => T)(this._value)
        : next
    this._assign(resolved)
  }

  addListener(listenerID: number, listener: (value: T) => void): void {
    this._listeners.set(listenerID, listener)
  }

  removeListener(listenerID: number): void {
    this._listeners.delete(listenerID)
  }

  modify(modifier?: <U extends T>(value: U) => U, forceUpdate = false): void {
    this.cancel()
    const next = modifier ? modifier(this._value) : this._value
    const changed = !Object.is(next, this._value)
    this._value = next
    if (changed || forceUpdate) this._notify()
  }

  /** Subscribe eagerly (used by derived values so downstream styles read fresh values). */
  __subscribeEager(fn: () => void): () => void {
    this._eagerSubscribers.add(fn)
    return () => {
      this._eagerSubscribers.delete(fn)
    }
  }

  /** Subscribe with frame coalescing (used by animated styles & reactions). */
  __subscribeBatched(fn: () => void): () => void {
    this._batchedSubscribers.add(fn)
    return () => {
      this._batchedSubscribers.delete(fn)
    }
  }

  cancel(): void {
    const running = this._running
    if (running === undefined) return
    this._running = undefined
    running.stop()
    running.runner.cancel(this._value)
  }

  /** Internal immediate write without cancelling (used by derived value recomputation). */
  __setDerived(next: T): void {
    if (Object.is(next, this._value)) return
    this._value = next
    this._notify()
  }

  private _assign(next: unknown): void {
    const previousVelocity = this._running?.runner.velocity ?? 0
    if (this._running !== undefined) {
      const prev = this._running
      this._running = undefined
      prev.stop()
      prev.runner.cancel(this._value)
    }

    if (isAnimationDescriptor(next)) {
      const runner = next.create()
      const started = runner.start(this._value, nowMs(), previousVelocity)
      if (!Object.is(started.value, this._value)) {
        this._value = started.value as T
        this._notify()
      }
      if (started.finished) return

      const stop = addFrameStep(now => {
        if (this._running?.runner !== runner) return false
        const stepped = runner.step(now)
        if (!Object.is(stepped.value, this._value)) {
          this._value = stepped.value as T
          this._notify()
        }
        if (stepped.finished) {
          if (this._running?.runner === runner) this._running = undefined
          return false
        }
        return true
      })
      this._running = { runner, stop }
      return
    }

    if (Object.is(next, this._value)) return
    this._value = next as T
    this._notify()
  }

  private _notify(): void {
    for (const sub of [...this._eagerSubscribers]) sub()
    for (const sub of [...this._batchedSubscribers]) enqueueBatchedFlush(sub)
    for (const listener of [...this._listeners.values()]) listener(this._value)
  }
}

export function makeMutable<T>(initialValue: T): SharedValue<T> {
  return new SharedValueImpl(initialValue)
}

export function cancelAnimation<T>(sharedValue: SharedValue<T>): void {
  if (sharedValue instanceof SharedValueImpl) {
    sharedValue.cancel()
  }
}

// --- Worklet runtime shims (NitroUI already executes JS on the UI thread) ------------------------

export function runOnJS<Args extends unknown[], Return>(
  fn: (...args: Args) => Return,
): (...args: Args) => Return {
  return fn
}

export function runOnUI<Args extends unknown[], Return>(
  fn: (...args: Args) => Return,
): (...args: Args) => Return {
  return fn
}

export function scheduleOnRN<Args extends unknown[]>(
  fn: (...args: Args) => unknown,
  ...args: Args
): void {
  fn(...args)
}

export function scheduleOnUI<Args extends unknown[]>(
  fn: (...args: Args) => unknown,
  ...args: Args
): void {
  fn(...args)
}

// --- Animated Style / Props controllers ----------------------------------------------------------

const ANIMATED_STYLE_SYMBOL = Symbol.for('nitro.reanimated.animatedStyle')
const ANIMATED_PROPS_SYMBOL = Symbol.for('nitro.reanimated.animatedProps')

class ReactiveController<T extends Record<string, unknown>> {
  private updater: () => T
  private tracked = new Set<SharedValueImpl<unknown>>()
  private unsubscribes = new Map<SharedValueImpl<unknown>, () => void>()
  private listeners = new Set<() => void>()
  private latest: T = {} as T
  private readonly notifyBound = () => {
    for (const listener of [...this.listeners]) listener()
  }

  constructor(updater: () => T) {
    this.updater = updater
  }

  setUpdater(updater: () => T): void {
    this.updater = updater
  }

  evaluate(): T {
    const { result, deps } = runWithTracking(this.updater)
    this.latest = result ?? ({} as T)
    this.syncSubscriptions(deps)
    return this.latest
  }

  current(): T {
    return this.latest
  }

  subscribe(listener: () => void): () => void {
    const wasEmpty = this.listeners.size === 0
    this.listeners.add(listener)
    if (wasEmpty) {
      for (const sv of this.tracked) this.attach(sv)
    }
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) {
        for (const unsub of this.unsubscribes.values()) unsub()
        this.unsubscribes.clear()
      }
    }
  }

  private attach(sv: SharedValueImpl<unknown>): void {
    if (this.unsubscribes.has(sv)) return
    const unsub = sv.__subscribeBatched(this.notifyBound)
    this.unsubscribes.set(sv, unsub)
  }

  private syncSubscriptions(nextDeps: Set<SharedValueImpl<unknown>>): void {
    if (this.listeners.size > 0) {
      for (const oldSv of this.tracked) {
        if (!nextDeps.has(oldSv)) {
          this.unsubscribes.get(oldSv)?.()
          this.unsubscribes.delete(oldSv)
        }
      }
      for (const newSv of nextDeps) {
        if (!this.tracked.has(newSv)) this.attach(newSv)
      }
    }
    this.tracked = nextDeps
  }
}

function sameDeps(a: readonly unknown[] | undefined, b: readonly unknown[] | undefined): boolean {
  if (a === undefined || b === undefined) return false
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false
  }
  return true
}

// --- Hooks ---------------------------------------------------------------------------------------

export function useSharedValue<T>(initialValue: T): SharedValue<T> {
  const ref = useRef<SharedValueImpl<T> | null>(null)
  if (ref.current === null) {
    ref.current = new SharedValueImpl(initialValue)
  }
  useEffect(() => () => {
    ref.current?.cancel()
  }, [])
  return ref.current
}

export function useAnimatedStyle<T extends Record<string, unknown>>(
  updater: () => T,
  deps?: readonly unknown[],
): AnimatedStyle<T> {
  const controllerRef = useRef<ReactiveController<T> | null>(null)
  const prevDepsRef = useRef<readonly unknown[] | undefined>(undefined)

  if (controllerRef.current === null) {
    controllerRef.current = new ReactiveController(updater)
    prevDepsRef.current = deps
  } else if (deps === undefined || !sameDeps(prevDepsRef.current, deps)) {
    controllerRef.current.setUpdater(updater)
    prevDepsRef.current = deps
  }

  const controller = controllerRef.current
  const evaluated = controller.evaluate()
  const handle = { ...evaluated }
  Object.defineProperty(handle, ANIMATED_STYLE_SYMBOL, {
    value: controller,
    enumerable: false,
    configurable: false,
  })
  return handle as AnimatedStyle<T>
}

export function useAnimatedProps<T extends Record<string, unknown>>(
  updater: () => T,
  deps?: readonly unknown[],
): AnimatedProps<T> {
  const controllerRef = useRef<ReactiveController<T> | null>(null)
  const prevDepsRef = useRef<readonly unknown[] | undefined>(undefined)

  if (controllerRef.current === null) {
    controllerRef.current = new ReactiveController(updater)
    prevDepsRef.current = deps
  } else if (deps === undefined || !sameDeps(prevDepsRef.current, deps)) {
    controllerRef.current.setUpdater(updater)
    prevDepsRef.current = deps
  }

  const controller = controllerRef.current
  const evaluated = controller.evaluate()
  const handle = { ...evaluated }
  Object.defineProperty(handle, ANIMATED_PROPS_SYMBOL, {
    value: controller,
    enumerable: false,
    configurable: false,
  })
  return handle as AnimatedProps<T>
}

export function useDerivedValue<T>(updater: () => T, deps?: readonly unknown[]): DerivedValue<T> {
  const updaterRef = useRef(updater)
  const prevDepsRef = useRef<readonly unknown[] | undefined>(deps)
  const depsChanged = deps === undefined || !sameDeps(prevDepsRef.current, deps)
  if (depsChanged) {
    updaterRef.current = updater
    prevDepsRef.current = deps
  }

  const derivedRef = useRef<SharedValueImpl<T> | null>(null)
  const depsRef = useRef<Set<SharedValueImpl<unknown>>>(new Set())
  if (derivedRef.current === null) {
    const initial = runWithTracking(() => updaterRef.current())
    derivedRef.current = new SharedValueImpl(initial.result)
    depsRef.current = initial.deps
  }

  useLayoutEffect(() => {
    const derived = derivedRef.current!
    const unsubs = new Map<SharedValueImpl<unknown>, () => void>()

    const recompute = () => {
      const { result, deps: nextDeps } = runWithTracking(() => updaterRef.current())
      sync(nextDeps)
      derived.__setDerived(result)
    }

    const sync = (nextDeps: Set<SharedValueImpl<unknown>>) => {
      for (const [sv, unsub] of unsubs) {
        if (!nextDeps.has(sv)) {
          unsub()
          unsubs.delete(sv)
        }
      }
      for (const sv of nextDeps) {
        if (!unsubs.has(sv)) {
          unsubs.set(sv, sv.__subscribeEager(recompute))
        }
      }
      depsRef.current = nextDeps
    }

    recompute()
    return () => {
      for (const unsub of unsubs.values()) unsub()
      unsubs.clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps ?? [updater])

  return derivedRef.current
}

export function useAnimatedReaction<T>(
  prepare: () => T,
  react: (prepared: T, previous: T | null) => void,
  deps?: readonly unknown[],
): void {
  const prepareRef = useRef(prepare)
  const reactRef = useRef(react)
  prepareRef.current = prepare
  reactRef.current = react

  useLayoutEffect(() => {
    let previous: T | null = null
    let initialized = false
    const unsubs = new Map<SharedValueImpl<unknown>, () => void>()

    const run = () => {
      const { result, deps: nextDeps } = runWithTracking(() => prepareRef.current())
      sync(nextDeps)
      if (!initialized || !Object.is(result, previous)) {
        const prev = initialized ? previous : null
        initialized = true
        previous = result
        reactRef.current(result, prev)
      }
    }

    const sync = (nextDeps: Set<SharedValueImpl<unknown>>) => {
      for (const [sv, unsub] of unsubs) {
        if (!nextDeps.has(sv)) {
          unsub()
          unsubs.delete(sv)
        }
      }
      for (const sv of nextDeps) {
        if (!unsubs.has(sv)) {
          unsubs.set(sv, sv.__subscribeBatched(run))
        }
      }
    }

    run()
    return () => {
      for (const unsub of unsubs.values()) unsub()
      unsubs.clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps ?? [])
}

export type ReanimatedScrollEvent = NativeScrollEvent['nativeEvent'] & {
  velocity?: { x: number; y: number }
}

export type ScrollHandler<Context extends Record<string, unknown> = Record<string, unknown>> = (
  event: ReanimatedScrollEvent,
  context: Context,
) => void

export interface ScrollHandlers<Context extends Record<string, unknown> = Record<string, unknown>> {
  onScroll?: ScrollHandler<Context>
  onBeginDrag?: ScrollHandler<Context>
  onEndDrag?: ScrollHandler<Context>
  onMomentumBegin?: ScrollHandler<Context>
  onMomentumEnd?: ScrollHandler<Context>
}

const SCROLL_HANDLERS_SYMBOL = Symbol.for('nitro.reanimated.scrollHandlers')

type AttachedScrollHandler = ((event: NativeScrollEvent | ReanimatedScrollEvent) => void) & {
  [SCROLL_HANDLERS_SYMBOL]?: {
    onBeginDrag?: (event: NativeScrollEvent | ReanimatedScrollEvent) => void
    onEndDrag?: (event: NativeScrollEvent | ReanimatedScrollEvent) => void
    onMomentumBegin?: (event: NativeScrollEvent | ReanimatedScrollEvent) => void
    onMomentumEnd?: (event: NativeScrollEvent | ReanimatedScrollEvent) => void
  }
}

function unwrapScrollEvent(event: NativeScrollEvent | ReanimatedScrollEvent): ReanimatedScrollEvent {
  if (event !== null && typeof event === 'object' && 'nativeEvent' in event) {
    return (event as NativeScrollEvent).nativeEvent as ReanimatedScrollEvent
  }
  return event as ReanimatedScrollEvent
}

export function useAnimatedScrollHandler<Context extends Record<string, unknown> = Record<string, unknown>>(
  handlers: ScrollHandler<Context> | ScrollHandlers<Context>,
  deps?: readonly unknown[],
): (event: NativeScrollEvent) => void {
  const handlersRef = useRef(handlers)
  const prevDepsRef = useRef<readonly unknown[] | undefined>(deps)
  if (deps === undefined || !sameDeps(prevDepsRef.current, deps)) {
    handlersRef.current = handlers
    prevDepsRef.current = deps
  }

  const contextRef = useRef<Context>({} as Context)
  const callbackRef = useRef<AttachedScrollHandler | null>(null)

  if (callbackRef.current === null) {
    const invoke = (
      kind: keyof ScrollHandlers<Context>,
      raw: NativeScrollEvent | ReanimatedScrollEvent,
    ) => {
      const current = handlersRef.current
      const event = unwrapScrollEvent(raw)
      if (typeof current === 'function') {
        if (kind === 'onScroll') current(event, contextRef.current)
        return
      }
      current[kind]?.(event, contextRef.current)
    }

    const onScroll: AttachedScrollHandler = raw => invoke('onScroll', raw)
    onScroll[SCROLL_HANDLERS_SYMBOL] = {
      onBeginDrag: raw => invoke('onBeginDrag', raw),
      onEndDrag: raw => invoke('onEndDrag', raw),
      onMomentumBegin: raw => invoke('onMomentumBegin', raw),
      onMomentumEnd: raw => invoke('onMomentumEnd', raw),
    }
    callbackRef.current = onScroll
  }

  return callbackRef.current as (event: NativeScrollEvent) => void
}

export interface AnimatedRef<T = unknown> {
  (node: T | null): void
  current: T | null
  observe?: (cb: (tag: number | null) => (() => void) | void) => () => void
}

export function useAnimatedRef<T = unknown>(): AnimatedRef<T> {
  const ref = useRef<AnimatedRef<T> | null>(null)
  if (ref.current === null) {
    const fn = ((node: T | null) => {
      fn.current = node
    }) as AnimatedRef<T>
    fn.current = null
    ref.current = fn
  }
  return ref.current
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(cachedReducedMotion)
  useEffect(() => {
    let mounted = true
    try {
      const query = AccessibilityInfo?.isReduceMotionEnabled?.()
      if (query !== undefined && typeof query.then === 'function') {
        query
          .then(enabled => {
            cachedReducedMotion = Boolean(enabled)
            if (mounted) setReduced(cachedReducedMotion)
          })
          .catch(() => {})
      }
      const sub = AccessibilityInfo?.addEventListener?.('reduceMotionChanged', enabled => {
        cachedReducedMotion = Boolean(enabled)
        if (mounted) setReduced(cachedReducedMotion)
      })
      return () => {
        mounted = false
        sub?.remove?.()
      }
    } catch {
      return () => {
        mounted = false
      }
    }
  }, [])
  return reduced
}

// --- Entering / Exiting / Layout builders --------------------------------------------------------

export type LayoutPresetKind =
  | 'FadeIn'
  | 'FadeOut'
  | 'FadeInDown'
  | 'FadeInUp'
  | 'FadeInLeft'
  | 'FadeInRight'
  | 'FadeOutDown'
  | 'FadeOutUp'
  | 'FadeOutLeft'
  | 'FadeOutRight'
  | 'SlideInDown'
  | 'SlideOutDown'
  | 'SlideInUp'
  | 'SlideOutUp'
  | 'SlideInRight'
  | 'SlideOutRight'
  | 'SlideInLeft'
  | 'SlideOutLeft'
  | 'ZoomIn'
  | 'ZoomOut'
  | 'LinearTransition'
  | 'Layout'
  | 'SequencedTransition'
  | 'FadingTransition'

export interface LayoutAnimationConfig {
  kind: LayoutPresetKind
  duration?: number
  delay?: number
  springified?: boolean
  springDuration?: number
  damping?: number
  dampingRatio?: number
  stiffness?: number
  mass?: number
  overshootClamping?: boolean
  restDisplacementThreshold?: number
  restSpeedThreshold?: number
  easing?: EasingFunction
  callback?: (finished: boolean) => void
  reduceMotion?: ReduceMotion
  initialValues?: Record<string, unknown>
}

export class BaseAnimationBuilder {
  readonly __config: LayoutAnimationConfig

  constructor(config: LayoutAnimationConfig) {
    this.__config = config
  }

  private clone(patch: Partial<LayoutAnimationConfig>): LayoutAnimationBuilder {
    return new LayoutAnimationBuilder({ ...this.__config, ...patch })
  }

  duration(durationMs: number): LayoutAnimationBuilder {
    return this.clone({ duration: durationMs })
  }

  delay(delayMs: number): LayoutAnimationBuilder {
    return this.clone({ delay: delayMs })
  }

  springify(durationMs?: number): LayoutAnimationBuilder {
    return this.clone({
      springified: true,
      ...(durationMs !== undefined ? { springDuration: durationMs } : null),
    })
  }

  damping(damping: number): LayoutAnimationBuilder {
    return this.clone({ damping })
  }

  dampingRatio(dampingRatio: number): LayoutAnimationBuilder {
    return this.clone({ dampingRatio })
  }

  stiffness(stiffness: number): LayoutAnimationBuilder {
    return this.clone({ stiffness })
  }

  mass(mass: number): LayoutAnimationBuilder {
    return this.clone({ mass })
  }

  overshootClamping(overshootClamping: boolean | number): LayoutAnimationBuilder {
    return this.clone({ overshootClamping: Boolean(overshootClamping) })
  }

  restDisplacementThreshold(threshold: number): LayoutAnimationBuilder {
    return this.clone({ restDisplacementThreshold: threshold })
  }

  restSpeedThreshold(threshold: number): LayoutAnimationBuilder {
    return this.clone({ restSpeedThreshold: threshold })
  }

  easing(easing: EasingFunction): LayoutAnimationBuilder {
    return this.clone({ easing })
  }

  withCallback(callback: (finished: boolean) => void): LayoutAnimationBuilder {
    return this.clone({ callback })
  }

  withInitialValues(values: Record<string, unknown>): LayoutAnimationBuilder {
    return this.clone({ initialValues: values })
  }

  reduceMotion(reduceMotion: ReduceMotion): LayoutAnimationBuilder {
    return this.clone({ reduceMotion })
  }

  randomDelay(): LayoutAnimationBuilder {
    return this.clone({ delay: Math.floor(Math.random() * 500) })
  }

  build(): () => LayoutAnimationConfig {
    return () => this.__config
  }
}

export class LayoutAnimationBuilder extends BaseAnimationBuilder {}

function createPresetBuilder(kind: LayoutPresetKind): LayoutAnimationBuilder {
  return new LayoutAnimationBuilder({ kind })
}

export const FadeIn = createPresetBuilder('FadeIn')
export const FadeOut = createPresetBuilder('FadeOut')
export const FadeInDown = createPresetBuilder('FadeInDown')
export const FadeInUp = createPresetBuilder('FadeInUp')
export const FadeInLeft = createPresetBuilder('FadeInLeft')
export const FadeInRight = createPresetBuilder('FadeInRight')
export const FadeOutDown = createPresetBuilder('FadeOutDown')
export const FadeOutUp = createPresetBuilder('FadeOutUp')
export const FadeOutLeft = createPresetBuilder('FadeOutLeft')
export const FadeOutRight = createPresetBuilder('FadeOutRight')
export const SlideInDown = createPresetBuilder('SlideInDown')
export const SlideOutDown = createPresetBuilder('SlideOutDown')
export const SlideInUp = createPresetBuilder('SlideInUp')
export const SlideOutUp = createPresetBuilder('SlideOutUp')
export const SlideInRight = createPresetBuilder('SlideInRight')
export const SlideOutRight = createPresetBuilder('SlideOutRight')
export const SlideInLeft = createPresetBuilder('SlideInLeft')
export const SlideOutLeft = createPresetBuilder('SlideOutLeft')
export const ZoomIn = createPresetBuilder('ZoomIn')
export const ZoomOut = createPresetBuilder('ZoomOut')
export const LinearTransition = createPresetBuilder('LinearTransition')
export const Layout = createPresetBuilder('Layout')
export const SequencedTransition = createPresetBuilder('SequencedTransition')
export const FadingTransition = createPresetBuilder('FadingTransition')

const FADE_OFFSET = 25
const SLIDE_OFFSET = 120

interface EnteringTransform {
  opacity?: [number, number]
  translateX?: [number, number]
  translateY?: [number, number]
  scale?: [number, number]
}

function enteringCurveFor(kind: LayoutPresetKind): EnteringTransform | undefined {
  switch (kind) {
    case 'FadeIn':
      return { opacity: [0, 1] }
    case 'FadeInDown':
      return { opacity: [0, 1], translateY: [FADE_OFFSET, 0] }
    case 'FadeInUp':
      return { opacity: [0, 1], translateY: [-FADE_OFFSET, 0] }
    case 'FadeInLeft':
      return { opacity: [0, 1], translateX: [-FADE_OFFSET, 0] }
    case 'FadeInRight':
      return { opacity: [0, 1], translateX: [FADE_OFFSET, 0] }
    case 'SlideInDown':
      return { translateY: [SLIDE_OFFSET, 0] }
    case 'SlideInUp':
      return { translateY: [-SLIDE_OFFSET, 0] }
    case 'SlideInLeft':
      return { translateX: [-SLIDE_OFFSET, 0] }
    case 'SlideInRight':
      return { translateX: [SLIDE_OFFSET, 0] }
    case 'ZoomIn':
      return { opacity: [0, 1], scale: [0.7, 1] }
    default:
      return undefined
  }
}

function enteringStyleAt(curve: EnteringTransform, progress: number): Record<string, unknown> {
  const style: Record<string, unknown> = {}
  if (curve.opacity !== undefined) {
    style.opacity = curve.opacity[0] + (curve.opacity[1] - curve.opacity[0]) * progress
  }
  const transform: Record<string, number>[] = []
  if (curve.translateX !== undefined) {
    transform.push({ translateX: curve.translateX[0] + (curve.translateX[1] - curve.translateX[0]) * progress })
  }
  if (curve.translateY !== undefined) {
    transform.push({ translateY: curve.translateY[0] + (curve.translateY[1] - curve.translateY[0]) * progress })
  }
  if (curve.scale !== undefined) {
    transform.push({ scale: curve.scale[0] + (curve.scale[1] - curve.scale[0]) * progress })
  }
  if (transform.length > 0) style.transform = transform
  return style
}

function extractLayoutConfig(value: unknown): LayoutAnimationConfig | undefined {
  if (value instanceof BaseAnimationBuilder) return value.__config
  if (value !== null && typeof value === 'object' && '__config' in value) {
    return (value as { __config: LayoutAnimationConfig }).__config
  }
  return undefined
}

// --- Animated Component wrapper ------------------------------------------------------------------

function collectControllers(
  style: unknown,
  into: ReactiveController<Record<string, unknown>>[],
): void {
  if (style === null || style === undefined || typeof style !== 'object') return
  if (Array.isArray(style)) {
    for (const entry of style) collectControllers(entry, into)
    return
  }
  const ctrl = (style as Record<symbol, unknown>)[ANIMATED_STYLE_SYMBOL]
  if (ctrl instanceof ReactiveController) into.push(ctrl)
}

function resolveAnimatedStyleTree(style: unknown): unknown {
  if (style === null || style === undefined || typeof style !== 'object') return style
  if (Array.isArray(style)) return style.map(resolveAnimatedStyleTree)
  const ctrl = (style as Record<symbol, unknown>)[ANIMATED_STYLE_SYMBOL]
  if (ctrl instanceof ReactiveController) return ctrl.evaluate()
  return style
}

function combineEnteringStyle(base: unknown, enteringOverlay: Record<string, unknown> | null): unknown {
  if (enteringOverlay === null) return base
  if (base === undefined || base === null) return enteringOverlay
  return Array.isArray(base) ? [...base, enteringOverlay] : [base, enteringOverlay]
}

function sameControllers(
  a: readonly ReactiveController<Record<string, unknown>>[],
  b: readonly ReactiveController<Record<string, unknown>>[],
): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export interface AnimatedComponentExtraProps {
  entering?: EntryExitAnimationFunction
  exiting?: EntryExitAnimationFunction
  layout?: LayoutAnimationFunction
  animatedProps?: Record<string, unknown>
}

export function createAnimatedComponent<Props extends object>(
  Component: ComponentType<Props>,
): ComponentType<Props & AnimatedComponentExtraProps> {
  function AnimatedComponent(props: Props & AnimatedComponentExtraProps) {
    const { entering, exiting: _exiting, layout: _layout, animatedProps, ...rest } = props
    const restProps = rest as Record<string, unknown>
    const [, redraw] = useReducer((count: number) => count + 1, 0)
    const target = useDirectStyle()

    const controllers: ReactiveController<Record<string, unknown>>[] = []
    collectControllers(restProps.style, controllers)

    const propsController =
      animatedProps !== undefined &&
      animatedProps !== null &&
      typeof animatedProps === 'object' &&
      (animatedProps as Record<symbol, unknown>)[ANIMATED_PROPS_SYMBOL] instanceof ReactiveController
        ? ((animatedProps as Record<symbol, unknown>)[ANIMATED_PROPS_SYMBOL] as ReactiveController<
            Record<string, unknown>
          >)
        : undefined

    const enteringSpec = useRef<{
      config: LayoutAnimationConfig
      curve: EnteringTransform
    } | null | undefined>(undefined)

    if (enteringSpec.current === undefined) {
      const cfg = extractLayoutConfig(entering)
      const curve = cfg !== undefined && !shouldReduceMotion(cfg.reduceMotion) ? enteringCurveFor(cfg.kind) : undefined
      enteringSpec.current = cfg !== undefined && curve !== undefined ? { config: cfg, curve } : null
    }

    const enteringOverlayRef = useRef<Record<string, unknown> | null>(
      enteringSpec.current !== null ? enteringStyleAt(enteringSpec.current.curve, 0) : null,
    )

    const latestStyle = useRef(restProps.style)
    latestStyle.current = restProps.style

    const applyDirect = () => {
      const resolved = combineEnteringStyle(
        resolveAnimatedStyleTree(latestStyle.current),
        enteringOverlayRef.current,
      )
      if (!target.apply(resolved)) redraw()
    }

    const subscribed = useRef<{
      controllers: ReactiveController<Record<string, unknown>>[]
      unsubs: (() => void)[]
    }>({ controllers: [], unsubs: [] })

    useLayoutEffect(() => {
      const current = subscribed.current
      if (sameControllers(current.controllers, controllers)) return
      for (const unsub of current.unsubs) unsub()
      subscribed.current = {
        controllers: controllers,
        unsubs: controllers.map(ctrl => ctrl.subscribe(applyDirect)),
      }
    })

    useLayoutEffect(
      () => () => {
        for (const unsub of subscribed.current.unsubs) unsub()
        subscribed.current = { controllers: [], unsubs: [] }
      },
      [],
    )

    useLayoutEffect(() => {
      if (propsController === undefined) return undefined
      return propsController.subscribe(() => redraw())
    }, [propsController])

    // Mount-only entering animation driven via direct view mutations (no React state per frame).
    useEffect(() => {
      const spec = enteringSpec.current
      if (spec === null || spec === undefined) return undefined

      const { config, curve } = spec
      const baseAnim = config.springified
        ? withSpring(
            1,
            {
              duration: config.springDuration,
              damping: config.damping,
              dampingRatio: config.dampingRatio,
              stiffness: config.stiffness,
              mass: config.mass,
              overshootClamping: config.overshootClamping,
              restDisplacementThreshold: config.restDisplacementThreshold,
              restSpeedThreshold: config.restSpeedThreshold,
              reduceMotion: config.reduceMotion,
            },
            finished => config.callback?.(Boolean(finished)),
          )
        : withTiming(
            1,
            {
              duration: config.duration ?? 300,
              easing: config.easing ?? Easing.out(Easing.cubic),
              reduceMotion: config.reduceMotion,
            },
            finished => config.callback?.(Boolean(finished)),
          )

      const anim = config.delay !== undefined && config.delay > 0 ? withDelay(config.delay, baseAnim) : baseAnim
      const runner = toDescriptor(anim).create()
      const started = runner.start(0, nowMs(), 0)

      if (started.finished) {
        enteringOverlayRef.current = null
        applyDirect()
        return undefined
      }

      enteringOverlayRef.current = enteringStyleAt(curve, Number(started.value))
      applyDirect()

      let active = true
      const stop = addFrameStep(now => {
        if (!active) return false
        const stepped = runner.step(now)
        if (stepped.finished) {
          enteringOverlayRef.current = null
          applyDirect()
          return false
        }
        enteringOverlayRef.current = enteringStyleAt(curve, Number(stepped.value))
        applyDirect()
        return true
      })

      return () => {
        active = false
        stop()
        runner.cancel(0)
      }
      // Mount-only by Reanimated specification.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const resolvedBase = controllers.length === 0 ? restProps.style : resolveAnimatedStyleTree(restProps.style)
    const resolvedStyle = combineEnteringStyle(resolvedBase, enteringOverlayRef.current)
    const resolvedAnimatedProps = propsController !== undefined ? propsController.evaluate() : undefined

    useLayoutEffect(() => {
      target.rendered(resolvedStyle)
    })

    // Wire extra scroll lifecycle hooks attached by `useAnimatedScrollHandler`.
    const extraScroll: Record<string, unknown> = {}
    const onScrollProp = (rest as Record<string, unknown>).onScroll as AttachedScrollHandler | undefined
    const attachedScroll = onScrollProp?.[SCROLL_HANDLERS_SYMBOL]
    if (attachedScroll !== undefined) {
      if ((rest as Record<string, unknown>).onScrollBeginDrag === undefined && attachedScroll.onBeginDrag) {
        extraScroll.onScrollBeginDrag = attachedScroll.onBeginDrag
      }
      if ((rest as Record<string, unknown>).onScrollEndDrag === undefined && attachedScroll.onEndDrag) {
        extraScroll.onScrollEndDrag = attachedScroll.onEndDrag
      }
      if (
        (rest as Record<string, unknown>).onMomentumScrollBegin === undefined &&
        attachedScroll.onMomentumBegin
      ) {
        extraScroll.onMomentumScrollBegin = attachedScroll.onMomentumBegin
      }
      if (
        (rest as Record<string, unknown>).onMomentumScrollEnd === undefined &&
        attachedScroll.onMomentumEnd
      ) {
        extraScroll.onMomentumScrollEnd = attachedScroll.onMomentumEnd
      }
    }

    const outerRef = (rest as { ref?: Ref<unknown> }).ref
    const needsDirectRef = controllers.length > 0 || enteringSpec.current !== null
    const mergedRef = needsDirectRef ? mergeRefs(target.ref, outerRef) : outerRef

    const finalProps: Record<string, unknown> = {
      ...rest,
      ...extraScroll,
      ...(resolvedAnimatedProps ?? null),
      style: resolvedStyle,
    }
    if (mergedRef !== undefined) finalProps.ref = mergedRef

    return createElement(Component as ComponentType<Record<string, unknown>>, finalProps)
  }

  AnimatedComponent.displayName = `Animated(${Component.displayName ?? Component.name ?? 'Component'})`
  return AnimatedComponent
}

const AnimatedView = createAnimatedComponent<ViewProps>(View)
const AnimatedText = createAnimatedComponent<TextProps>(Text)
const AnimatedImage = createAnimatedComponent<ImageProps>(Image)
const AnimatedScrollView = createAnimatedComponent<ScrollViewProps>(ScrollView)
const AnimatedFlatList = createAnimatedComponent(
  FlatList as ComponentType<FlatListProps<unknown>>,
) as <Item = unknown>(props: FlatListProps<Item> & AnimatedComponentExtraProps) => ReturnType<typeof FlatList>

export const Animated = {
  View: AnimatedView,
  Text: AnimatedText,
  Image: AnimatedImage,
  ScrollView: AnimatedScrollView,
  FlatList: AnimatedFlatList,
  createAnimatedComponent,
}

export default Animated
