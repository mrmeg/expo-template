/**
 * Keyboard-controller indirection for NitroUI. The native file re-exports
 * `react-native-keyboard-controller`; NitroUI reports the keyboard itself (the
 * view controller's keyboard inset), so the same names are built on that.
 */
import { useSyncExternalStore, type ReactElement, type ReactNode } from 'react'
import { Keyboard, KeyboardAvoidingView } from 'react-native'
import { getKeyboardInset, subscribeKeyboard } from '~/rn/window'

export interface KeyboardState {
  isVisible: boolean
  height: number
  duration: number
  timestamp: number
  target: number
  type: string
  appearance: string
}

let state: KeyboardState = { isVisible: false, height: 0, duration: 0, timestamp: 0, target: -1, type: 'default', appearance: 'light' }

function current(): KeyboardState {
  const height = getKeyboardInset()
  if (height !== state.height) state = { ...state, isVisible: height > 0, height: height, duration: 250, timestamp: Date.now() }
  return state
}

function subscribe(listener: () => void): () => void {
  return subscribeKeyboard(listener)
}

export const KeyboardController = {
  setDefaultMode: () => undefined,
  setInputMode: () => undefined,
  preload: () => undefined,
  setTranslucent: () => undefined,
  dismiss: (): Promise<void> => {
    Keyboard.dismiss()
    return Promise.resolve()
  },
  setFocusTo: () => undefined,
  isVisible: (): boolean => getKeyboardInset() > 0,
  state: (): KeyboardState => current(),
}

export function useKeyboardState<T = KeyboardState>(selector?: (state: KeyboardState) => T): T {
  const snapshot = useSyncExternalStore(subscribe, current)
  return selector === undefined ? (snapshot as unknown as T) : selector(snapshot)
}

const INERT_CONTEXT = {
  enabled: false,
  layout: { value: null },
  update: () => Promise.resolve(),
  setKeyboardHandlers: () => () => undefined,
  setInputHandlers: () => () => undefined,
  setEnabled: () => undefined,
}

export function useKeyboardContext(): typeof INERT_CONTEXT {
  return INERT_CONTEXT
}

export function NativeKeyboardAvoidingView({
  behavior,
  keyboardVerticalOffset,
  enabled,
  children,
  style,
}: {
  behavior?: string
  contentContainerStyle?: unknown
  keyboardVerticalOffset?: number
  automaticOffset?: boolean
  enabled?: boolean
  children?: ReactNode
  style?: unknown
}): ReactElement {
  return (
    <KeyboardAvoidingView behavior={behavior ?? 'padding'} keyboardVerticalOffset={keyboardVerticalOffset} enabled={enabled} style={style}>
      {children}
    </KeyboardAvoidingView>
  )
}
