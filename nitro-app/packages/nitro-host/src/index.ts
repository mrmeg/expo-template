import { Label, type ScrollView, type TextInput, type View } from 'nitro-ui-renderer/hybrids'
import type { FontWeight } from 'nitro-ui-renderer'
import { Host } from './Host.nitro'
import type { AccessibilityOptions } from './types/AccessibilityOptions'
import type { AlertOptions } from './types/AlertOptions'
import type { ContentOffset } from './types/ContentOffset'
import type { FileStat } from './types/FileStat'
import type { FileUploadOptions } from './types/FileUploadOptions'
import type { FileUploadProgress } from './types/FileUploadProgress'
import type { FileUploadResult } from './types/FileUploadResult'
import type { HapticImpactStyle } from './types/HapticImpactStyle'
import type { HapticNotificationType } from './types/HapticNotificationType'
import type { HeaderButton } from './types/HeaderButton'
import type { HeaderButtonSide } from './types/HeaderButtonSide'
import type { ImageDimensions } from './types/ImageDimensions'
import type { ManipulateImageOptions } from './types/ManipulateImageOptions'
import type { ManipulatedImageResult } from './types/ManipulatedImageResult'
import type { MediaPickerOptions } from './types/MediaPickerOptions'
import type { MediaPickerResult } from './types/MediaPickerResult'
import type { ScrollOptions } from './types/ScrollOptions'
import type { StatusBarStyle } from './types/StatusBarStyle'
import type { TextInputOptions as NativeTextInputOptions } from './types/TextInputOptions'
import type { TextFormatOptions } from './types/TextOptions'

export { PassthroughView, type PassthroughViewProps } from './PassthroughView'
export { PassthroughView as PassthroughViewHybrid } from './PassthroughView.nitro'
export { MediaPlayer } from './MediaPlayer.nitro'
export { VideoSurfaceView, type VideoSurfaceViewProps } from './VideoSurfaceView'
export { VideoSurfaceView as VideoSurfaceViewHybrid } from './VideoSurfaceView.nitro'
export { WebViewHost, type WebViewHostProps } from './WebViewHost'
export { WebViewHost as WebViewHostHybrid } from './WebViewHost.nitro'
export type { AccessibilityOptions } from './types/AccessibilityOptions'
export type { AccessibilityRole } from './types/AccessibilityRole'
export type { AlertButton } from './types/AlertButton'
export type { AlertButtonStyle } from './types/AlertButtonStyle'
export type { AlertOptions } from './types/AlertOptions'
export type { AutoCapitalize } from './types/AutoCapitalize'
export type { AutoComplete } from './types/AutoComplete'
export type { ContentOffset } from './types/ContentOffset'
export type { FileStat } from './types/FileStat'
export type { FileUploadOptions } from './types/FileUploadOptions'
export type { FileUploadProgress } from './types/FileUploadProgress'
export type { FileUploadResult } from './types/FileUploadResult'
export type { HapticImpactStyle } from './types/HapticImpactStyle'
export type { HapticNotificationType } from './types/HapticNotificationType'
export type { HeaderButton } from './types/HeaderButton'
export type { HeaderButtonSide } from './types/HeaderButtonSide'
export type { ImageDimensions } from './types/ImageDimensions'
export type { KeyboardDismissMode } from './types/KeyboardDismissMode'
export type { KeyboardType } from './types/KeyboardType'
export type { ManipulateImageOptions } from './types/ManipulateImageOptions'
export type { ManipulatedImageResult } from './types/ManipulatedImageResult'
export type { MediaPickerOptions } from './types/MediaPickerOptions'
export type { MediaPickerResult } from './types/MediaPickerResult'
export type { MediaPlayerState } from './types/MediaPlayerState'
export type { PickedMediaItem } from './types/PickedMediaItem'
export type { ReturnKeyType } from './types/ReturnKeyType'
export type { ScrollOptions } from './types/ScrollOptions'
export type { StatusBarStyle } from './types/StatusBarStyle'
export type { TextAlign } from './types/TextAlign'
export type { TextFormatAlign, TextFormatOptions, TextRunOptions } from './types/TextOptions'
export type { WebViewErrorEvent } from './types/WebViewErrorEvent'
export type { WebViewNavigationEvent } from './types/WebViewNavigationEvent'

/** The native object behind every function here. */
export const host = new Host()

// Accessibility

/** Replaces the view's accessibility state. Absent fields return to the platform default. */
export function setAccessibility(view: View, options: AccessibilityOptions): void {
  host.setAccessibility(view, options)
}

// Text styling & rich attributed runs

/**
 * Applies rich typography (letterSpacing, italic, underline, strikethrough, lineHeight, textAlign,
 * color, fontSize, fontWeight) and optional styled nested `runs` to a NitroUI Label.
 */
export function configureText(label: Label, options: TextFormatOptions): void {
  host.configureText(label, JSON.stringify(options))
}

