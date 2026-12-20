// Copied from client/showcase/playground.tsx: move to client/logic/ (issue #316).
/**
 * Pure data builders and JSX code printer for component playgrounds.
 */
import type { ReactElement } from 'react'

export interface ChoiceControl<T extends string = string> {
  kind: 'choice'
  label: string
  options: readonly T[]
  initial: T
}

export interface ToggleControl {
  kind: 'toggle'
  label: string
  initial: boolean
}

export interface TextControl {
  kind: 'text'
  label: string
  initial: string
}

export interface NumberControl {
  kind: 'number'
  label: string
  min: number
  max: number
  step: number
  initial: number
}

export type Control = ChoiceControl | ToggleControl | TextControl | NumberControl

export function choice<const T extends readonly string[]>(
  label: string,
  options: T,
  initial: T[number] = options[0] as T[number],
): ChoiceControl<T[number]> {
  return { kind: 'choice', label, options, initial }
}

export function toggle(label: string, initial = false): ToggleControl {
  return { kind: 'toggle', label, initial }
}

export function text(label: string, initial: string): TextControl {
  return { kind: 'text', label, initial }
}

export function number(
  label: string,
  range: { min: number; max: number; step?: number },
  initial: number,
): NumberControl {
  return { kind: 'number', label, min: range.min, max: range.max, step: range.step ?? 1, initial }
}

type ControlValue<C> = C extends ChoiceControl<infer T>
  ? T
  : C extends ToggleControl
    ? boolean
    : C extends TextControl
      ? string
      : C extends NumberControl
        ? number
        : never

export type ControlValues<C extends Record<string, Control>> = { [K in keyof C]: ControlValue<C[K]> }

export interface PlaygroundSpec<C extends Record<string, Control> = Record<string, Control>> {
  controls: C
  render: (values: ControlValues<C>) => ReactElement
  code: (values: ControlValues<C>) => string
  layout?: 'center' | 'fill'
}

export type AnyPlayground = PlaygroundSpec<Record<string, Control>>

export function definePlayground<const C extends Record<string, Control>>(spec: PlaygroundSpec<C>): AnyPlayground {
  return spec as unknown as AnyPlayground
}

export function initialValues(controls: Record<string, Control>): Record<string, string | number | boolean> {
  return Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.initial]))
}

type PropValue = string | number | boolean | undefined | null

export interface RawCode {
  raw: string
}

export const raw = (code: string): RawCode => ({ raw: code })

interface JsxOptions {
  defaults?: Record<string, PropValue>
  children?: string
}

const LINE_WIDTH = 40

function printProp(name: string, value: PropValue | RawCode): string | null {
  if (value === undefined || value === null) return null
  if (typeof value === 'object') return `${name}={${value.raw}}`
  if (typeof value === 'string') return `${name}=${JSON.stringify(value)}`
  if (typeof value === 'number') return `${name}={${value}}`
  return value ? name : `${name}={false}`
}

export function jsx(tag: string, props: Record<string, PropValue | RawCode>, options: JsxOptions = {}): string {
  const { defaults = {}, children } = options
  const printed = Object.entries(props)
    .filter(([name, value]) => typeof value === 'object' || value !== defaults[name])
    .map(([name, value]) => printProp(name, value))
    .filter((part): part is string => part !== null)

  const oneLine = [tag, ...printed].join(' ')
  const fits = oneLine.length <= LINE_WIDTH
  const open = fits ? `<${oneLine}` : `<${tag}\n${printed.map(part => `  ${part}`).join('\n')}\n`

  if (children === undefined) return fits ? `${open} />` : `${open}/>`
  const body = children.split('\n').map(line => (line ? `  ${line}` : line)).join('\n')
  return `${open}>\n${body}\n</${tag}>`
}
