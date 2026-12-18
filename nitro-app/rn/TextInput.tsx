/**
 * React Native's `TextInput` on NitroUI's.
 *
 * NitroUI's input keeps its own text (`defaultValue`), so `value` is pushed
 * into it whenever it differs from what the input holds. It has no text
 * colour, font, secure entry, keyboard type or return key, and reports no
 * focus or submit events; those props are recorded as unsupported.
 */
import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import { TextInput as HostTextInput, type TextInputRef } from 'nitro-ui-renderer'
import { makeHandle, type NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { hostStyle } from './style'
import { noteUnsupported } from './unsupported'
import { useOnLayout } from './View'

export interface TextInputHandle extends NativeHandle {
  clear(): void
  isFocused(): boolean
  setSelection(start: number, end?: number): void
}

export interface TextInputProps {
  style?: unknown
  ref?: Ref<TextInputHandle>
  value?: string
  defaultValue?: string
  placeholder?: string
  multiline?: boolean
  editable?: boolean
  maxLength?: number
  secureTextEntry?: boolean
  keyboardType?: string
  autoFocus?: boolean
  onChangeText?: (text: string) => void
  onChange?: (event: { nativeEvent: { text: string } }) => void
  onFocus?: (event: unknown) => void
  onBlur?: (event: unknown) => void
  onSubmitEditing?: (event: { nativeEvent: { text: string } }) => void
  onLayout?: (event: LayoutChangeEvent) => void
  [prop: string]: unknown
}

export function TextInput(props: TextInputProps) {
  const host = hostStyle(props.style)
  const native = useRef<TextInputRef | null>(null)
  const latest = useRef(props)
  const held = useRef(props.value ?? props.defaultValue ?? '')
  const focused = useRef(false)

  useLayoutEffect(() => {
    latest.current = props
  })

  useImperativeHandle(props.ref, () => ({
    ...makeHandle(() => native.current),
    focus() {
      native.current?.focus()
    },
    blur() {
      native.current?.blur()
    },
    clear() {
      held.current = ''
      native.current?.setText('')
      latest.current.onChangeText?.('')
    },
    isFocused: () => native.current?.isFocused ?? false,
    setSelection() {},
    setNativeProps(next: Record<string, unknown>) {
      if (typeof next.text === 'string') {
        held.current = next.text
        native.current?.setText(next.text)
      }
    },
  }), [])
  useOnLayout(native as never, props.onLayout)

  // A controlled value that differs from what the input holds wins.
  const value = props.value
  useLayoutEffect(() => {
    if (value === undefined || native.current === null) return
    if (value !== held.current) {
      held.current = value
      native.current.setText(value)
    }
  }, [value])

  const autoFocus = props.autoFocus === true
  useLayoutEffect(() => {
    if (autoFocus) native.current?.focus()
  }, [autoFocus])

  // Focus is not reported, so it is read once per frame while a handler listens.
  const watchesFocus = props.onFocus !== undefined || props.onBlur !== undefined
  useLayoutEffect(() => {
    if (!watchesFocus) return undefined
    let request = requestAnimationFrame(function check() {
      const now = native.current?.isFocused ?? false
      if (now !== focused.current) {
        focused.current = now
        const event = { nativeEvent: { text: held.current } }
        if (now) latest.current.onFocus?.(event)
        else latest.current.onBlur?.(event)
      }
      request = requestAnimationFrame(check)
    })
    return () => cancelAnimationFrame(request)
  }, [watchesFocus])

  if (props.secureTextEntry === true) noteUnsupported('TextInput secureTextEntry', 'the text shows as typed')
  if (props.keyboardType !== undefined && props.keyboardType !== 'default') noteUnsupported('TextInput keyboardType')
  if (props.onSubmitEditing !== undefined) noteUnsupported('TextInput onSubmitEditing', 'no return-key event')
  if (host.text.color !== undefined || host.text.fontFamily !== undefined || host.text.fontSize !== undefined) {
    noteUnsupported('TextInput text style', 'colour, size and font are the system ones')
  }

  const multiline = props.multiline === true
  const maxLength = props.maxLength
  const editable = props.editable !== false

  return (
    <HostTextInput
      key={multiline ? 'multiline' : 'line'}
      ref={native}
      layout={host.layout}
      style={host.style as never}
      rn={host.extras}
      multiline={multiline}
      defaultValue={held.current}
      placeholder={props.placeholder}
      isUserInteractionEnabled={editable}
      onBeforeTextChange={edit => {
        if (maxLength !== undefined && edit.proposedText.length > maxLength) return edit.proposedText.slice(0, maxLength)
        return edit.proposedText
      }}
      onTextChanged={change => {
        if (change.text === held.current) return
        held.current = change.text
        latest.current.onChangeText?.(change.text)
        latest.current.onChange?.({ nativeEvent: { text: change.text } })
      }}
    />
  )
}
