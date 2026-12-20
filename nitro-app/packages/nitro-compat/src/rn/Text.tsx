import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'
import {
  clearTextFormatting,
  configureText,
  type TextFormatOptions,
  type TextRunOptions,
} from '@mrmeg/nitro-host'
import { Platform } from 'nitro-ui-core'
import { Text as HostText } from 'nitro-ui-renderer'
import type { Label as NativeLabel, View as NativeView } from 'nitro-ui-renderer/hybrids'
import { fontFor } from './fonts'
import { makeHandle, type NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { accessibilityOf, rgba, useAccessibility } from './native'
import { usePress, type PressEvent } from './press'
import { hostStyle, type TextStyleProps } from './style'
import { noteUnsupported } from './unsupported'
import { interactionFor, useOnLayout } from './View'
import { getWindowMetrics } from './window'

export interface TextProps {
  style?: unknown
  children?: ReactNode
  ref?: Ref<NativeHandle>
  numberOfLines?: number
  ellipsizeMode?: 'head' | 'middle' | 'tail' | 'clip'
  onPress?: ((event: PressEvent) => void) | null
  onLongPress?: ((event: PressEvent) => void) | null
  onLayout?: (event: LayoutChangeEvent) => void
  disabled?: boolean
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only'
  [prop: string]: unknown
}

/**
 * The characters a `Text` shows, concatenated across plain strings and nested `<Text>` elements.
 */
export function textOf(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string') return node
  if (typeof node === 'number' || typeof node === 'bigint') return String(node)
  if (Array.isArray(node)) {
    let text = ''
    for (const child of node) text += textOf(child)
    return text
  }
  if (isValidElement(node)) {
    const props = node.props as { children?: unknown; text?: unknown }
    if (props.children !== undefined) return textOf(props.children)
    if (typeof props.text === 'string') return props.text
    return ''
  }
  return ''
}

export function transformText(text: string, transform: TextStyleProps['textTransform']): string {
  if (transform === 'uppercase') return text.toUpperCase()
  if (transform === 'lowercase') return text.toLowerCase()
  if (transform === 'capitalize') return text.replace(/(^|\s)(\S)/g, (_match, space: string, letter: string) => space + letter.toUpperCase())
  return text
}

/** React Native's default text size. NitroUI's is 17. */
const DEFAULT_FONT_SIZE = 14

export interface InheritedTextStyle {
  color?: number
  fontSize?: number
  fontWeight?: string
  italic?: boolean
  underline?: boolean
  strikethrough?: boolean
  letterSpacing?: number
  textTransform?: TextStyleProps['textTransform']
}

export interface ExtractedTextRuns {
  plainText: string
  runs: TextRunOptions[]
  hasStyledNestedRuns: boolean
}

function normalizeDirectWeight(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim().toLowerCase()
  return trimmed === '' ? undefined : trimmed
}

function sameRunStyle(a: TextRunOptions, b: TextRunOptions): boolean {
  return (
    a.color === b.color &&
    a.fontSize === b.fontSize &&
    a.fontWeight === b.fontWeight &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.strikethrough === b.strikethrough &&
    a.letterSpacing === b.letterSpacing
  )
}

function differsFromBase(style: InheritedTextStyle, base: InheritedTextStyle): boolean {
  return (
    style.color !== base.color ||
    style.fontSize !== base.fontSize ||
    style.fontWeight !== base.fontWeight ||
    Boolean(style.italic) !== Boolean(base.italic) ||
    Boolean(style.underline) !== Boolean(base.underline) ||
    Boolean(style.strikethrough) !== Boolean(base.strikethrough) ||
    (style.letterSpacing ?? 0) !== (base.letterSpacing ?? 0)
  )
}

function toRun(text: string, style: InheritedTextStyle): TextRunOptions {
  const run: TextRunOptions = { text: text }
  if (style.color !== undefined) run.color = style.color
  if (style.fontSize !== undefined) run.fontSize = style.fontSize
  if (style.fontWeight !== undefined) run.fontWeight = style.fontWeight
  if (style.italic !== undefined) run.italic = style.italic
  if (style.underline !== undefined) run.underline = style.underline
  if (style.strikethrough !== undefined) run.strikethrough = style.strikethrough
  if (style.letterSpacing !== undefined) run.letterSpacing = style.letterSpacing
  return run
}

/**
 * Walks `Text` children to flatten plain text and collect styled nested `<Text>` runs,
 * inheriting color, fontSize, fontWeight, italic, underline, strikethrough, letterSpacing
 * and textTransform from parent runs into nested children.
 */
export function extractTextRuns(
  node: unknown,
  base: InheritedTextStyle,
  resolveColor: (color: unknown) => number | undefined = rgba,
): ExtractedTextRuns {
  const runs: TextRunOptions[] = []
  let plainText = ''
  let hasStyledNestedRuns = false

  function append(raw: string, current: InheritedTextStyle, nestedStyled: boolean): void {
    const transformed = transformText(raw, current.textTransform)
    if (transformed === '') return
    plainText += transformed
    if (nestedStyled) hasStyledNestedRuns = true
    const next = toRun(transformed, current)
    const previous = runs[runs.length - 1]
    if (previous !== undefined && sameRunStyle(previous, next)) {
      previous.text += transformed
    } else {
      runs.push(next)
    }
  }

  function walk(child: unknown, current: InheritedTextStyle): void {
    if (child === null || child === undefined || typeof child === 'boolean') return
    if (typeof child === 'string') {
      append(child, current, differsFromBase(current, base))
      return
    }
    if (typeof child === 'number' || typeof child === 'bigint') {
      append(String(child), current, differsFromBase(current, base))
      return
    }
    if (Array.isArray(child)) {
      for (const entry of child) walk(entry, current)
      return
    }
    if (isValidElement(child)) {
      if (child.type === Fragment) {
        walk((child.props as { children?: unknown }).children, current)
        return
      }
      const elementProps = child.props as Record<string, unknown>
      const nestedText = hostStyle(elementProps.style).text

      const next: InheritedTextStyle = { ...current }
      if (nestedText.color !== undefined) {
        const resolved = resolveColor(nestedText.color)
        if (resolved !== undefined) next.color = resolved
      }
      if (nestedText.fontSize !== undefined) next.fontSize = nestedText.fontSize
      const nestedWeight = nestedText.fontWeight ?? normalizeDirectWeight(elementProps.fontWeight)
      if (nestedWeight !== undefined) next.fontWeight = nestedWeight

      if (nestedText.fontStyle === 'italic') next.italic = true
      else if (nestedText.fontStyle === 'normal') next.italic = false
      else if (elementProps.italic === true) next.italic = true
      else if (elementProps.italic === false) next.italic = false

      if (nestedText.textDecorationLine !== undefined) {
        next.underline =
          nestedText.textDecorationLine === 'underline' ||
          nestedText.textDecorationLine === 'underline line-through'
        next.strikethrough =
          nestedText.textDecorationLine === 'line-through' ||
          nestedText.textDecorationLine === 'underline line-through'
      }

      if (nestedText.letterSpacing !== undefined) {
        next.letterSpacing = nestedText.letterSpacing
      }
      if (nestedText.textTransform !== undefined) {
        next.textTransform = nestedText.textTransform
      }

      const content = elementProps.children !== undefined
        ? elementProps.children
        : typeof elementProps.text === 'string'
          ? elementProps.text
          : undefined
      walk(content, next)
    }
  }

  walk(node, base)
  return {
    plainText: plainText,
    runs: runs,
    hasStyledNestedRuns: hasStyledNestedRuns || runs.length > 1,
  }
}

/**
 * Builds the `configureText` payload when rich typography or styled nested runs are present,
 * or returns `undefined` when plain `HostText` props suffice.
 */
export function buildTextFormatOptions(
  text: TextStyleProps,
  hasCustomFont: boolean,
  children: unknown,
  resolveColor: (color: unknown) => number | undefined = rgba,
): { plainText: string; formatOptions: TextFormatOptions | undefined } {
  const color = text.color !== undefined ? resolveColor(text.color) : undefined
  const fontSize = text.fontSize ?? DEFAULT_FONT_SIZE
  const fontWeight = hasCustomFont ? undefined : text.fontWeight
  const italic = text.fontStyle === 'italic' ? true : undefined
  const underline =
    text.textDecorationLine === 'underline' || text.textDecorationLine === 'underline line-through'
      ? true
      : undefined
  const strikethrough =
    text.textDecorationLine === 'line-through' || text.textDecorationLine === 'underline line-through'
      ? true
      : undefined
  const letterSpacing = text.letterSpacing !== undefined && text.letterSpacing !== 0 ? text.letterSpacing : undefined

  const base: InheritedTextStyle = {
    color: color,
    fontSize: fontSize,
    fontWeight: fontWeight,
    italic: italic,
    underline: underline,
    strikethrough: strikethrough,
    letterSpacing: letterSpacing,
    textTransform: text.textTransform,
  }

  const extracted = extractTextRuns(children, base, resolveColor)
  const needsFormatting =
    letterSpacing !== undefined ||
    italic === true ||
    underline === true ||
    strikethrough === true ||
    extracted.hasStyledNestedRuns

  if (!needsFormatting) {
    return { plainText: extracted.plainText, formatOptions: undefined }
  }

  const options: TextFormatOptions = { fontSize: fontSize }
  if (letterSpacing !== undefined) options.letterSpacing = letterSpacing
  if (italic === true) options.italic = true
  if (underline === true) options.underline = true
  if (strikethrough === true) options.strikethrough = true
  if (text.lineHeight !== undefined) options.lineHeight = text.lineHeight
  if (text.textAlign !== undefined) options.textAlign = text.textAlign
  if (color !== undefined) options.color = color
  if (fontWeight !== undefined) options.fontWeight = fontWeight
  if (extracted.hasStyledNestedRuns && extracted.runs.length > 0) {
    options.runs = extracted.runs
  }

  return { plainText: extracted.plainText, formatOptions: options }
}

/** What a `Text` hands the single element it wraps. */
const Inherited = createContext<TextProps | undefined>(undefined)

/** The one element that is all of `children`, if that is what they are. */
function onlyElement(children: ReactNode): ReactElement | undefined {
  let found: ReactElement | undefined
  let other = false
  Children.forEach(children, (child) => {
    if (child === null || child === undefined || typeof child === 'boolean') return
    if (isValidElement(child) && found === undefined) found = child
    else other = true
  })
  // A fragment's children are characters or more elements: those are read as characters, below.
  return other || found === undefined || found.type === Fragment ? undefined : found
}

function bothRefs(first: Ref<NativeHandle> | undefined, second: Ref<NativeHandle> | undefined): Ref<NativeHandle> | undefined {
  if (first === undefined || first === null) return second
  if (second === undefined || second === null) return first
  return (handle) => {
    for (const ref of [first, second]) {
      if (typeof ref === 'function') ref(handle)
      else ref.current = handle
    }
  }
}

/** `inner`, drawn where `outer` stood: the outer style underneath, and whatever the inner one leaves unsaid. */
function within(outer: TextProps, inner: TextProps): TextProps {
  const outerLayout = outer.onLayout
  const innerLayout = inner.onLayout
  return {
    ...inner,
    style: [outer.style, inner.style],
    ref: bothRefs(outer.ref, inner.ref),
    numberOfLines: inner.numberOfLines ?? outer.numberOfLines,
    ellipsizeMode: inner.ellipsizeMode ?? outer.ellipsizeMode,
    onPress: inner.onPress ?? outer.onPress,
    onLongPress: inner.onLongPress ?? outer.onLongPress,
    disabled: inner.disabled ?? outer.disabled,
    pointerEvents: inner.pointerEvents ?? outer.pointerEvents,
    onLayout: outerLayout === undefined || innerLayout === undefined
      ? innerLayout ?? outerLayout
      : (event) => { outerLayout(event); innerLayout(event) },
  }
}

/**
 * React Native text. A `Text` whose only child is one element (`<Text><StyledText>…</StyledText></Text>`,
 * which is what `@rn-primitives`' dialog title renders) draws nothing itself: the element stands in its
 * place and takes this text's style underneath its own, as nested text inherits in React Native.
 */
export function Text(props: TextProps) {
  const outer = useContext(Inherited)
  const own = outer === undefined ? props : within(outer, props)
  const only = onlyElement(own.children)
  if (only !== undefined) return <Inherited.Provider value={own}>{only}</Inherited.Provider>
  return <Label {...own} />
}

const PADDING = ['padding', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'paddingHorizontal', 'paddingVertical'] as const
const wholePixelLayouts = new WeakMap<object, { scale: number; layout: object }>()

/**
 * A text's layout with its padding in whole device pixels, on Android.
 *
 * NitroUI 0.6.1 hands a text's padding to the Android `TextView` rounded per side, while the layout
 * reserved the unrounded sum. At a density of 2.625, 4 pt a side is 10.5 px: the layout keeps 21 px,
 * the view takes 22, and the text is a pixel short of its measured width, so its last word wraps out
 * of sight ("1 of 3" drew "1 of"). Padding that is whole pixels to begin with rounds to itself.
 */
function wholePixelPadding<Layout extends object>(layout: Layout): Layout {
  if (Platform.OS !== 'android') return layout
  const scale = getWindowMetrics().scale
  const known = wholePixelLayouts.get(layout)
  if (known !== undefined && known.scale === scale) return known.layout as Layout
  let whole: Record<string, unknown> | undefined
  for (const key of PADDING) {
    const value = (layout as Record<string, unknown>)[key]
    if (typeof value !== 'number') continue
    const snapped = Math.round(value * scale) / scale
    if (snapped === value) continue
    const copy: Record<string, unknown> = whole ?? { ...(layout as Record<string, unknown>) }
    copy[key] = snapped
    whole = copy
  }
  const result = (whole ?? layout) as Layout
  wholePixelLayouts.set(layout, { scale: scale, layout: result })
  return result
}

function Label(props: TextProps) {
  const host = hostStyle(props.style)
  const text = host.text
  const native = useRef<NativeView | null>(null)
  useImperativeHandle(props.ref, () => makeHandle(() => native.current), [])
  useOnLayout(native, props.onLayout)
  useAccessibility(native, accessibilityOf(props as Record<string, unknown>))
  const recognizers = usePress({ onPress: props.onPress, onLongPress: props.onLongPress, disabled: props.disabled })
  const font = fontFor(text.fontFamily)
  const lines = props.numberOfLines
  const interactive = interactionFor(props.pointerEvents ?? host.pointerEvents)
  if (props.ellipsizeMode === 'head' || props.ellipsizeMode === 'middle') noteUnsupported(`ellipsizeMode ${props.ellipsizeMode}`)

  const { plainText, formatOptions } = buildTextFormatOptions(text, font !== undefined, props.children)

  // Whenever HostText re-commits text or typography props, NitroUI resets the native label's
  // attributed string, so include those in the key to keep `configureText` attributes applied.
  const formatKey = formatOptions === undefined
    ? ''
    : JSON.stringify([plainText, font !== undefined ? text.fontFamily ?? '' : '', formatOptions])
  const applied = useRef<{ label: NativeLabel | null; key: string; formatted: boolean }>({
    label: null,
    key: '',
    formatted: false,
  })

  useLayoutEffect(() => {
    const current = native.current as NativeLabel | null
    if (current === null) return
    const last = applied.current
    if (formatOptions !== undefined) {
      if (last.label === current && last.key === formatKey) return
      applied.current = { label: current, key: formatKey, formatted: true }
      if (typeof configureText === 'function') configureText(current, formatOptions)
    } else if (last.label === current && last.formatted) {
      applied.current = { label: current, key: '', formatted: false }
      if (typeof clearTextFormatting === 'function') clearTextFormatting(current)
    } else if (last.label !== current) {
      applied.current = { label: current, key: '', formatted: false }
    }
  })

  const label = (
    <HostText
      ref={native as Ref<never>}
      // The full renderer for every text: React Native text wraps unless told otherwise, and
      // naming it also turns off NitroUI's per-text development hint about `core-text`.
      iosRenderer="label"
      layout={wholePixelPadding(host.layout)}
      style={host.style as never}
      rn={host.extras}
      color={text.color}
      fontSize={text.fontSize ?? DEFAULT_FONT_SIZE}
      fontWeight={font === undefined ? text.fontWeight : undefined}
      font={font}
      lineHeight={text.lineHeight}
      textAlign={text.textAlign}
      numberOfLines={lines === undefined || lines < 0 ? 0 : lines}
      ellipsizeMode={props.ellipsizeMode === 'clip' ? 'clip' : 'tail'}
      isUserInteractionEnabled={interactive}
      gestureRecognizers={recognizers}
    >
      {plainText}
    </HostText>
  )
  // A label cannot hold the strips that draw per-side borders; nothing in the template asks for them.
  if (host.borders !== undefined) noteUnsupported('Text with per-side borders')
  return label
}
