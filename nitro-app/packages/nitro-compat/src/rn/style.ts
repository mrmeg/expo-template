/**
 * Turns a React Native style into what a NitroUI view takes: `layout`
 * (measurements), `style` (paint) and, for text, typography props.
 *
 * Whatever NitroUI has no way to draw is dropped and recorded once in
 * `unsupported`, so the list of differences from the Expo app writes itself.
 */
import type { BoxShadow, LayoutLength, LinearGradientBackground } from 'nitro-ui-renderer'
import type { Corner } from 'nitro-ui-renderer'
import type { ComponentProps } from 'react'
import type { View as HostView } from 'nitro-ui-renderer'
import type { HostExtras, OriginTransform } from './host'
import { noteUnsupported } from './unsupported'

/** The renderer does not export the type of its `layout` prop by name. */
type LayoutStyleProps = NonNullable<ComponentProps<typeof HostView>['layout']>
type AnyStyle = Record<string, unknown>

export type StyleInput = AnyStyle | false | null | undefined | '' | 0 | readonly StyleInput[]

export interface BorderEdges {
  top: number
  right: number
  bottom: number
  left: number
  topColor: unknown
  rightColor: unknown
  bottomColor: unknown
  leftColor: unknown
}

export interface HostStyle {
  layout: LayoutStyleProps
  style: Record<string, unknown>
  /** Typography, for `Text` and `TextInput`. */
  text: TextStyleProps
  /** `flexBasis`, `display: "none"` and per-side border widths, for the `rn` host prop. */
  extras: HostExtras | undefined
  /** Borders that differ per side; the view draws them as strips. */
  borders: BorderEdges | undefined
  /** `pointerEvents` given as a style. */
  pointerEvents: string | undefined
  /** `display: "contents"`: the view makes no box, and its children are laid out in its parent. */
  contents: boolean
}

export interface TextStyleProps {
  color?: string | number
  fontSize?: number
  fontWeight?: 'regular' | 'medium' | 'semibold' | 'bold'
  fontFamily?: string
  fontStyle?: 'normal' | 'italic'
  lineHeight?: number
  letterSpacing?: number
  textAlign?: 'start' | 'center' | 'end' | 'justify'
  textTransform?: 'uppercase' | 'lowercase' | 'capitalize'
  textDecorationLine?: 'none' | 'underline' | 'line-through' | 'underline line-through'
}

/** Styles built by merging an array. A new object each render, so they are cached by content. */
const merged = new WeakSet<object>()

/** `StyleSheet.flatten`: later entries win, falsy entries are skipped. */
export function flattenStyle(input: unknown): AnyStyle | undefined {
  if (input === null || input === undefined || input === false || input === '' || input === 0) return undefined
  if (!Array.isArray(input)) return input as AnyStyle
  let result: AnyStyle | undefined
  let count = 0
  for (const entry of input) {
    const flat = flattenStyle(entry)
    if (flat === undefined) continue
    count++
    if (count === 1) {
      result = flat
    } else {
      if (count === 2 || !merged.has(result as AnyStyle)) {
        result = { ...result }
        merged.add(result)
      }
      Object.assign(result as AnyStyle, flat)
    }
  }
  return result
}

const LAYOUT_KEYS = new Set([
  'position', 'top', 'right', 'bottom', 'left', 'flexDirection', 'flexWrap', 'gap', 'rowGap', 'columnGap',
  'flexShrink', 'flexGrow', 'justifyContent', 'alignItems', 'alignSelf', 'width', 'height', 'minWidth', 'maxWidth',
  'minHeight', 'maxHeight', 'margin', 'marginHorizontal', 'marginVertical', 'marginTop', 'marginBottom', 'marginLeft',
  'marginRight', 'padding', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'paddingHorizontal',
  'paddingVertical', 'overflow',
])

