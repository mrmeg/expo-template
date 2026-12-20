/**
 * `@expo/ui` hosts SwiftUI and Compose controls inside React Native. NitroUI
 * has neither host, so the kit is steered to its view-drawn implementations
 * (`PLAIN_FILES` and `PATCHES` in `bundler/template.ts`) and these exist only
 * so the kit's imports resolve. Nothing here is mounted.
 */
import { useState, type ReactNode } from 'react'
import { View } from '~/rn/View'
import { TextInput as HostTextInput } from '~/rn/TextInput'

export type TextInputProps = Record<string, unknown>
export type TextInputRef = { focus(): void; blur(): void; setText(text: string): void }

export function Host({ children, style }: { children?: ReactNode; style?: unknown; [prop: string]: unknown }) {
  return <View style={style}>{children}</View>
}

export function useNativeState<T>(initial: T): { value: T; get(): T; set(next: T): void } {
  const [state] = useState(() => {
    const box = { value: initial, get: () => box.value, set: (next: T) => { box.value = next } }
    return box
  })
  return state
}

export const TextInput = HostTextInput
