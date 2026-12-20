/**
 * React Native's `TextInput` on NitroUI's.
 *
 * NitroUI's input keeps its own text (`defaultValue`), so `value` is pushed
 * into it whenever it differs from what the input holds. NitroUI 0.6.1 gives
 * an input no text colour, font, secure entry, keyboard type, return key or
 * submit event; the app's native module sets those on the native field
 * (`configureTextInput`). Focus is still not reported, so it is polled while a
 * handler listens.
 */
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from 'react'
import { configureTextInput, setOnSubmitEditing, type AutoComplete, type KeyboardType, type ReturnKeyType, type TextInputOptions } from '@mrmeg/nitro-host'
import { Platform } from 'nitro-ui-core'
import { TextInput as HostTextInput, View as HostView, type TextInputRef } from 'nitro-ui-renderer'
import type { TextInput as NativeTextInput } from 'nitro-ui-renderer/hybrids'
import { trackInput } from './focus'
import { fontFor } from './fonts'
import { makeHandle, type NativeHandle } from './handle'
import type { LayoutChangeEvent } from './layoutEvents'
import { accessibilityOf, rgba, useAccessibility } from './native'
import { tapRecognizer } from './press'
import { hostStyle, type BorderEdges } from './style'
import { drawnBorders, useOnLayout } from './View'

const KEYBOARDS: Record<string, KeyboardType> = {
  default: 'default', 'email-address': 'email-address', numeric: 'numeric', 'number-pad': 'number-pad',
  'decimal-pad': 'decimal-pad', 'phone-pad': 'phone-pad', url: 'url',
}

/** `inputMode`, as React Native reads it: `numeric` there is the digits-only pad. */
const INPUT_MODES: Record<string, KeyboardType> = {
  text: 'default', email: 'email-address', numeric: 'number-pad', decimal: 'decimal-pad', tel: 'phone-pad',
  search: 'default', url: 'url',
}

const RETURN_KEYS: Record<string, ReturnKeyType> = {
  default: 'default', done: 'done', go: 'go', next: 'next', search: 'search', send: 'send', enter: 'default',
}

/** `autoComplete` and iOS's `textContentType`, as the hints both platforms share. */
const AUTOFILL: Record<string, AutoComplete> = {
  off: 'off', none: 'off',
  email: 'email', emailAddress: 'email',
  username: 'username',
  password: 'password', 'current-password': 'password',
  'new-password': 'new-password', 'password-new': 'new-password', newPassword: 'new-password',
  'one-time-code': 'one-time-code', 'sms-otp': 'one-time-code', oneTimeCode: 'one-time-code',
  name: 'name',
  'given-name': 'given-name', 'name-given': 'given-name', givenName: 'given-name',
  'family-name': 'family-name', 'name-family': 'family-name', familyName: 'family-name',
  tel: 'tel', telephoneNumber: 'tel',
  'street-address': 'street-address', fullStreetAddress: 'street-address', streetAddressLine1: 'street-address',
  'postal-code': 'postal-code', postalCode: 'postal-code',
  url: 'url', URL: 'url',
}

const CAPITALS = new Set(['none', 'sentences', 'words', 'characters'])