/** Logical edges, read left to right: the template ships no right-to-left locale. */
const LOGICAL: Record<string, string> = {
  start: 'left', end: 'right',
  marginStart: 'marginLeft', marginEnd: 'marginRight',
  paddingStart: 'paddingLeft', paddingEnd: 'paddingRight',
  insetInlineStart: 'left', insetInlineEnd: 'right',
  marginInline: 'marginHorizontal', marginBlock: 'marginVertical',
  paddingInline: 'paddingHorizontal', paddingBlock: 'paddingVertical',
  marginInlineStart: 'marginLeft', marginInlineEnd: 'marginRight',
  paddingInlineStart: 'paddingLeft', paddingInlineEnd: 'paddingRight',
  marginBlockStart: 'marginTop', marginBlockEnd: 'marginBottom',
  paddingBlockStart: 'paddingTop', paddingBlockEnd: 'paddingBottom',
}

/** Browser-only styles the kit sets for web. They mean nothing on a phone, so they are not differences. */
const WEB_ONLY = new Set([
  'cursor', 'userSelect', 'outlineStyle', 'outlineWidth', 'outlineColor', 'outlineOffset', 'outline',
  'transitionProperty', 'transitionDuration', 'transitionTimingFunction', 'transitionDelay', 'transition',
  'animationName', 'animationDuration', 'animationTimingFunction', 'animationIterationCount', 'animationDelay',
  'animationDirection', 'animationFillMode', 'animationPlayState', 'willChange', 'touchAction', 'boxSizing',
  'backdropFilter', 'WebkitBackdropFilter', 'scrollbarWidth', 'overscrollBehavior', 'overscrollBehaviorY',
  'overscrollBehaviorX', 'whiteSpace', 'wordBreak', 'overflowWrap', 'textOverflow', 'visibility', 'isolation',
  'objectFit', 'objectPosition', 'verticalAlign', 'WebkitTapHighlightColor', 'scrollSnapType', 'scrollSnapAlign',
  'containerType', 'contain', 'appearance', 'WebkitAppearance', 'caretColor', 'resize', 'float', 'clip', 'clipPath',
  'scrollBehavior', 'textWrap', 'WebkitFontSmoothing', 'MozOsxFontSmoothing', 'fontFeatureSettings', 'gridTemplateColumns',
  'backfaceVisibility', 'mixBlendMode', 'filter', 'textRendering', 'scrollMarginTop',
  'overflowX', 'overflowY', 'WebkitOverflowScrolling', 'insetBlock', 'textShadow', 'pointerEvents',
])

/** Native styles with no effect here that are not worth reporting. */
const IGNORED = new Set([
  'includeFontPadding', 'textAlignVertical', 'verticalAlign', 'elevation', 'direction', 'writingDirection',
  'shadowColor', 'shadowOffset', 'shadowOpacity', 'shadowRadius', 'borderCurve', 'fontVariant', 'resizeMode',
  'tintColor', 'overlayColor', 'textDecorationColor', 'textDecorationStyle', 'textShadowColor', 'textShadowOffset',
  'textShadowRadius', 'experimental_backgroundImage', 'backgroundImage', 'borderStyle',
])

const RADIUS_KEYS: Record<string, Corner> = {
  borderTopLeftRadius: 'topLeft', borderTopRightRadius: 'topRight',
  borderBottomLeftRadius: 'bottomLeft', borderBottomRightRadius: 'bottomRight',
  borderTopStartRadius: 'topLeft', borderTopEndRadius: 'topRight',
  borderBottomStartRadius: 'bottomLeft', borderBottomEndRadius: 'bottomRight',
  borderStartStartRadius: 'topLeft', borderStartEndRadius: 'topRight',
  borderEndStartRadius: 'bottomLeft', borderEndEndRadius: 'bottomRight',
}

const BORDER_WIDTH_KEYS: Record<string, 'top' | 'right' | 'bottom' | 'left'> = {
  borderTopWidth: 'top', borderRightWidth: 'right', borderBottomWidth: 'bottom', borderLeftWidth: 'left',
  borderStartWidth: 'left', borderEndWidth: 'right',
}

