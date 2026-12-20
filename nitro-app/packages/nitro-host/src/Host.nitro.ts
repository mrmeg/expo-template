import { Android, iOS, type HybridObject } from 'nitro-core'
import type { Label, ScrollView, TextInput, View } from 'nitro-ui-renderer/hybrids'
import type { AccessibilityOptions } from './types/AccessibilityOptions'
import type { AlertOptions } from './types/AlertOptions'
import type { ContentOffset } from './types/ContentOffset'
import type { FileStat } from './types/FileStat'
import type { FileUploadOptions } from './types/FileUploadOptions'
import type { FileUploadProgress } from './types/FileUploadProgress'
import type { FileUploadResult } from './types/FileUploadResult'
import type { HapticImpactStyle } from './types/HapticImpactStyle'
import type { HapticNotificationType } from './types/HapticNotificationType'
import type { HeaderButtonSide } from './types/HeaderButtonSide'
import type { ImageDimensions } from './types/ImageDimensions'
import type { KeyboardDismissMode } from './types/KeyboardDismissMode'
import type { ManipulateImageOptions } from './types/ManipulateImageOptions'
import type { ManipulatedImageResult } from './types/ManipulatedImageResult'
import type { MediaPickerOptions } from './types/MediaPickerOptions'
import type { MediaPickerResult } from './types/MediaPickerResult'
import type { StatusBarStyle } from './types/StatusBarStyle'
import type { TextInputOptions } from './types/TextInputOptions'

export * from '#nitro/Host'

/** Native features NitroUI 0.6.1 leaves out. Calls run on the UI thread. */
@iOS({ language: 'swift', implementation: { className: 'HybridHost' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridHost' } })
export declare class Host extends HybridObject {
  public constructor()

  // Accessibility
  setAccessibility(view: View, options: AccessibilityOptions): void

  // Text styling & rich attributed runs
  configureText(label: Label, optionsJson: string): void
  clearTextFormatting(label: Label): void

  // Text input
  configureTextInput(input: TextInput, options: TextInputOptions): void
  /** Copies the font and size a configured, updated Label resolved onto the input. */
  setTextInputFont(input: TextInput, font: Label): void
  /** Replaces the return-key callback. Undefined removes it. */
  setOnSubmitEditing(input: TextInput, callback: ((text: string) => void) | undefined): void

  // Scroll view
  scrollTo(scroll: ScrollView, x: number, y: number, animated: boolean): void
  getContentOffset(scroll: ScrollView): ContentOffset
  /**
   * Only the arguments given change. Separate arguments rather than a ScrollOptions struct: this nitro-core
   * nightly corrupted the ScrollView argument on iOS when it shared a call with a struct of only Bool and enum
   * fields.
   */
  configureScroll(
    scroll: ScrollView,
    scrollEnabled: boolean | undefined,
    bounces: boolean | undefined,
    alwaysBounceVertical: boolean | undefined,
    alwaysBounceHorizontal: boolean | undefined,
    keyboardDismissMode: KeyboardDismissMode | undefined,
    pagingEnabled: boolean | undefined,
  ): void
  /** iOS 26+: hides UIKit's top and bottom scroll-edge effects. A no-op on Android and older iOS. */
  setScrollEdgeEffectsHidden(scroll: ScrollView, top: boolean, bottom: boolean): void
  /** Attaches or updates native pull-to-refresh on a NitroUI ScrollView. */
  setScrollRefreshControl(
    scroll: ScrollView,
    refreshing: boolean,
    tintColor: number | undefined,
    onRefresh: () => void,
  ): void
  clearScrollRefreshControl(scroll: ScrollView): void

  // Navigation header buttons
  setHeaderButtons(
    anchorView: View,
    side: HeaderButtonSide,
    buttonsJson: string,
    onPress: (buttonId: string) => void,
  ): void
  clearHeaderButtons(anchorView: View, side: HeaderButtonSide): void

  // Haptics
  impact(style: HapticImpactStyle): void
  notification(type: HapticNotificationType): void
  selection(): void

  // Clipboard
  getClipboardString(): Promise<string>
  setClipboardString(text: string): void

  // Secure store
  getSecureItem(key: string): Promise<string | undefined>
  setSecureItem(key: string, value: string): Promise<void>
  removeSecureItem(key: string): Promise<void>

  // Chrome
  setTintColor(color: number | undefined): void
  /**
   * Android: the bottom navigation bar's background, the pill behind its selected item and the color of its
   * unselected items, each as 0xRRGGBBAA. Undefined leaves that one to the bar. A no-op on iOS, whose bar is system glass.
   */
  setTabBarColors(background: number | undefined, indicator: number | undefined, unselected: number | undefined): void
  /**
   * Android: controls status bar icon appearance (`'light'` = white icons over dark surfaces,
   * `'dark'` = dark icons over light surfaces, `'auto'` = follows current night mode).
   * On iOS, stores the preference (UIKit derives status bar appearance from the view controller).
   */
  setStatusBarStyle(style: StatusBarStyle): void

  // Alert
  showAlert(options: AlertOptions): Promise<number>

  // App events
  /** `active`, `inactive` or `background`. */
  getAppState(): string
  /** Called with each new state. Undefined removes the callback. */
  setOnAppStateChange(callback: ((state: string) => void) | undefined): void
  /** The URL that started the app, when a link did. */
  getInitialURL(): string | undefined
  /** Called with each URL that opens the app while it runs. Undefined removes the callback. */
  setOnOpenURL(callback: ((url: string) => void) | undefined): void

  /** Testing: a JSON description of the native view's accessibility, text input and scroll settings. */
  describeView(view: View): string

  // Media picker
  pickMedia(options: MediaPickerOptions): Promise<MediaPickerResult>

  // File system
  getCacheDirectory(): string
  getDocumentDirectory(): string
  statFile(uri: string): FileStat
  /**
   * Uses base64 strings across the bridge rather than `ArrayBuffer` because this module links
   * `NitroUIRenderer`, whose generated `NitroUIRenderer-Swift.h` already emits `TypeMetadataTrait<ArrayBuffer>`.
   * Disk uploads, image processing and video playback stay native by file URI.
   */
  readFileBase64(uri: string): Promise<string>
  writeFileBase64(uri: string, base64: string): Promise<void>
  deleteFile(uri: string): void

  // Streaming file upload with progress and cancellation
  uploadFile(
    taskId: string,
    options: FileUploadOptions,
    onProgress: ((progress: FileUploadProgress) => void) | undefined,
  ): Promise<FileUploadResult>
  cancelUpload(taskId: string): void

  // Image manipulation and video thumbnails
  probeImageDimensions(uri: string): Promise<ImageDimensions>
  manipulateImage(options: ManipulateImageOptions): Promise<ManipulatedImageResult>
  extractVideoThumbnail(uri: string, timeSeconds: number): Promise<ManipulatedImageResult>

  // Native crash handler
  installCrashHandler(): void
  getPendingCrashReport(): string | undefined
  clearPendingCrashReport(): void

  // Localization
  getPreferredLocales(): string[]
}
