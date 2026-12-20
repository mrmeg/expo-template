/**
 * Translucent glass surfaces and ambient glows: the DOM counterpart of
 * `@mrmeg/expo-ui`'s `Glass` and `AmbientGlow` (`packages/ui/src/components/Glass.tsx`).
 *
 * Neither branches markup on the color scheme: light and dark fills, edges and
 * glow intensities switch through CSS variables so SSR and hydration always match.
 */
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react'

import type { GlassMaterial } from '@mrmeg/expo-ui/constants'

import { cx } from './cx'
import styles from './Glass.module.css'

export type { GlassMaterial }

export interface GlassProps extends HTMLAttributes<HTMLDivElement> {
  /** How much shows through: `thin` (chips over photos), `regular` (bars, buttons), `thick` (panels). @default "regular" */
  material?: GlassMaterial
  /** `control` is a round button or a bar the user presses. @default "surface" */
  variant?: 'surface' | 'control'
  /** Corner radius in px. Defaults to a pill (`--radius-full`). */
  radius?: number
  /** `false` draws the solid fill without `backdrop-filter`. @default true */
  blur?: boolean
  children?: ReactNode
}

export function Glass({
  material = 'regular',
  variant: _variant = 'surface',
  radius,
  blur = true,
  className,
  style,
  children,
  ...rest
}: GlassProps) {
  const glassStyle: CSSProperties = {
    ...(radius !== undefined ? { borderRadius: `${radius}px` } : null),
    ...style,
  }
  return (
    <div
      className={cx(styles.glass, styles[material], !blur && styles.solid, className)}
      style={glassStyle}
      {...rest}
    >
      {children}
    </div>
  )
}

export interface AmbientGlowProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** One to three hex or rgb colors, strongest first: the glow's light sources. */
  colors: readonly string[]
  /** 0-1, scales every source's alpha. @default 1 */
  intensity?: number
}

const GLOW_SOURCES = [
  { at: '18% 4%', size: '135% 94%', light: 0.1, dark: 0.075 },
  { at: '86% 6%', size: '125% 90%', light: 0.07, dark: 0.055 },
  { at: '52% 22%', size: '145% 76%', light: 0.045, dark: 0.04 },
] as const

const GLOW_FALLOFF = [
  { stop: '0%', factor: 1 },
  { stop: '42%', factor: 0.46 },
  { stop: '74%', factor: 0.12 },
  { stop: '100%', factor: 0 },
] as const

function colorToRgba(color: string, alpha: number): string {
  const varMatch = /^var\((--c-[a-z0-9-]+)\)$/.exec(color)
  if (varMatch) return `rgba(var(${varMatch[1]}-rgb), ${alpha})`
  const rgbaMatch = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color)
  if (rgbaMatch) return `rgba(${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}, ${alpha})`
  let hex = color.replace(/^#/, '')
  if (hex.length === 3) hex = `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`
  const match = /^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!match) return `rgba(0, 0, 0, ${alpha})`
  const r = Number.parseInt(match[1] as string, 16)
  const g = Number.parseInt(match[2] as string, 16)
  const b = Number.parseInt(match[3] as string, 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function buildGlowLayers(colors: readonly string[], scheme: 'light' | 'dark', intensity: number): string {
  return colors
    .slice(0, GLOW_SOURCES.length)
    .map((color, index) => {
      const source = GLOW_SOURCES[index]
      if (!source) return ''
      const peak = Math.max(0, Math.min(1, source[scheme] * intensity))
      const stops = GLOW_FALLOFF
        .map(({ stop, factor }) => `${colorToRgba(color, Number((peak * factor).toFixed(3)))} ${stop}`)
        .join(', ')
      return `radial-gradient(${source.size} at ${source.at}, ${stops})`
    })
    .filter(Boolean)
    .join(', ')
}

export function AmbientGlow({ colors, intensity = 1, className, style, ...rest }: AmbientGlowProps) {
  const glowStyle = {
    '--ambient-glow-light': buildGlowLayers(colors, 'light', intensity),
    '--ambient-glow-dark': buildGlowLayers(colors, 'dark', intensity),
    ...style,
  } as CSSProperties

  return <div aria-hidden className={cx(styles.ambientGlow, className)} style={glowStyle} {...rest} />
}