const BORDER_COLOR_KEYS: Record<string, 'top' | 'right' | 'bottom' | 'left'> = {
  borderTopColor: 'top', borderRightColor: 'right', borderBottomColor: 'bottom', borderLeftColor: 'left',
  borderStartColor: 'left', borderEndColor: 'right', borderBlockStartColor: 'top', borderBlockEndColor: 'bottom',
}

const TEXT_KEYS = new Set([
  'color', 'fontSize', 'fontWeight', 'fontFamily', 'fontStyle', 'lineHeight', 'letterSpacing', 'textAlign',
  'textTransform', 'textDecorationLine',
])

function toLength(key: string, value: unknown): LayoutLength | 'auto' | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'string') {
    if (value === 'auto') return 'auto'
    if (value.endsWith('%')) {
      const number = Number(value.slice(0, -1))
      return Number.isFinite(number) ? (`${number}%` as LayoutLength) : undefined
    }
    if (value.endsWith('px')) {
      const number = Number(value.slice(0, -2))
      return Number.isFinite(number) ? number : undefined
    }
    const number = Number(value)
    if (value.trim() !== '' && Number.isFinite(number)) return number
    noteUnsupported(`style.${key}`, `value ${JSON.stringify(value)}`)
  }
  return undefined
}

function weightFor(value: unknown): TextStyleProps['fontWeight'] {
  const weight = typeof value === 'number' ? value : value === 'bold' ? 700 : value === 'normal' ? 400 : Number(value)
  if (!Number.isFinite(weight)) return 'regular'
  if (weight >= 650) return 'bold'
  if (weight >= 550) return 'semibold'
  if (weight >= 450) return 'medium'
  return 'regular'
}

/** `"12deg"`, `"0.5rad"` or a bare number of degrees. */
function toDegrees(value: unknown): number | undefined {
  if (typeof value === 'number') return value
  if (typeof value !== 'string') return undefined
  if (value.endsWith('deg')) return Number(value.slice(0, -3))
  if (value.endsWith('rad')) return (Number(value.slice(0, -3)) * 180) / Math.PI
  if (value.endsWith('turn')) return Number(value.slice(0, -4)) * 360
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

function applyTransform(transform: unknown, style: Record<string, unknown>): void {
  if (transform === undefined || transform === null) return
  const entries: Array<[string, unknown]> = []
  if (Array.isArray(transform)) {
    for (const part of transform) {
      if (part === null || typeof part !== 'object') continue
      for (const key of Object.keys(part)) entries.push([key, (part as AnyStyle)[key]])
    }
  } else if (typeof transform === 'string') {
    for (const match of transform.matchAll(/([a-zA-Z]+)\(([^)]*)\)/g)) {
      const name = match[1] as string
      const args = (match[2] as string).split(',').map(argument => argument.trim())
      if (name === 'translate') {
        entries.push(['translateX', args[0]], ['translateY', args[1] ?? args[0]])
      } else if (name === 'scale' && args.length === 2) {
        entries.push(['scaleX', args[0]], ['scaleY', args[1]])
      } else {
        entries.push([name, args[0]])
      }
    }
  }
  for (const [key, raw] of entries) {
    switch (key) {
      case 'translateX':
      case 'translateY': {
        const value = toLength(key, raw)
        if (typeof value === 'number') style[key] = value
        else if (value !== undefined) noteUnsupported('style.transform', `${key} in percent`)
        break
      }
      case 'scale':
      case 'scaleX':
      case 'scaleY': {
        const value = Number(raw)
        if (Number.isFinite(value)) style[key] = value
        break
      }
      case 'rotate':
      case 'rotateZ': {
        const value = toDegrees(raw)
        if (value !== undefined && Number.isFinite(value)) style.rotate = value
        break
      }
      default:
        noteUnsupported('style.transform', key)
    }
  }
}

