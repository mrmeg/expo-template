import { Children, createContext, Fragment, isValidElement, useContext, useImperativeHandle, useRef, type ReactElement, type ReactNode, type Ref } from 'react'
import { Platform } from 'nitro-ui-core'
import { Text as HostText } from 'nitro-ui-renderer'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { fontFor } from './fonts'
import { makeHandle, type NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { accessibilityOf, useAccessibility } from './native'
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
 * The characters a `Text` shows. NitroUI draws one run in one style, so a `Text`
 * nested among other characters contributes its own and loses its style. (A `Text`
 * whose only child is one element is the other case: see `Text`.)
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
    noteUnsupported('nested Text', 'drawn in the outer style')
    return textOf((node.props as { children?: unknown }).children)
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
      {transformText(textOf(props.children), text.textTransform)}
    </HostText>
  )
  // A label cannot hold the strips that draw per-side borders; nothing in the template asks for them.
  if (host.borders !== undefined) noteUnsupported('Text with per-side borders')
  return label
}