/** Removes formatting applied by {@link configureText} and restores plain label attributes. */
export function clearTextFormatting(label: Label): void {
  host.clearTextFormatting(label)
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

export interface ScrollRefreshControlOptions {
  refreshing: boolean
  /** Tint color in 0xRRGGBBAA format. */
  tintColor?: number
  onRefresh: () => void
}

/** Attaches or updates native pull-to-refresh on a NitroUI ScrollView. */
export function setScrollRefreshControl(scroll: ScrollView, options: ScrollRefreshControlOptions): void {
  host.setScrollRefreshControl(scroll, options.refreshing, options.tintColor, options.onRefresh)
}

/** Removes the pull-to-refresh control from a NitroUI ScrollView. */
export function clearScrollRefreshControl(scroll: ScrollView): void {
  host.clearScrollRefreshControl(scroll)
}

// Navigation header buttons

/** Sets native left or right navigation bar buttons on the screen containing `anchorView`. */
export function setHeaderButtons(
  anchorView: View,
  side: HeaderButtonSide,
  buttons: readonly HeaderButton[],
  onPress: (buttonId: string) => void,
): void {
  host.setHeaderButtons(anchorView, side, JSON.stringify(buttons), onPress)
}

/** Clears native navigation bar buttons on the given side for the screen containing `anchorView`. */
export function clearHeaderButtons(anchorView: View, side: HeaderButtonSide): void {
  host.clearHeaderButtons(anchorView, side)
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

/**
 * Android: sets status bar icon appearance (`'light'` = white icons over dark surfaces like MediaViewer,
 * `'dark'` = dark icons over light surfaces, `'auto'` = follows current night mode).
 * On iOS, records the preference (UIKit derives status bar appearance from the view controller).
 */
export function setStatusBarStyle(style: StatusBarStyle): void {
  host.setStatusBarStyle(style)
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

// Media picker

export function pickMedia(options: MediaPickerOptions): Promise<MediaPickerResult> {
  return host.pickMedia(options)
}

// File system & uploads

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const BASE64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1)
  for (let i = 0; i < BASE64_ALPHABET.length; i++) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i
  }
  return table
})()

function encodeBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunks: string[] = []
  const len = bytes.length
  for (let i = 0; i < len; i += 3) {
    const a = bytes[i]!
    const b = i + 1 < len ? bytes[i + 1]! : 0
    const c = i + 2 < len ? bytes[i + 2]! : 0
    const triple = (a << 16) | (b << 8) | c
    chunks.push(
      BASE64_ALPHABET[(triple >> 18) & 63]! +
        BASE64_ALPHABET[(triple >> 12) & 63]! +
        (i + 1 < len ? BASE64_ALPHABET[(triple >> 6) & 63]! : '=') +
        (i + 2 < len ? BASE64_ALPHABET[triple & 63]! : '='),
    )
  }
  return chunks.join('')
}

function decodeBase64(base64: string): ArrayBuffer {
  const cleaned = base64.replace(/[\r\n\s=]/g, '')
  const out = new Uint8Array(Math.floor((cleaned.length * 3) / 4))
  let offset = 0
  for (let i = 0; i < cleaned.length; i += 4) {
    const a = BASE64_LOOKUP[cleaned.charCodeAt(i)] ?? 0
    const b = i + 1 < cleaned.length ? (BASE64_LOOKUP[cleaned.charCodeAt(i + 1)] ?? 0) : 0
    const c = i + 2 < cleaned.length ? (BASE64_LOOKUP[cleaned.charCodeAt(i + 2)] ?? 0) : 0
    const d = i + 3 < cleaned.length ? (BASE64_LOOKUP[cleaned.charCodeAt(i + 3)] ?? 0) : 0
    out[offset++] = (a << 2) | (b >> 4)
    if (i + 2 < cleaned.length) out[offset++] = ((b & 15) << 4) | (c >> 2)
    if (i + 3 < cleaned.length) out[offset++] = ((c & 3) << 6) | d
  }
  return out.buffer
}

export const FileSystem = {
  get cacheDirectory(): string {
    return host.getCacheDirectory()
  },
  get documentDirectory(): string {
    return host.getDocumentDirectory()
  },
  stat(uri: string): FileStat {
    return host.statFile(uri)
  },
  async readBytes(uri: string): Promise<ArrayBuffer> {
    return decodeBase64(await host.readFileBase64(uri))
  },
  async writeBytes(uri: string, data: ArrayBuffer): Promise<void> {
    await host.writeFileBase64(uri, encodeBase64(data))
  },
  delete(uri: string): void {
    host.deleteFile(uri)
  },
  upload(
    taskId: string,
    options: FileUploadOptions,
    onProgress?: (progress: FileUploadProgress) => void,
  ): Promise<FileUploadResult> {
    return host.uploadFile(taskId, options, onProgress)
  },
  cancelUpload(taskId: string): void {
    host.cancelUpload(taskId)
  },
}

// Image processing & video thumbnails

export const MediaProcessing = {
  probeImageDimensions(uri: string): Promise<ImageDimensions> {
    return host.probeImageDimensions(uri)
  },
  manipulateImage(options: ManipulateImageOptions): Promise<ManipulatedImageResult> {
    return host.manipulateImage(options)
  },
  extractVideoThumbnail(uri: string, timeSeconds: number): Promise<ManipulatedImageResult> {
    return host.extractVideoThumbnail(uri, timeSeconds)
  },
}

// Native crash handler

export interface PendingCrashReport {
  platform: 'ios' | 'android'
  name: string
  reason: string
  stack: string
  timestamp: number
}

export function installCrashHandler(): void {
  host.installCrashHandler()
}

export function getPendingCrashReport(): string | undefined {
  return host.getPendingCrashReport()
}

export function clearPendingCrashReport(): void {
  host.clearPendingCrashReport()
}

export const CrashHandler = {
  install(): void {
    host.installCrashHandler()
  },
  getPendingReport(): string | undefined {
    return host.getPendingCrashReport()
  },
  clearPendingReport(): void {
    host.clearPendingCrashReport()
  },
}

// Localization

/** Returns the user's ordered BCP-47 preferred device locale tags (e.g. `['en-US', 'es-MX']`). */
export function getPreferredLocales(): string[] {
  return host.getPreferredLocales()
}