/** `transformOrigin` as fractions of the view's width and height. Lengths are not supported. */
function parseOrigin(value: unknown): { x: number; y: number } | undefined {
  const parts: unknown[] = Array.isArray(value) ? value : String(value).trim().split(/\s+/)
  const origin = { x: 0.5, y: 0.5 }
  for (let index = 0; index < Math.min(parts.length, 2); index++) {
    const part = parts[index]
    if (part === 'left') origin.x = 0
    else if (part === 'right') origin.x = 1
    else if (part === 'top') origin.y = 0
    else if (part === 'bottom') origin.y = 1
    else if (part === 'center') continue
    else if (typeof part === 'string' && part.endsWith('%') && Number.isFinite(Number(part.slice(0, -1)))) {
      origin[index === 0 ? 'x' : 'y'] = Number(part.slice(0, -1)) / 100
    } else {
      noteUnsupported('style.transformOrigin', `${String(part)} (keywords and percentages only)`)
      return undefined
    }
  }
  return origin
}

function splitTopLevel(value: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const character of value) {
    if (character === '(') depth++
    else if (character === ')') depth--
    if (character === ',' && depth === 0) {
      parts.push(current.trim())
      current = ''
    } else {
      current += character
    }
  }
  if (current.trim() !== '') parts.push(current.trim())
  return parts
}

const shadowCache = new Map<string, readonly BoxShadow[]>()

/** A CSS `box-shadow` list: `inset 0px 1px 0px rgba(…), 0px 2px 6px #0003`. */
export function parseBoxShadow(value: unknown): readonly BoxShadow[] | undefined {
  if (value === undefined || value === null || value === 'none' || value === '') return undefined
  if (Array.isArray(value)) {
    return value.map((shadow: AnyStyle) => ({
      offsetX: Number(shadow.offsetX ?? 0),
      offsetY: Number(shadow.offsetY ?? 0),
      blurRadius: Number(shadow.blurRadius ?? 0),
      spreadDistance: Number(shadow.spreadDistance ?? 0),
      inset: shadow.inset === true,
      color: (shadow.color as string | number | undefined) ?? '#000000',
    }))
  }
  if (typeof value !== 'string') return undefined
  const cached = shadowCache.get(value)
  if (cached !== undefined) return cached
  const shadows: BoxShadow[] = []
  for (const part of splitTopLevel(value)) {
    let rest = part
    let inset = false
    if (/(^|\s)inset(\s|$)/.test(rest)) {
      inset = true
      rest = rest.replace(/(^|\s)inset(\s|$)/, ' ').trim()
    }
    let color = '#000000'
    const colorMatch = /(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-fA-F]{3,8}|[a-zA-Z]+)\s*$/.exec(rest)
    const leadingColor = /^(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-fA-F]{3,8})\s+/.exec(rest)
    if (leadingColor !== null) {
      color = leadingColor[1] as string
      rest = rest.slice(leadingColor[0].length)
    } else if (colorMatch !== null && !/^-?[\d.]/.test(colorMatch[1] as string)) {
      color = colorMatch[1] as string
      rest = rest.slice(0, colorMatch.index).trim()
    }
    const lengths = rest.split(/\s+/).filter(token => token !== '').map(token => Number.parseFloat(token))
    if (lengths.length < 2 || lengths.some(length => !Number.isFinite(length))) continue
    shadows.push({
      offsetX: lengths[0] as number,
      offsetY: lengths[1] as number,
      blurRadius: lengths[2] ?? 0,
      spreadDistance: lengths[3] ?? 0,
      inset: inset,
      color: color,
    })
  }
  if (shadowCache.size > 256) shadowCache.clear()
  shadowCache.set(value, shadows)
  return shadows
}

