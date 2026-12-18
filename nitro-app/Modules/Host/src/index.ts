import { Label, type ScrollView, type TextInput, type View } from 'nitro-ui-renderer/hybrids'
import type { FontWeight } from 'nitro-ui-renderer'
import { Host } from './Host.nitro'
import type { AccessibilityOptions } from './types/AccessibilityOptions'
import type { AlertOptions } from './types/AlertOptions'
import type { ContentOffset } from './types/ContentOffset'
import type { HapticImpactStyle } from './types/HapticImpactStyle'
import type { HapticNotificationType } from './types/HapticNotificationType'
import type { ScrollOptions } from './types/ScrollOptions'
import type { TextInputOptions as NativeTextInputOptions } from './types/TextInputOptions'

export { PassthroughView, type PassthroughViewProps } from './PassthroughView'
export { PassthroughView as PassthroughViewHybrid } from './PassthroughView.nitro'
export type { AccessibilityOptions } from './types/AccessibilityOptions'
export type { AccessibilityRole } from './types/AccessibilityRole'
export type { AlertButton } from './types/AlertButton'
export type { AlertButtonStyle } from './types/AlertButtonStyle'
export type { AlertOptions } from './types/AlertOptions'
export type { AutoCapitalize } from './types/AutoCapitalize'
export type { AutoComplete } from './types/AutoComplete'
export type { ContentOffset } from './types/ContentOffset'
export type { HapticImpactStyle } from './types/HapticImpactStyle'
export type { HapticNotificationType } from './types/HapticNotificationType'
export type { KeyboardDismissMode } from './types/KeyboardDismissMode'
export type { KeyboardType } from './types/KeyboardType'
export type { ReturnKeyType } from './types/ReturnKeyType'
export type { ScrollOptions } from './types/ScrollOptions'
export type { TextAlign } from './types/TextAlign'

/** The native object behind every function here. */
export const host = new Host()

// Accessibility

/** Replaces the view's accessibility state. Absent fields return to the platform default. */
export function setAccessibility(view: View, options: AccessibilityOptions): void {
  host.setAccessibility(view, options)
}

// Text input

/** {@link NativeTextInputOptions} plus the font, which NitroUI resolves by name. Only present fields change. */
export interface TextInputOptions extends NativeTextInputOptions {
  /** A font registered with NitroUI (`Fonts.registerFont` or an imported font file). */
  fontName?: string
  /** In points on iOS and scaled pixels on Android, as NitroUI's Text uses. */
  fontSize?: number
  /** System font weight, used when no fontName is set. */
  fontWeight?: FontWeight
}

type FontState = { fontName?: string; fontSize: number; fontWeight: FontWeight }
type PlaceholderState = { color: number; placeholder: string | undefined; subscription: { remove: () => void } }

const fonts = new WeakMap<TextInput, FontState>()
const placeholders = new WeakMap<TextInput, PlaceholderState>()

/**
 * Configures a NitroUI text input. Only the fields present change. The font goes through a NitroUI Label,
 * so `fontName` accepts exactly the names `Text` does.
 */
export function configureTextInput(input: TextInput, options: TextInputOptions): void {
  const { fontName, fontSize, fontWeight, ...native } = options
  host.configureTextInput(input, native)
  if ('fontName' in options || fontSize !== undefined || fontWeight !== undefined) {
    const previous = fonts.get(input) ?? { fontName: undefined, fontSize: 17, fontWeight: 'regular' }
    const next: FontState = {
      fontName: 'fontName' in options ? fontName : previous.fontName,
      fontSize: fontSize ?? previous.fontSize,
      fontWeight: fontWeight ?? previous.fontWeight,
    }
    fonts.set(input, next)
    const label = new Label()
    label.font = next.fontName
    label.fontSize = next.fontSize
    label.fontWeight = next.fontWeight
    label.afterUpdate()
    host.setTextInputFont(input, label)
  }
  if (native.placeholderColor !== undefined) keepPlaceholderColor(input, native.placeholderColor)
}

// iOS drops a placeholder's color when NitroUI sets a new placeholder string, so color it again.
function keepPlaceholderColor(input: TextInput, color: number): void {
  const existing = placeholders.get(input)
  if (existing !== undefined) {
    existing.color = color
    existing.placeholder = input.placeholder
    return
  }
  const state: PlaceholderState = {
    color: color,
    placeholder: input.placeholder,
    subscription: input.addOnLayoutInvalidatedListener(() => {
      if (input.placeholder === state.placeholder) return
      state.placeholder = input.placeholder
      host.configureTextInput(input, { placeholderColor: state.color })
    }),
  }
  placeholders.set(input, state)
}