/** What the native field is told beyond NitroUI's own props. Every field is sent, so one that a re-render drops goes back to its default. */
function nativeOptions(props: TextInputProps, text: { color?: unknown; fontFamily?: string; fontSize?: number; fontWeight?: unknown; textAlign?: unknown }): TextInputOptions {
  const keyboard = (typeof props.inputMode === 'string' ? INPUT_MODES[props.inputMode] : undefined)
    ?? (typeof props.keyboardType === 'string' ? KEYBOARDS[props.keyboardType] : undefined)
  const returnKey = props.returnKeyType ?? props.enterKeyHint
  const autofill = props.autoComplete ?? props.textContentType
  const align = text.textAlign
  return {
    secureTextEntry: props.secureTextEntry === true,
    keyboardType: keyboard ?? 'default',
    returnKeyType: (typeof returnKey === 'string' ? RETURN_KEYS[returnKey] : undefined) ?? 'default',
    autoCapitalize: (typeof props.autoCapitalize === 'string' && CAPITALS.has(props.autoCapitalize) ? props.autoCapitalize : 'sentences') as TextInputOptions['autoCapitalize'],
    autoCorrect: props.autoCorrect !== false,
    ...(typeof autofill === 'string' && AUTOFILL[autofill] !== undefined ? { autoComplete: AUTOFILL[autofill] } : null),
    ...optional('color', rgba(text.color)),
    ...optional('placeholderColor', rgba(props.placeholderTextColor)),
    ...optional('selectionColor', rgba(props.selectionColor ?? props.cursorColor)),
    textAlign: align === 'left' || align === 'center' || align === 'right' ? align : 'natural',
    editable: props.editable !== false,
    fontName: fontFor(text.fontFamily),
    // React Native's own default size for text, which an input shares.
    fontSize: text.fontSize ?? 14,
    fontWeight: (text.fontWeight ?? 'regular') as TextInputOptions['fontWeight'],
  }
}

function optional<Key extends string>(key: Key, value: number | undefined): { [name in Key]?: number } | null {
  return value === undefined ? null : ({ [key]: value } as { [name in Key]?: number })
}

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
  numberOfLines?: number
  secureTextEntry?: boolean
  keyboardType?: string
  inputMode?: string
  returnKeyType?: string
  enterKeyHint?: string
  autoCapitalize?: string
  autoCorrect?: boolean
  autoComplete?: string
  textContentType?: string
  placeholderTextColor?: unknown
  selectionColor?: unknown
  cursorColor?: unknown
  blurOnSubmit?: boolean
  submitBehavior?: 'submit' | 'blurAndSubmit' | 'newline'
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
  useLayoutEffect(() => trackInput(native), [])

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

  const multiline = props.multiline === true

  // The native options, sent when any of them changes (and to a field that replaced the last one).
  const options = nativeOptions(props, host.text)
  const optionsKey = JSON.stringify(options)
  const configured = useRef<{ field: TextInputRef | null; key: string }>({ field: null, key: '' })
  useLayoutEffect(() => {
    const field = native.current
    if (field === null) return
    if (configured.current.field === field && configured.current.key === optionsKey) return
    configured.current = { field: field, key: optionsKey }
    configureTextInput(field as unknown as NativeTextInput, options)
  })

  // The return key. A one-line field gives up focus on it unless told to keep it, as in React Native.
  // (A field of several lines has no submit: its return key adds a line, and iOS refuses a callback there.)
  const submits = !multiline
  useLayoutEffect(() => {
    const field = native.current
    if (field === null || !submits) return undefined
    setOnSubmitEditing(field as unknown as NativeTextInput, text => {
      const now = latest.current
      now.onSubmitEditing?.({ nativeEvent: { text: text } })
      const keepsFocus = now.submitBehavior === 'submit' || (now.submitBehavior === undefined && now.blurOnSubmit === false)
      // A handler that moved focus to the next field has already taken it from this one. NitroUI's
      // Android `blur` puts the keyboard away whichever field has focus, so it is called only on the
      // field that still has it.
      if (!keepsFocus && native.current?.isFocused === true) native.current.blur()
    })
    return () => setOnSubmitEditing(field as unknown as NativeTextInput, undefined)
  }, [submits, multiline])

  useAccessibility(native as never, accessibilityOf(props))
  const maxLength = props.maxLength
  const editable = props.editable !== false
  const taps = useMemo(() => (Platform.OS === 'android' ? [tapRecognizer({ claims: () => true, fire() {} }, true)] : undefined), [])
  // A border that differs per side (the kit's filled and underlined fields: a line under the field)
  // is drawn as strips, which need a view around the field to sit in. Once a field has that view it
  // keeps it, so a later style without such a border does not replace the field and lose its focus.
  const bordered = host.borders !== undefined
  const wrapped = useRef(taps !== undefined || bordered)
  if (bordered) wrapped.current = true
  const baseLayout = multiline
    ? multilineLayout(host.layout as Record<string, unknown>, host.text, props.numberOfLines)
    : (host.layout as Record<string, unknown>)
  const split = wrapped.current ? heldLayout(baseLayout) : undefined

  const field = (
    <HostTextInput
      key={multiline ? 'multiline' : 'line'}
      ref={native}
      layout={(split === undefined ? { ...SIZED_BY_TEXT, ...baseLayout } : split.field) as never}
      style={(bordered ? CLEAR : host.style) as never}
      rn={bordered ? undefined : host.extras}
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
  if (split === undefined) return field
  if (!bordered) return <HostView layout={split.holder as never} gestureRecognizers={taps}>{field}</HostView>
  // The view takes the field's fill, corners and border room, and clips the strips to its corners.
  return (
    <HostView layout={{ ...split.holder, overflow: 'hidden' } as never} style={host.style as never} rn={host.extras} gestureRecognizers={taps}>
      {field}
      {drawnBorders(host.borders as BorderEdges, host.style)}
    </HostView>
  )
}