/** The legacy iOS shadow props, as one box shadow. */
function legacyShadow(flat: AnyStyle): readonly BoxShadow[] | undefined {
  const opacity = flat.shadowOpacity
  if (typeof opacity !== 'number' || opacity <= 0 || flat.shadowColor === undefined) return undefined
  const offset = (flat.shadowOffset ?? {}) as { width?: number; height?: number }
  const color = withOpacity(flat.shadowColor, opacity)
  if (color === undefined) return undefined
  return [{
    offsetX: offset.width ?? 0,
    offsetY: offset.height ?? 0,
    blurRadius: typeof flat.shadowRadius === 'number' ? flat.shadowRadius * 2 : 0,
    color: color,
  }]
}

function withOpacity(color: unknown, opacity: number): string | undefined {
  if (typeof color !== 'string') return undefined
  const hex = /^#([0-9a-fA-F]{6})$/.exec(color)
  if (hex !== null) {
    const alpha = Math.round(Math.max(0, Math.min(1, opacity)) * 255).toString(16).padStart(2, '0')
    return `#${hex[1]}${alpha}`
  }
  return color
}

const gradientCache = new Map<string, LinearGradientBackground | null>()

/** `linear-gradient(180deg, #fff 0%, #000 100%)` as a NitroUI gradient background. */
export function parseLinearGradient(value: unknown): LinearGradientBackground | undefined {
  if (typeof value !== 'string' || !value.startsWith('linear-gradient(')) return undefined
  const cached = gradientCache.get(value)
  if (cached !== undefined) return cached ?? undefined
  const inner = value.slice('linear-gradient('.length, value.lastIndexOf(')'))
  const parts = splitTopLevel(inner)
  let angle = 180
  const first = parts[0] ?? ''
  if (/^-?[\d.]+(deg|rad|turn)$/.test(first)) {
    angle = toDegrees(first) ?? 180
    parts.shift()
  } else if (first.startsWith('to ')) {
    const direction = first.slice(3).trim()
    const angles: Record<string, number> = {
      top: 0, right: 90, bottom: 180, left: 270,
      'top right': 45, 'right top': 45, 'bottom right': 135, 'right bottom': 135,
      'bottom left': 225, 'left bottom': 225, 'top left': 315, 'left top': 315,
    }
    angle = angles[direction] ?? 180
    parts.shift()
  }
  const colors: string[] = []
  const locations: number[] = []
  let everyStopPlaced = true
  for (const part of parts) {
    const stop = /^(.*?)(?:\s+(-?[\d.]+)%)?$/.exec(part)
    if (stop === null) continue
    colors.push((stop[1] as string).trim())
    if (stop[2] === undefined) everyStopPlaced = false
    else locations.push(Number(stop[2]) / 100)
  }
  if (colors.length < 2) {
    gradientCache.set(value, null)
    return undefined
  }
  const radians = (angle * Math.PI) / 180
  const x = Math.sin(radians) / 2
  const y = -Math.cos(radians) / 2
  const gradient: LinearGradientBackground = {
    type: 'linear-gradient',
    colors: colors,
    start: { x: 0.5 - x, y: 0.5 - y },
    end: { x: 0.5 + x, y: 0.5 + y },
    ...(everyStopPlaced ? { locations: locations } : null),
  }
  if (gradientCache.size > 128) gradientCache.clear()
  gradientCache.set(value, gradient)
  return gradient
}

function isTransparent(color: unknown): boolean {
  return color === undefined || color === null || color === 'transparent' || color === 'rgba(0, 0, 0, 0)' || color === 'rgba(0,0,0,0)'
}

const hostCache = new WeakMap<object, HostStyle>()

const EMPTY: HostStyle = Object.freeze({
  layout: Object.freeze({}),
  style: Object.freeze({}),
  text: Object.freeze({}),
  extras: undefined,
  borders: undefined,
  pointerEvents: undefined,
  contents: false,
}) as HostStyle

/**
 * Converts a flattened React Native style. The result is cached by the style
 * object, so a `StyleSheet.create` entry is converted once.
 */
export function toHostStyle(flat: AnyStyle | undefined): HostStyle {
  if (flat === undefined) return EMPTY
  const cached = hostCache.get(flat)
  if (cached !== undefined) return cached
  const converted = convert(flat)
  hostCache.set(flat, converted)
  return converted
}

