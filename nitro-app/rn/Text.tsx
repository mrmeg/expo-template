import { isValidElement, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'
import { Text as HostText } from 'nitro-ui-renderer'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { fontFor } from './fonts'
import { makeHandle, type NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { usePress, type PressEvent } from './press'
import { hostStyle, type TextStyleProps } from './style'
import { noteUnsupported } from './unsupported'
import { interactionFor, useOnLayout } from './View'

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
 * The characters a `Text` shows. NitroUI draws one run in one style, so a
 * nested `Text` contributes its characters and loses its own style.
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

export function Text(props: TextProps) {
  const host = hostStyle(props.style)
  const text = host.text
  const native = useRef<NativeView | null>(null)
  useImperativeHandle(props.ref, () => makeHandle(() => native.current), [])
  useOnLayout(native, props.onLayout)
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
      layout={host.layout}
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
