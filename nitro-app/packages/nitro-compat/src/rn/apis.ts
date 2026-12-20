/** React Native's non-visual APIs, on NitroUI and its modules. */
import { useSyncExternalStore } from 'react'
import { Appearance as HostAppearance, Keyboard as HostKeyboard, useColorScheme as useHostColorScheme } from 'nitro-ui-renderer'
import { Platform as HostPlatform } from 'nitro-ui-core'
import { Linking as HostLinking } from 'nitro-links'
import { AppEvents } from '@mrmeg/nitro-host'
import { flattenStyle } from './style'
import { getKeyboardInset, getWindowMetrics, subscribeKeyboard, subscribeWindow } from './window'

type Subscription = { remove(): void }

const OS = HostPlatform.OS as 'ios' | 'android'

export const Platform = {
  /** Typed as React Native types it, so the template's `Platform.OS === "web"` branches compile. Here it is `ios` or `android`. */
  OS: OS as 'ios' | 'android' | 'web' | 'macos' | 'windows',
  /** The OS major version is not reported by NitroUI; these are the template's minimums. */
  Version: OS === 'ios' ? '26.0' : 36,
  isPad: false,
  isTV: false,
  isTesting: false,
  constants: { reactNativeVersion: { major: 0, minor: 0, patch: 0 } },
  select<Value>(spec: { ios?: Value; android?: Value; native?: Value; default?: Value; web?: Value }): Value | undefined {
    if (OS in spec) return spec[OS]
    if ('native' in spec) return spec.native
    return spec.default
  },
}

const absoluteFill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const

export const StyleSheet = {
  create<Styles extends Record<string, unknown>>(styles: Styles): Styles {
    return styles
  },
  flatten: flattenStyle as <Style>(style: unknown) => Style,
  compose(a: unknown, b: unknown): unknown {
    if (a == null) return b
    if (b == null) return a
    return [a, b]
  },
  get hairlineWidth(): number {
    const scale = getWindowMetrics().scale
    return Math.round(scale * 0.4) / scale || 1 / scale
  },
  absoluteFill: absoluteFill,
  absoluteFillObject: absoluteFill,
  setStyleAttributePreprocessor() {},
}

export const PixelRatio = {
  get: () => getWindowMetrics().scale,
  getFontScale: () => getWindowMetrics().fontScale,
  getPixelSizeForLayoutSize: (size: number) => Math.round(size * getWindowMetrics().scale),
  roundToNearestPixel: (size: number) => {
    const scale = getWindowMetrics().scale
    return Math.round(size * scale) / scale
  },
}

export const Dimensions = {
  get(_dimension: 'window' | 'screen') {
    return getWindowMetrics()
  },
  addEventListener(_type: 'change', handler: (event: { window: unknown; screen: unknown }) => void): Subscription {
    const remove = subscribeWindow(() => {
      const metrics = getWindowMetrics()
      handler({ window: metrics, screen: metrics })
    })
    return { remove: remove }
  },
  set() {},
}

export function useWindowDimensions() {
  return useSyncExternalStore(subscribeWindow, getWindowMetrics)
}

export const Appearance = {
  /** NitroUI knows the scheme once the first window exists; a module that asks while loading gets light. */
  getColorScheme: (): 'light' | 'dark' => {
    try {
      return HostAppearance.getColorScheme()
    } catch {
      return 'light'
    }
  },
  setColorScheme(scheme: 'light' | 'dark' | null | undefined | 'unspecified') {
    HostAppearance.setColorScheme(scheme === 'light' || scheme === 'dark' ? scheme : 'auto')
  },
  addChangeListener(listener: (preferences: { colorScheme: 'light' | 'dark' }) => void): Subscription {
    const subscription = HostAppearance.addOnColorSchemeChangedListener(colorScheme => listener({ colorScheme: colorScheme }))
    return { remove: () => subscription.remove() }
  },
}

export const useColorScheme = useHostColorScheme

/** NitroUI reports no accessibility settings, so every query answers "off". */
export const AccessibilityInfo = {
  isScreenReaderEnabled: async () => false,
  isReduceMotionEnabled: async () => false,
  isReduceTransparencyEnabled: async () => false,
  isBoldTextEnabled: async () => false,
  isGrayscaleEnabled: async () => false,
  isInvertColorsEnabled: async () => false,
  prefersCrossFadeTransitions: async () => false,
  isHighTextContrastEnabled: async () => false,
  isDarkerSystemColorsEnabled: async () => false,
  addEventListener(_event: string, _handler: (value: boolean) => void): Subscription {
    return { remove() {} }
  },
  announceForAccessibility(_message: string) {},
  announceForAccessibilityWithOptions(_message: string, _options: unknown) {},
  setAccessibilityFocus(_target: unknown) {},
  sendAccessibilityEvent(_target: unknown, _event: string) {},
}

/**
 * NitroUI 0.6.1 opens URLs and nothing else. It cannot ask whether a URL can be opened (its main
 * branch can), so every URL reads as openable. It delivers no incoming link on any branch: the
 * app's native module does (`AppEvents`), from the scene delegate and the Activity's intents.
 */
export const Linking = {
  openURL: (url: string) => HostLinking.openURL(url),
  canOpenURL: async (_url: string) => true,
  openSettings: () => HostLinking.openURL('app-settings:'),
  getInitialURL: async (): Promise<string | null> => AppEvents.getInitialURL() ?? null,
  addEventListener(_type: 'url', handler: (event: { url: string }) => void): Subscription {
    return { remove: AppEvents.addURLListener(url => handler({ url: url })) }
  },
  sendIntent: async () => {},
}

type KeyboardEventName = 'keyboardWillShow' | 'keyboardDidShow' | 'keyboardWillHide' | 'keyboardDidHide' | 'keyboardWillChangeFrame' | 'keyboardDidChangeFrame'