/** The field's own fill when the view around it draws the fill. */
const CLEAR = { background: '#00000000' }

/**
 * Extra bottom padding for multiline fields. Both UIKit's `UITextView` (with small
 * `textContainerInset.bottom`) and Android's `EditText` (with `includeFontPadding = false`)
 * sit tight under the last line's descenders otherwise.
 */
const MULTILINE_BOTTOM_BREATHING = 6

function numericPadding(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

export function multilineLayout(
  layout: Record<string, unknown>,
  text: { fontSize?: number; lineHeight?: number },
  numberOfLines?: number,
): Record<string, unknown> {
  const baseBottom =
    numericPadding(layout.paddingBottom) ??
    numericPadding(layout.paddingVertical) ??
    numericPadding(layout.padding) ??
    0
  const baseTop =
    numericPadding(layout.paddingTop) ??
    numericPadding(layout.paddingVertical) ??
    numericPadding(layout.padding) ??
    0
  const nextBottom = baseBottom + MULTILINE_BOTTOM_BREATHING
  const next: Record<string, unknown> = { ...layout, paddingBottom: nextBottom }
  if (
    typeof numberOfLines === 'number' &&
    numberOfLines > 1 &&
    layout.height === undefined &&
    layout.minHeight === undefined
  ) {
    const lineHeight = text.lineHeight ?? Math.ceil((text.fontSize ?? 14) * 1.4)
    next.minHeight = numberOfLines * lineHeight + baseTop + nextBottom
  }
  return next
}

/**
 * NitroUI gives an input a height of 44 points, or 120 for several lines, unless its layout names
 * one. React Native's input is as tall as its text and grows with it, which a height that is not a
 * number asks NitroUI for: the field is then measured from its text.
 */
const SIZED_BY_TEXT = { height: Number.NaN }

/**
 * Android: the field sits in a view that takes the taps on it.
 *
 * In React Native a tap on a text field belongs to the field: a pressable around it does not fire,
 * and a scroll view does not put the keyboard away. UIKit's field keeps its taps from the views
 * around it. On Android NitroUI shows a touch to every view around the field, and the field cannot
 * carry a recognizer of its own (it would stop taking touches), so a view around it carries one
 * that takes the tap and does nothing with it (`press.ts`). The view gets the field's place in the
 * layout; the field keeps its padding and fills the view.
 */
function heldLayout(layout: Record<string, unknown>): { holder: Record<string, unknown>; field: Record<string, unknown> } {
  const holder: Record<string, unknown> = {}
  const field: Record<string, unknown> = { ...SIZED_BY_TEXT, flexGrow: 1, flexShrink: 1, alignSelf: 'stretch' }
  for (const key of Object.keys(layout)) {
    if (key.startsWith('padding') || key === 'borderWidth') field[key] = layout[key]
    else holder[key] = layout[key]
  }
  return { holder: holder, field: field }
}
