/**
 * React Native's type names, for code that imports them from `react-native`.
 *
 * They are looser than React Native's: a style is any record of keys, because
 * `style.ts` decides at run time what NitroUI can draw and records the rest in
 * `unsupported.ts`. The Expo app's source is checked against React Native's own
 * types by the repository's `tsc`.
 */
import type { PanGestureState } from './PanResponder'
import type { PressableState } from './Pressable'
import type { ViewToken } from './lists'

export type ViewStyle = Record<string, any>
export type TextStyle = Record<string, any>
export type ImageStyle = Record<string, any>
export type StyleProp<Style> = Style | false | null | undefined | '' | readonly StyleProp<Style>[]
export type DimensionValue = number | 'auto' | `${number}%` | null
export type ColorValue = string
export type AnimatableNumericValue = number

export interface NativeSyntheticEvent<Payload> {
  nativeEvent: Payload
  stopPropagation(): void
  preventDefault(): void
  persist(): void
}
export type { ResponderEvent as GestureResponderEvent } from './press'
export type { LayoutChangeEvent, LayoutRectangle } from './layoutEvents'
/** The payload: React Native's scroll event is `NativeSyntheticEvent<NativeScrollEvent>`. */
export type NativeScrollEvent = import('./ScrollView').NativeScrollEvent['nativeEvent']
export type PanResponderGestureState = PanGestureState
export type PressableStateCallbackType = PressableState
export type ListViewToken<Item = unknown> = ViewToken<Item>
export type { ViewToken }
export interface TargetedEvent {
  target: number
}
export type ColorSchemeName = 'light' | 'dark' | null | undefined
export type AppStateStatus = 'active' | 'background' | 'inactive' | 'unknown' | 'extension'
export type KeyboardTypeOptions =
  | 'default' | 'number-pad' | 'decimal-pad' | 'numeric' | 'email-address' | 'phone-pad' | 'url'
  | 'ascii-capable' | 'numbers-and-punctuation' | 'name-phone-pad' | 'twitter' | 'web-search' | 'visible-password'
