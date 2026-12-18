/**
 * React Native's `Animated`, driven from JavaScript.
 *
 * NitroUI runs JavaScript on the UI thread, so a value advanced once per
 * display frame is as smooth as a native driver; `useNativeDriver` is accepted
 * and ignored. An animated component re-renders itself (not its children) when
 * one of its values changes, which lets every style animate, layout included.
 */
import { useLayoutEffect, useReducer, useRef, useState, type ComponentType } from 'react'
import { mergeRefs, useDirectStyle } from './direct'
import { Easing, type EasingFunction } from './Easing'
import { Image } from './Image'
import { FlatList, SectionList } from './lists'
import { ScrollView } from './ScrollView'
import { Text } from './Text'
import { View } from './View'

type Subscriber = () => void
type ValueListener = (state: { value: number }) => void
type EndCallback = (result: { finished: boolean }) => void

export abstract class AnimatedNode {
  abstract __getValue(): number | string
  abstract __subscribe(subscriber: Subscriber): () => void

  interpolate(config: InterpolationConfig): AnimatedInterpolation {
    return new AnimatedInterpolation(this, config)
  }
}

interface Running {
  stop(): void
}

export class AnimatedValue extends AnimatedNode {
  private value: number
  private offset = 0
  private subscribers = new Set<Subscriber>()
  private listeners = new Map<string, ValueListener>()
  private nextListener = 1
  /** The animation that owns this value, if one runs. */
  __animation: Running | undefined

  constructor(value: number) {
    super()
    this.value = value
  }

  __getValue(): number {
    return this.value + this.offset
  }

  __subscribe(subscriber: Subscriber): () => void {
    this.subscribers.add(subscriber)
    return () => {
      this.subscribers.delete(subscriber)
    }
  }

  /** Sets the value without stopping the animation that calls it. */
  __update(value: number): void {
    if (value === this.value) return
    this.value = value
    const current = value + this.offset
    for (const subscriber of [...this.subscribers]) subscriber()
    for (const listener of [...this.listeners.values()]) listener({ value: current })
  }

  setValue(value: number): void {
    this.__animation?.stop()
    this.__animation = undefined
    this.__update(value)
  }

  setOffset(offset: number): void {
    this.offset = offset
  }

  flattenOffset(): void {
    this.value += this.offset
    this.offset = 0
  }

  extractOffset(): void {
    this.offset += this.value
    this.value = 0
  }

  addListener(listener: ValueListener): string {
    const id = String(this.nextListener++)
    this.listeners.set(id, listener)
    return id
  }

  removeListener(id: string): void {
    this.listeners.delete(id)
  }

  removeAllListeners(): void {
    this.listeners.clear()
  }

  stopAnimation(callback?: (value: number) => void): void {
    this.__animation?.stop()
    this.__animation = undefined
    callback?.(this.__getValue())
  }

  resetAnimation(callback?: (value: number) => void): void {
    this.stopAnimation(callback)
  }
}

export interface InterpolationConfig {
  inputRange: readonly number[]
  outputRange: readonly number[] | readonly string[]
  extrapolate?: 'extend' | 'clamp' | 'identity'
  extrapolateLeft?: 'extend' | 'clamp' | 'identity'
  extrapolateRight?: 'extend' | 'clamp' | 'identity'
  easing?: EasingFunction
}

const NUMBER = /-?\d*\.?\d+(?:e[+-]?\d+)?/gi