export const Keyboard = {
  dismiss() {
    void HostKeyboard.dismiss()
  },
  isVisible: () => getKeyboardInset() > 0,
  metrics() {
    const inset = getKeyboardInset()
    if (inset <= 0) return undefined
    const window = getWindowMetrics()
    return { screenX: 0, screenY: window.height - inset, width: window.width, height: inset }
  },
  addListener(name: KeyboardEventName, handler: (event: { endCoordinates: { screenX: number; screenY: number; width: number; height: number }; duration: number }) => void): Subscription {
    let shown = getKeyboardInset() > 0
    const remove = subscribeKeyboard(inset => {
      const window = getWindowMetrics()
      const event = { endCoordinates: { screenX: 0, screenY: window.height - inset, width: window.width, height: inset }, duration: 250 }
      const visible = inset > 0
      if (name === 'keyboardWillChangeFrame' || name === 'keyboardDidChangeFrame') handler(event)
      else if (visible !== shown) {
        if (visible && (name === 'keyboardWillShow' || name === 'keyboardDidShow')) handler(event)
        if (!visible && (name === 'keyboardWillHide' || name === 'keyboardDidHide')) handler(event)
      }
      shown = visible
    })
    return { remove: remove }
  },
  removeAllListeners() {},
  scheduleLayoutAnimation() {},
}

export const I18nManager = {
  isRTL: false,
  doLeftAndRightSwapInRTL: true,
  allowRTL(_allow: boolean) {},
  forceRTL(_force: boolean) {},
  swapLeftAndRightInRTL(_swap: boolean) {},
  getConstants: () => ({ isRTL: false, doLeftAndRightSwapInRTL: true }),
}

const backHandlers: (() => boolean | null | undefined)[] = []
const backWatchers = new Set<() => void>()

function backHandlersChanged(): void {
  for (const watcher of [...backWatchers]) watcher()
}

export const BackHandler = {
  addEventListener(_event: 'hardwareBackPress', handler: () => boolean | null | undefined): Subscription {
    backHandlers.push(handler)
    backHandlersChanged()
    return {
      remove() {
        const index = backHandlers.lastIndexOf(handler)
        if (index < 0) return
        backHandlers.splice(index, 1)
        backHandlersChanged()
      },
    }
  },
  exitApp() {},
}

/**
 * Whether anything listens for Android Back, for `useSyncExternalStore`. The app shell takes Back
 * from the focused screen only while something does, so the system's own back (and its predictive
 * animation) stays in charge the rest of the time.
 */
export function hasBackHandlers(): boolean {
  return backHandlers.length > 0
}

export function subscribeBackHandlers(watcher: () => void): () => void {
  backWatchers.add(watcher)
  return () => {
    backWatchers.delete(watcher)
  }
}

/** Runs the newest back handler first, as React Native does. True when one handled the press. */
export function runBackHandlers(): boolean {
  for (let index = backHandlers.length - 1; index >= 0; index--) {
    if ((backHandlers[index] as () => boolean | null | undefined)() === true) return true
  }
  return false
}

/**
 * NitroUI 0.6.1 reports no app state (its main branch does), so the app's native module does.
 * Only `change` is delivered: Android's `focus` and `blur` and iOS's `memoryWarning` are not.
 */
export const AppState = {
  get currentState(): 'active' | 'background' | 'inactive' {
    return AppEvents.state
  },
  isAvailable: true,
  addEventListener(type: 'change' | 'focus' | 'blur' | 'memoryWarning', handler: (state: 'active' | 'background' | 'inactive') => void): Subscription {
    if (type !== 'change') return { remove() {} }
    return { remove: AppEvents.addStateListener(handler) }
  },
}

export function findNodeHandle<Target>(target: Target): Target {
  return target
}

export const InteractionManager = {
  runAfterInteractions(task?: (() => void) | { gen: () => void }) {
    const timer = setTimeout(() => {
      if (typeof task === 'function') task()
    }, 0)
    return { then: (resolve: () => void) => Promise.resolve().then(resolve), done() {}, cancel: () => clearTimeout(timer) }
  },
  createInteractionHandle: () => 0,
  clearInteractionHandle(_handle: number) {},
}

export const LayoutAnimation = {
  configureNext() {},
  easeInEaseOut() {},
  linear() {},
  spring() {},
  create: () => ({}),
  Types: {},
  Properties: {},
  Presets: { easeInEaseOut: {}, linear: {}, spring: {} },
}

export const UIManager = {
  setLayoutAnimationEnabledExperimental(_enabled: boolean) {},
  getViewManagerConfig: () => null,
  hasViewManagerConfig: () => false,
}

export const NativeModules: Record<string, unknown> = {}

export const DeviceEventEmitter = {
  addListener(_event: string, _handler: (...args: unknown[]) => void): Subscription {
    return { remove() {} }
  },
  emit() {},
  removeAllListeners() {},
}

export class NativeEventEmitter {
  addListener(_event: string, _handler: (...args: unknown[]) => void): Subscription {
    return { remove() {} }
  }

  removeAllListeners() {}

  emit() {}
}

export const Vibration = { vibrate() {}, cancel() {} }

export const Share = {
  share: async (_content: { message?: string; url?: string; title?: string }) => ({ action: 'dismissedAction' as const }),
  sharedAction: 'sharedAction' as const,
  dismissedAction: 'dismissedAction' as const,
}

export function processColor(color: unknown): unknown {
  return color
}

export const TurboModuleRegistry = { get: () => null, getEnforcing: () => null }
export function requireNativeComponent(name: string): never {
  throw new Error(`Native component ${name} does not exist on NitroUI.`)
}