/** Replaces the input's return-key callback, called with the current text. Undefined removes it. */
export function setOnSubmitEditing(input: TextInput, callback: ((text: string) => void) | undefined): void {
  host.setOnSubmitEditing(input, callback)
}

// Scroll view

export function scrollTo(scroll: ScrollView, x: number, y: number, animated: boolean): void {
  host.scrollTo(scroll, x, y, animated)
}

export function getContentOffset(scroll: ScrollView): ContentOffset {
  return host.getContentOffset(scroll)
}

/** Only the fields present change. */
export function configureScroll(scroll: ScrollView, options: ScrollOptions): void {
  host.configureScroll(scroll, options.scrollEnabled, options.bounces, options.alwaysBounceVertical, options.alwaysBounceHorizontal, options.keyboardDismissMode, options.pagingEnabled)
}

/**
 * iOS 26+: hides UIKit's scroll-edge effect at the top and bottom, for example under the navigation bar of a list
 * drawn mirrored (inverted). A no-op on Android and older iOS.
 */
export function setScrollEdgeEffectsHidden(scroll: ScrollView, edges: { top?: boolean; bottom?: boolean }): void {
  host.setScrollEdgeEffectsHidden(scroll, edges.top ?? false, edges.bottom ?? false)
}

// Haptics

export const Haptics = {
  impact(style: HapticImpactStyle): void {
    host.impact(style)
  },
  notification(type: HapticNotificationType): void {
    host.notification(type)
  },
  selection(): void {
    host.selection()
  },
}

// Clipboard

export const Clipboard = {
  getString(): Promise<string> {
    return host.getClipboardString()
  },
  setString(text: string): void {
    host.setClipboardString(text)
  },
}

// Secure store

export const SecureStore = {
  /** Resolves undefined when nothing is stored under the key. */
  getItem(key: string): Promise<string | undefined> {
    return host.getSecureItem(key)
  },
  setItem(key: string, value: string): Promise<void> {
    return host.setSecureItem(key, value)
  },
  removeItem(key: string): Promise<void> {
    return host.removeSecureItem(key)
  },
}

// Chrome

/**
 * Tints the native tab bar's selected item and the navigation bar's back button. Undefined restores the system color.
 * iOS 26+ draws the back button in the bar's glass and ignores this tint there: give the screens of a stack
 * `headerTintColor` (nitro-ui-navigation) for that. Android re-applies the tint on every layout.
 */
export function setTintColor(color: number | undefined): void {
  host.setTintColor(color)
}

/**
 * Android: colors NitroUI's bottom navigation bar, which is built with the stock Material theme and so ignores the
 * app's (nitro-ui-navigation's HybridNavigationTabs.kt). Undefined fields stay the bar's own. A no-op on iOS.
 */
export function setTabBarColors(colors: { background?: number; indicator?: number; unselected?: number }): void {
  host.setTabBarColors(colors.background, colors.indicator, colors.unselected)
}

// Alert

/** Shows a native alert and resolves with the index of the pressed button. */
export function showAlert(options: AlertOptions): Promise<number> {
  return host.showAlert(options)
}

// App events

export type AppStateStatus = 'active' | 'inactive' | 'background'

const stateListeners = new Set<(state: AppStateStatus) => void>()
const urlListeners = new Set<(url: string) => void>()

/**
 * The app's foreground state and the URLs that open it. The native side holds one callback of each kind, so
 * the listeners are kept here and the callback is set while there is at least one.
 */
export const AppEvents = {
  get state(): AppStateStatus {
    return host.getAppState() as AppStateStatus
  },
  /** Returns the function that removes the listener. */
  addStateListener(listener: (state: AppStateStatus) => void): () => void {
    if (stateListeners.size === 0) {
      host.setOnAppStateChange(state => {
        for (const each of [...stateListeners]) each(state as AppStateStatus)
      })
    }
    stateListeners.add(listener)
    return () => {
      if (stateListeners.delete(listener) && stateListeners.size === 0) host.setOnAppStateChange(undefined)
    }
  },
  /** The URL that started the app, when a link did. It stays the same for the life of the process. */
  getInitialURL(): string | undefined {
    return host.getInitialURL()
  },
  /** Called with each URL that opens the app while it runs. Returns the function that removes the listener. */
  addURLListener(listener: (url: string) => void): () => void {
    if (urlListeners.size === 0) {
      host.setOnOpenURL(url => {
        for (const each of [...urlListeners]) each(url)
      })
    }
    urlListeners.add(listener)
    return () => {
      if (urlListeners.delete(listener) && urlListeners.size === 0) host.setOnOpenURL(undefined)
    }
  },
}

/** Testing: the native settings this module changes on a view, as an object. */
export function describeView(view: View): Record<string, unknown> {
  return JSON.parse(host.describeView(view)) as Record<string, unknown>
}