function parseColor(value: string): [number, number, number, number] | undefined {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(value)
  if (hex !== null) {
    let digits = hex[1] as string
    if (digits.length === 3 || digits.length === 4) digits = [...digits].map(digit => digit + digit).join('')
    if (digits.length !== 6 && digits.length !== 8) return undefined
    const number = Number.parseInt(digits, 16)
    if (digits.length === 6) return [(number >> 16) & 255, (number >> 8) & 255, number & 255, 1]
    return [(number >>> 24) & 255, (number >> 16) & 255, (number >> 8) & 255, (number & 255) / 255]
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(value)
  if (rgb !== null) {
    const parts = (rgb[1] as string).split(/[\s,/]+/).filter(part => part !== '').map(Number)
    if (parts.length < 3 || parts.some(part => !Number.isFinite(part))) return undefined
    return [parts[0] as number, parts[1] as number, parts[2] as number, parts[3] ?? 1]
  }
  if (value === 'transparent') return [0, 0, 0, 0]
  return undefined
}

function interpolateNumber(input: number, config: InterpolationConfig, output: readonly number[]): number {
  const range = config.inputRange
  let index = 1
  while (index < range.length - 1 && (range[index] as number) < input) index++
  const inputMin = range[index - 1] as number
  const inputMax = range[index] as number
  const outputMin = output[index - 1] as number
  const outputMax = output[index] as number
  const left = config.extrapolateLeft ?? config.extrapolate ?? 'extend'
  const right = config.extrapolateRight ?? config.extrapolate ?? 'extend'
  let value = input
  if (value < inputMin) {
    if (left === 'identity') return value
    if (left === 'clamp') value = inputMin
  }
  if (value > inputMax) {
    if (right === 'identity') return value
    if (right === 'clamp') value = inputMax
  }
  if (outputMin === outputMax) return outputMin
  if (inputMin === inputMax) return input <= inputMin ? outputMin : outputMax
  let progress = (value - inputMin) / (inputMax - inputMin)
  if (config.easing !== undefined) progress = config.easing(progress)
  return outputMin + progress * (outputMax - outputMin)
}

export class AnimatedInterpolation extends AnimatedNode {
  private readonly colors: ([number, number, number, number] | undefined)[] | undefined
  private readonly numbers: number[][] | undefined

  constructor(private readonly parent: AnimatedNode, private readonly config: InterpolationConfig) {
    super()
    const output = config.outputRange
    if (typeof output[0] === 'string') {
      const strings = output as readonly string[]
      const colors = strings.map(parseColor)
      if (colors.every(color => color !== undefined)) this.colors = colors
      else this.numbers = strings.map(text => (text.match(NUMBER) ?? []).map(Number))
    }
  }

  __getValue(): number | string {
    const input = Number(this.parent.__getValue())
    const config = this.config
    const output = config.outputRange
    if (typeof output[0] === 'number') return interpolateNumber(input, config, output as readonly number[])
    if (this.colors !== undefined) {
      const channel = (index: number) => interpolateNumber(input, config, this.colors!.map(color => color![index] as number))
      const red = Math.round(Math.max(0, Math.min(255, channel(0))))
      const green = Math.round(Math.max(0, Math.min(255, channel(1))))
      const blue = Math.round(Math.max(0, Math.min(255, channel(2))))
      const alpha = Math.max(0, Math.min(1, channel(3)))
      return `rgba(${red}, ${green}, ${blue}, ${Math.round(alpha * 1000) / 1000})`
    }
    const numbers = this.numbers as number[][]
    let position = 0
    return (output[0] as string).replace(NUMBER, () => {
      const column = numbers.map(row => row[position] ?? 0)
      position++
      return String(Math.round(interpolateNumber(input, config, column) * 1000) / 1000)
    })
  }

  __subscribe(subscriber: Subscriber): () => void {
    return this.parent.__subscribe(subscriber)
  }
}

class AnimatedOperation extends AnimatedNode {
  constructor(private readonly operands: readonly (AnimatedNode | number)[], private readonly combine: (values: number[]) => number) {
    super()
  }

  __getValue(): number {
    return this.combine(this.operands.map(operand => (typeof operand === 'number' ? operand : Number(operand.__getValue()))))
  }

  __subscribe(subscriber: Subscriber): () => void {
    const removals = this.operands.map(operand => (typeof operand === 'number' ? undefined : operand.__subscribe(subscriber)))
    return () => {
      for (const remove of removals) remove?.()
    }
  }
}

export class AnimatedValueXY {
  x: AnimatedValue
  y: AnimatedValue

  constructor(value?: { x?: number; y?: number }) {
    this.x = new AnimatedValue(value?.x ?? 0)
    this.y = new AnimatedValue(value?.y ?? 0)
  }

  setValue(value: { x: number; y: number }): void {
    this.x.setValue(value.x)
    this.y.setValue(value.y)
  }

  setOffset(value: { x: number; y: number }): void {
    this.x.setOffset(value.x)
    this.y.setOffset(value.y)
  }

  flattenOffset(): void {
    this.x.flattenOffset()
    this.y.flattenOffset()
  }

  extractOffset(): void {
    this.x.extractOffset()
    this.y.extractOffset()
  }

  stopAnimation(): void {
    this.x.stopAnimation()
    this.y.stopAnimation()
  }

  getLayout() {
    return { left: this.x, top: this.y }
  }

  getTranslateTransform() {
    return [{ translateX: this.x }, { translateY: this.y }]
  }
}

// One frame loop for every running animation.
type Step = (now: number) => boolean
const steps = new Set<Step>()
let frame: number | undefined

function loop(): void {
  frame = undefined
  const now = performance.now()
  for (const step of [...steps]) {
    if (!steps.has(step)) continue
    let more = false
    try {
      more = step(now)
    } catch (error) {
      // One animation's listener failing must not freeze every other animation.
      console.error(error)
    }
    if (!more) steps.delete(step)
  }
  // A step may have started another animation, which already asked for the next frame.
  if (steps.size > 0) frame ??= requestAnimationFrame(loop)
}

function run(step: Step): () => void {
  steps.add(step)
  frame ??= requestAnimationFrame(loop)
  return () => {
    steps.delete(step)
  }
}

export interface CompositeAnimation {
  start(callback?: EndCallback): void
  stop(): void
  reset(): void
}

export interface TimingConfig {
  toValue: number | AnimatedValue
  duration?: number
  easing?: EasingFunction
  delay?: number
  useNativeDriver?: boolean
  isInteraction?: boolean
}

const defaultEasing = Easing.inOut(Easing.ease)

function target(toValue: number | AnimatedValue): number {
  return typeof toValue === 'number' ? toValue : toValue.__getValue()
}

function single(value: AnimatedValue, begin: (finish: (finished: boolean) => void) => () => void): CompositeAnimation {
  let cancel: (() => void) | undefined
  let callback: EndCallback | undefined
  let initial: number | undefined
  const finish = (finished: boolean) => {
    if (cancel === undefined) return
    cancel = undefined
    if (value.__animation === animation) value.__animation = undefined
    const done = callback
    callback = undefined
    done?.({ finished: finished })
  }
  const animation: Running = {
    stop() {
      const stop = cancel
      if (stop === undefined) return
      stop()
      finish(false)
    },
  }
  return {
    start(done) {
      value.__animation?.stop()
      initial ??= value.__getValue()
      callback = done
      value.__animation = animation
      cancel = begin(finish)
    },
    stop() {
      animation.stop()
    },
    reset() {
      animation.stop()
      if (initial !== undefined) value.__update(initial)
    },
  }
}

export function timing(value: AnimatedValue, config: TimingConfig): CompositeAnimation {
  return single(value, finish => {
    const from = value.__getValue()
    const to = target(config.toValue)
    const duration = config.duration ?? 500
    const easing = config.easing ?? defaultEasing
    const startAt = performance.now() + (config.delay ?? 0)
    if (duration <= 0 && (config.delay ?? 0) <= 0) {
      value.__update(to)
      let active = true
      queueMicrotask(() => {
        if (active) finish(true)
      })
      return () => {
        active = false
      }
    }
    return run(now => {
      if (now < startAt) return true
      const progress = duration <= 0 ? 1 : Math.min(1, (now - startAt) / duration)
      value.__update(from + (to - from) * easing(progress))
      if (progress < 1) return true
      finish(true)
      return false
    })
  })
}

export interface SpringConfig {
  toValue: number | AnimatedValue
  stiffness?: number
  damping?: number
  mass?: number
  tension?: number
  friction?: number
  speed?: number
  bounciness?: number
  velocity?: number
  overshootClamping?: boolean
  restDisplacementThreshold?: number
  restSpeedThreshold?: number
  delay?: number
  useNativeDriver?: boolean
  isInteraction?: boolean
}

/** Stiffness and damping from the config, by React Native's conversions. */
function springConstants(config: SpringConfig): { stiffness: number; damping: number; mass: number } {
  if (config.stiffness !== undefined || config.damping !== undefined || config.mass !== undefined) {
    return { stiffness: config.stiffness ?? 100, damping: config.damping ?? 10, mass: config.mass ?? 1 }
  }
  if (config.bounciness !== undefined || config.speed !== undefined) {
    const bounciness = config.bounciness ?? 8
    const speed = config.speed ?? 12
    const normalize = (value: number, start: number, end: number) => (value - start) / (end - start)
    const project = (value: number, start: number, end: number) => start + value * (end - start)
    const b = project(normalize(bounciness / 1.7, 0, 20), 0, 0.8)
    const tension = project(normalize(speed / 1.7, 0, 20), 0.5, 200)
    const b3 = (x: number) => {
      if (x <= 18) return 0.0007 * x ** 3 - 0.031 * x ** 2 + 0.64 * x + 1.28
      if (x <= 44) return 0.000044 * x ** 3 - 0.006 * x ** 2 + 0.36 * x + 2
      return 0.00000045 * x ** 3 - 0.000332 * x ** 2 + 0.1078 * x + 5.84
    }
    const friction = project(2 * b - b * b, b3(tension), 0.01)
    return { stiffness: (tension - 30) * 3.62 + 194, damping: (friction - 8) * 3 + 25, mass: 1 }
  }
  const tension = config.tension ?? 40
  const friction = config.friction ?? 7
  return { stiffness: (tension - 30) * 3.62 + 194, damping: (friction - 8) * 3 + 25, mass: 1 }
}

export function spring(value: AnimatedValue, config: SpringConfig): CompositeAnimation {
  return single(value, finish => {
    const to = target(config.toValue)
    const { stiffness, damping, mass } = springConstants(config)
    const restDisplacement = config.restDisplacementThreshold ?? 0.001
    const restSpeed = config.restSpeedThreshold ?? 0.001
    let position = value.__getValue()
    let velocity = config.velocity ?? 0
    const from = position
    const startAt = performance.now() + (config.delay ?? 0)
    let last: number | undefined
    return run(now => {
      if (now < startAt) return true
      const elapsed = Math.min(64, last === undefined ? 16 : now - last)
      last = now
      // Fixed 1 ms steps keep a stiff spring stable at any frame rate.
      for (let step = 0; step < elapsed; step++) {
        const force = -stiffness * (position - to) - damping * velocity
        velocity += (force / mass) * 0.001
        position += velocity * 0.001
      }
      const overshot = config.overshootClamping === true && (from < to ? position > to : position < to)
      const resting = Math.abs(velocity) < restSpeed && Math.abs(position - to) < restDisplacement
      if (overshot || resting) {
        value.__update(to)
        finish(true)
        return false
      }
      value.__update(position)
      return true
    })
  })
}

export function decay(value: AnimatedValue, config: { velocity: number; deceleration?: number }): CompositeAnimation {
  return single(value, finish => {
    const deceleration = config.deceleration ?? 0.998
    const from = value.__getValue()
    const startAt = performance.now()
    return run(now => {
      const elapsed = now - startAt
      const next = from + (config.velocity / (1 - deceleration)) * (1 - Math.exp(-(1 - deceleration) * elapsed))
      const speed = Math.abs(config.velocity * Math.exp(-(1 - deceleration) * elapsed))
      value.__update(next)
      if (speed > 0.01) return true
      finish(true)
      return false
    })
  })
}

export function delay(time: number): CompositeAnimation {
  let timer: ReturnType<typeof setTimeout> | undefined
  let callback: EndCallback | undefined
  return {
    start(done) {
      callback = done
      timer = setTimeout(() => {
        timer = undefined
        callback?.({ finished: true })
      }, time)
    },
    stop() {
      if (timer === undefined) return
      clearTimeout(timer)
      timer = undefined
      callback?.({ finished: false })
    },
    reset() {
      if (timer !== undefined) clearTimeout(timer)
      timer = undefined
    },
  }
}

export function parallel(animations: readonly (CompositeAnimation | null | undefined)[], config?: { stopTogether?: boolean }): CompositeAnimation {
  const list = animations.filter((animation): animation is CompositeAnimation => animation != null)
  const stopTogether = config?.stopTogether !== false
  let remaining = 0
  let ended = false
  return {
    start(done) {
      remaining = list.length
      ended = false
      if (remaining === 0) {
        done?.({ finished: true })
        return
      }
      for (const animation of list) {
        animation.start(result => {
          remaining--
          if (ended) return
          if (!result.finished && stopTogether) {
            ended = true
            for (const other of list) other.stop()
            done?.({ finished: false })
            return
          }
          if (remaining === 0) {
            ended = true
            done?.(result)
          }
        })
      }
    },
    stop() {
      for (const animation of list) animation.stop()
    },
    reset() {
      for (const animation of list) animation.reset()
    },
  }
}

export function sequence(animations: readonly (CompositeAnimation | null | undefined)[]): CompositeAnimation {
  const list = animations.filter((animation): animation is CompositeAnimation => animation != null)
  let current = 0
  let stopped = false
  return {
    start(done) {
      stopped = false
      current = 0
      const next = (result: { finished: boolean }) => {
        if (!result.finished || stopped) {
          done?.({ finished: false })
          return
        }
        current++
        if (current >= list.length) {
          done?.({ finished: true })
          return
        }
        ;(list[current] as CompositeAnimation).start(next)
      }
      if (list.length === 0) done?.({ finished: true })
      else (list[0] as CompositeAnimation).start(next)
    },
    stop() {
      stopped = true
      list[current]?.stop()
    },
    reset() {
      for (const animation of list) animation.reset()
      current = 0
    },
  }
}

export function stagger(time: number, animations: readonly CompositeAnimation[]): CompositeAnimation {
  return parallel(animations.map((animation, index) => sequence([delay(time * index), animation])))
}

export function loopAnimation(animation: CompositeAnimation, config?: { iterations?: number; resetBeforeIteration?: boolean }): CompositeAnimation {
  const iterations = config?.iterations ?? -1
  const resetBefore = config?.resetBeforeIteration !== false
  let stopped = false
  let count = 0
  return {
    start(done) {
      stopped = false
      count = 0
      const again = (result: { finished: boolean }) => {
        if (stopped || !result.finished) {
          done?.({ finished: false })
          return
        }
        count++
        if (iterations >= 0 && count >= iterations) {
          done?.({ finished: true })
          return
        }
        if (resetBefore) animation.reset()
        animation.start(again)
      }
      if (iterations === 0) done?.({ finished: true })
      else animation.start(again)
    },
    stop() {
      stopped = true
      animation.stop()
    },
    reset() {
      animation.reset()
    },
  }
}

type EventMapping = AnimatedValue | { [key: string]: EventMapping } | null | undefined

/** `Animated.event`: a handler that copies fields of its arguments into values. */
export function event(mapping: readonly EventMapping[], config?: { listener?: (...args: unknown[]) => void; useNativeDriver?: boolean }) {
  const assign = (map: EventMapping, source: unknown): void => {
    if (map === null || map === undefined || source === null || source === undefined) return
    if (map instanceof AnimatedValue) {
      if (typeof source === 'number') map.setValue(source)
      return
    }
    for (const key in map) assign(map[key], (source as Record<string, unknown>)[key])
  }
  return (...args: unknown[]) => {
    mapping.forEach((map, index) => assign(map, args[index]))
    config?.listener?.(...args)
  }
}

function collect(value: unknown, into: AnimatedNode[]): void {
  if (value === null || typeof value !== 'object') return
  if (value instanceof AnimatedNode) {
    into.push(value)
    return
  }
  if (value instanceof AnimatedValueXY) {
    into.push(value.x, value.y)
    return
  }
  if (Array.isArray(value)) {
    for (const entry of value) collect(entry, into)
    return
  }
  for (const key in value as Record<string, unknown>) collect((value as Record<string, unknown>)[key], into)
}

function resolve(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  if (value instanceof AnimatedNode) return value.__getValue()
  if (Array.isArray(value)) return value.map(resolve)
  const result: Record<string, unknown> = {}
  for (const key in value as Record<string, unknown>) result[key] = resolve((value as Record<string, unknown>)[key])
  return result
}

function sameNodes(a: readonly AnimatedNode[], b: readonly AnimatedNode[]): boolean {
  if (a.length !== b.length) return false
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false
  return true
}

/**
 * A component whose `style` may hold animated values.
 *
 * `direct` is for a component that draws `style` on one NitroUI view and
 * forwards `ref` to it: a value change is then drawn on that view without a
 * render (see `direct.ts`). Anything else re-renders itself on each change.
 */
export function createAnimatedComponent<Props extends { style?: unknown }>(Component: ComponentType<Props>, direct = false): ComponentType<Props> {
  function AnimatedComponent(props: Props) {
    const [, redraw] = useReducer((count: number) => count + 1, 0)
    const nodes: AnimatedNode[] = []
    collect(props.style, nodes)
    const target = useDirectStyle()
    const latest = useRef(props.style)
    latest.current = props.style
    const subscribed = useRef<{ nodes: AnimatedNode[]; remove: (() => void)[] }>({ nodes: [], remove: [] })
    useLayoutEffect(() => {
      const current = subscribed.current
      if (sameNodes(current.nodes, nodes)) return
      for (const remove of current.remove) remove()
      const changed = () => {
        if (direct && target.apply(resolve(latest.current))) return
        redraw()
      }
      subscribed.current = { nodes: nodes, remove: nodes.map(node => node.__subscribe(changed)) }
    })
    useLayoutEffect(() => () => {
      for (const remove of subscribed.current.remove) remove()
      subscribed.current = { nodes: [], remove: [] }
    }, [])
    const style = nodes.length === 0 ? props.style : resolve(props.style)
    useLayoutEffect(() => {
      if (direct) target.rendered(style)
    })
    if (nodes.length === 0) return <Component {...props} />
    if (!direct) return <Component {...props} style={style} />
    const outer = (props as { ref?: unknown }).ref
    return <Component {...props} style={style} ref={mergeRefs(target.ref, outer)} />
  }
  AnimatedComponent.displayName = `Animated(${Component.displayName ?? Component.name ?? 'Component'})`
  return AnimatedComponent
}

export function useAnimatedValue(initial: number): AnimatedValue {
  const [value] = useState(() => new AnimatedValue(initial))
  return value
}

export const Animated = {
  Value: AnimatedValue,
  ValueXY: AnimatedValueXY,
  Node: AnimatedNode,
  Interpolation: AnimatedInterpolation,
  timing: timing,
  spring: spring,
  decay: decay,
  delay: delay,
  parallel: parallel,
  sequence: sequence,
  stagger: stagger,
  loop: loopAnimation,
  event: event,
  add: (a: AnimatedNode | number, b: AnimatedNode | number) => new AnimatedOperation([a, b], ([x, y]) => (x as number) + (y as number)),
  subtract: (a: AnimatedNode | number, b: AnimatedNode | number) => new AnimatedOperation([a, b], ([x, y]) => (x as number) - (y as number)),
  multiply: (a: AnimatedNode | number, b: AnimatedNode | number) => new AnimatedOperation([a, b], ([x, y]) => (x as number) * (y as number)),
  divide: (a: AnimatedNode | number, b: AnimatedNode | number) => new AnimatedOperation([a, b], ([x, y]) => (x as number) / (y as number)),
  modulo: (a: AnimatedNode, modulus: number) => new AnimatedOperation([a], ([x]) => (((x as number) % modulus) + modulus) % modulus),
  diffClamp: (a: AnimatedNode, min: number, max: number) => new AnimatedOperation([a], ([x]) => Math.max(min, Math.min(max, x as number))),
  createAnimatedComponent: createAnimatedComponent,
  View: createAnimatedComponent(View, true),
  Text: createAnimatedComponent(Text),
  Image: createAnimatedComponent(Image),
  ScrollView: createAnimatedComponent(ScrollView),
  FlatList: createAnimatedComponent(FlatList as ComponentType<{ style?: unknown }>),
  SectionList: createAnimatedComponent(SectionList as ComponentType<{ style?: unknown }>),
}