function convert(flat: AnyStyle): HostStyle {
  const layout: Record<string, unknown> = {}
  const style: Record<string, unknown> = {}
  const text: TextStyleProps = {}
  let flexBasis: number | undefined
  let hidden = false
  let contents = false
  let pointerEvents: string | undefined
  let origin: { x: number; y: number } | undefined

  let uniformBorderWidth: number | undefined
  const sideWidths: Partial<Record<'top' | 'right' | 'bottom' | 'left', number>> = {}
  const sideColors: Partial<Record<'top' | 'right' | 'bottom' | 'left', unknown>> = {}
  let borderColor: unknown
  let radius: number | undefined
  const corners = new Map<Corner, number>()

  for (const rawKey in flat) {
    const value = flat[rawKey]
    if (value === undefined || value === null) continue
    const key = LOGICAL[rawKey] ?? rawKey

    if (LAYOUT_KEYS.has(key)) {
      if (key === 'position') {
        layout.position = value === 'fixed' || value === 'sticky' ? 'absolute' : value
        if (value === 'sticky') layout.position = 'relative'
      } else if (key === 'overflow') {
        layout.overflow = value === 'auto' ? 'scroll' : value
      } else if (key === 'flexDirection' || key === 'flexWrap' || key === 'justifyContent' || key === 'alignItems' || key === 'alignSelf') {
        layout[key] = value === 'start' ? 'flex-start' : value === 'end' ? 'flex-end' : value === 'normal' ? undefined : value
      } else if (key === 'flexGrow' || key === 'flexShrink') {
        layout[key] = Number(value)
      } else {
        const length = toLength(key, value)
        if (length === 'auto') {
          if (key.startsWith('margin')) layout[key] = 'auto'
        } else if (length !== undefined) {
          layout[key] = length
        }
      }
      continue
    }

    switch (key) {
      case 'flex': {
        const flex = Number(value)
        if (!Number.isFinite(flex)) break
        layout.flex = flex
        // React Native's `flex: n` also lets the view shrink; NitroUI's leaves it rigid.
        if (flex > 0 && flat.flexShrink === undefined) layout.flexShrink = 1
        break
      }
      case 'flexBasis': {
        const length = toLength(key, value)
        if (length === 'auto') flexBasis = Number.NaN
        else if (typeof length === 'number') flexBasis = length
        else if (length !== undefined && flat.width === undefined) layout.width = length
        break
      }
      case 'inset': {
        const length = toLength(key, value)
        if (length !== undefined && length !== 'auto') {
          for (const edge of ['top', 'right', 'bottom', 'left']) if (flat[edge] === undefined) layout[edge] = length
        }
        break
      }
      case 'insetInline':
      case 'insetBlock': {
        const length = toLength(key, value)
        if (length !== undefined && length !== 'auto') {
          const edges = key === 'insetInline' ? ['left', 'right'] : ['top', 'bottom']
          for (const edge of edges) if (flat[edge] === undefined) layout[edge] = length
        }
        break
      }
      case 'aspectRatio': {
        if (typeof value === 'number') layout.aspectRatio = value
        else if (typeof value === 'string') {
          const [width, height] = value.split('/').map(Number)
          if (width !== undefined && Number.isFinite(width)) layout.aspectRatio = height !== undefined && Number.isFinite(height) && height !== 0 ? width / height : width
        }
        break
      }
      case 'display':
        if (value === 'none') hidden = true
        else if (value === 'contents') contents = true
        break
      case 'backgroundColor':
        if (!isTransparent(value)) style.background = value
        break
      case 'experimental_backgroundImage':
      case 'backgroundImage': {
        const gradient = parseLinearGradient(value)
        if (gradient !== undefined) style.background = gradient
        else noteUnsupported('style.backgroundImage', String(value).slice(0, 40))
        break
      }
      case 'opacity':
        style.opacity = Number(value)
        break
      case 'borderWidth':
        uniformBorderWidth = Number(value)
        break
      case 'borderColor':
        borderColor = value
        break
      case 'borderRadius': {
        const length = toLength(key, value)
        if (typeof length === 'number') radius = length
        else if (length !== undefined) noteUnsupported('style.borderRadius', 'percent')
        break
      }
      case 'borderCurve':
        style.cornerCurve = value
        break
      case 'transform':
        applyTransform(value, style)
        break
      case 'transformOrigin':
        origin = parseOrigin(value)
        break
      case 'boxShadow': {
        const shadows = parseBoxShadow(value)
        if (shadows !== undefined && shadows.length > 0) style.boxShadow = shadows
        break
      }
      case 'pointerEvents':
        pointerEvents = String(value)
        break
      case 'zIndex':
        if (value !== 0) noteUnsupported('style.zIndex')
        break
      case 'alignContent':
        if (value !== 'flex-start' && value !== 'stretch') noteUnsupported('style.alignContent', String(value))
        break
      case 'borderStyle':
        if (value !== 'solid') noteUnsupported('style.borderStyle', String(value))
        break
      case 'color':
        text.color = value as string
        break
      case 'fontSize':
        text.fontSize = Number(value)
        break
      case 'fontWeight':
        text.fontWeight = weightFor(value)
        break
      case 'fontFamily':
        text.fontFamily = String(value)
        break
      case 'lineHeight':
        if (typeof value === 'number' && value > 0) text.lineHeight = value
        break
      case 'textAlign':
        text.textAlign = value === 'left' ? 'start' : value === 'right' ? 'end' : value === 'auto' ? undefined : (value as TextStyleProps['textAlign'])
        break
      case 'textTransform':
        if (value !== 'none') text.textTransform = value as TextStyleProps['textTransform']
        break
      case 'letterSpacing': {
        const spacing = Number(value)
        if (Number.isFinite(spacing)) text.letterSpacing = spacing
        break
      }
      case 'fontStyle':
        if (value === 'normal' || value === 'italic') text.fontStyle = value
        break
      case 'textDecorationLine':
        if (
          value === 'none' ||
          value === 'underline' ||
          value === 'line-through' ||
          value === 'underline line-through'
        ) {
          text.textDecorationLine = value
        }
        break
      default: {
        const corner = RADIUS_KEYS[key]
        if (corner !== undefined) {
          const length = toLength(key, value)
          if (typeof length === 'number') corners.set(corner, length)
          break
        }
        const widthSide = BORDER_WIDTH_KEYS[key]
        if (widthSide !== undefined) {
          sideWidths[widthSide] = Number(value)
          break
        }
        const colorSide = BORDER_COLOR_KEYS[key]
        if (colorSide !== undefined) {
          sideColors[colorSide] = value
          break
        }
        if (WEB_ONLY.has(key) || IGNORED.has(key) || TEXT_KEYS.has(key)) break
        noteUnsupported(`style.${key}`)
      }
    }
  }

  const shadows = style.boxShadow === undefined ? legacyShadow(flat) : undefined
  if (shadows !== undefined) style.boxShadow = shadows

  // Corners: NitroUI rounds a chosen set of corners by one radius.
  if (corners.size > 0) {
    const all: Corner[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']
    const values = all.map(corner => corners.get(corner) ?? radius ?? 0)
    const largest = Math.max(...values)
    if (largest > 0) {
      const rounded = all.filter((_corner, index) => (values[index] as number) > 0)
      if (new Set(values.filter(value => value > 0)).size > 1) noteUnsupported('style.borderRadius', 'a different radius per corner')
      style.cornerRadius = largest
      if (rounded.length < 4) style.maskedCorners = rounded
    }
  } else if (radius !== undefined && radius > 0) {
    style.cornerRadius = radius
  }

  // Borders: one width and colour is a native border; anything per side is drawn as strips.
  let borders: BorderEdges | undefined
  const hasSides = Object.keys(sideWidths).length > 0 || Object.keys(sideColors).length > 0
  if (hasSides) {
    const widths = {
      top: sideWidths.top ?? uniformBorderWidth ?? 0,
      right: sideWidths.right ?? uniformBorderWidth ?? 0,
      bottom: sideWidths.bottom ?? uniformBorderWidth ?? 0,
      left: sideWidths.left ?? uniformBorderWidth ?? 0,
    }
    const colors = {
      top: sideColors.top ?? borderColor,
      right: sideColors.right ?? borderColor,
      bottom: sideColors.bottom ?? borderColor,
      left: sideColors.left ?? borderColor,
    }
    const sameWidth = widths.top === widths.right && widths.top === widths.bottom && widths.top === widths.left
    const sameColor = colors.top === colors.right && colors.top === colors.bottom && colors.top === colors.left
    if (sameWidth && sameColor) {
      uniformBorderWidth = widths.top
      borderColor = colors.top
    } else if (widths.top > 0 || widths.right > 0 || widths.bottom > 0 || widths.left > 0) {
      uniformBorderWidth = undefined
      borders = {
        ...widths,
        topColor: colors.top, rightColor: colors.right, bottomColor: colors.bottom, leftColor: colors.left,
      }
    } else {
      uniformBorderWidth = undefined
    }
  }
  if (uniformBorderWidth !== undefined && uniformBorderWidth > 0 && !isTransparent(borderColor ?? '#000')) {
    layout.borderWidth = uniformBorderWidth
    style.borderColor = borderColor ?? '#000000'
  } else if (uniformBorderWidth !== undefined && uniformBorderWidth > 0) {
    // A transparent border still takes its room. The colour is said outright: a width alone draws in black.
    layout.borderWidth = uniformBorderWidth
    style.borderColor = '#00000000'
  }

  // A scale or rotation about a point other than the centre. The translation stays in `style`
  // (zero when the style has none), so the view's own setter runs first and resets it when the origin goes.
  let about: OriginTransform | undefined
  const scales = style.scale !== undefined || style.scaleX !== undefined || style.scaleY !== undefined || style.rotate !== undefined
  if (origin !== undefined && (origin.x !== 0.5 || origin.y !== 0.5) && scales) {
    const scale = typeof style.scale === 'number' ? style.scale : 1
    about = {
      x: origin.x,
      y: origin.y,
      translateX: typeof style.translateX === 'number' ? style.translateX : 0,
      translateY: typeof style.translateY === 'number' ? style.translateY : 0,
      scaleX: typeof style.scaleX === 'number' ? style.scaleX : scale,
      scaleY: typeof style.scaleY === 'number' ? style.scaleY : scale,
      rotate: typeof style.rotate === 'number' ? style.rotate : 0,
    }
    style.translateX = about.translateX
    style.translateY = about.translateY
  }

  return {
    layout: layout as LayoutStyleProps,
    style: style,
    text: text,
    extras: flexBasis !== undefined || hidden || borders !== undefined || about !== undefined
      ? { flexBasis: flexBasis, flex: typeof layout.flex === 'number' ? layout.flex : 0, hidden: hidden, borders: borders, origin: about }
      : undefined,
    borders: borders,
    pointerEvents: pointerEvents,
    contents: contents,
  }
}

/** Flattens and converts in one step, for a `style` prop. */
export function hostStyle(input: unknown): HostStyle {
  const flat = flattenStyle(input)
  if (flat === undefined) return EMPTY
  return merged.has(flat) ? convertCached(flat) : toHostStyle(flat)
}

const contentCache = new Map<string, HostStyle>()

function convertCached(flat: AnyStyle): HostStyle {
  let key: string
  try {
    key = JSON.stringify(flat)
  } catch {
    return convert(flat)
  }
  const cached = contentCache.get(key)
  if (cached !== undefined) return cached
  const converted = convert(flat)
  if (contentCache.size > 4000) contentCache.clear()
  contentCache.set(key, converted)
  return converted
}
