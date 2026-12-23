/** React Native's non-visual APIs, on NitroUI and its modules. */
import { useSyncExternalStore } from 'react'
import { Appearance as HostAppearance, Keyboard as HostKeyboard, useColorScheme as useHostColorScheme } from 'nitro-ui-renderer'
import { Platform as HostPlatform } from 'nitro-ui-core'
import { Linking as HostLinking } from 'nitro-links'
import { AppEvents } from '@mrmeg/nitro-host'
import { flattenStyle } from './style'
import { getKeyboardInset, getWindowMetrics, subscribeKeyboard, subscribeWindow, subscribeWindowAttached } from './window'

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

type ColorScheme = 'light' | 'dark'
type ColorSchemeListener = (preferences: { colorScheme: ColorScheme }) => void

/**
 * On iOS NitroUI cannot give the scheme until the app's first window exists, and a window that
 * opens dark reports no change. A module that asks while the bundle loads (a theme store does) is
 * answered light. That answer is kept here, and when a window is attached the scheme is read
 * again and the change listeners are told if the answer was wrong.
 */
const schemeListeners = new Set<ColorSchemeListener>()
let hostSchemeSubscription: Subscription | undefined
/** What `getColorScheme` answered while NitroUI could not, until it is known to be right or is put right. */
let assumedScheme: ColorScheme | undefined
/**
 * The scheme the listeners go by: the last change they were told, or what an attached window was
 * found to have. Set only while `hostSchemeSubscription` reports changes, or it would go stale.
 */
let toldScheme: ColorScheme | undefined

function hostColorScheme(): ColorScheme | undefined {
  try {
    return HostAppearance.getColorScheme()
  } catch {
    return undefined
  }
}

function tellColorScheme(scheme: ColorScheme): void {
  assumedScheme = undefined
  if (hostSchemeSubscription !== undefined) toldScheme = scheme
  // A copy, so one added on the way waits for the next change; one removed on the way is not told.
  for (const listener of [...schemeListeners]) {
    if (schemeListeners.has(listener)) listener({ colorScheme: scheme })
  }
}

/** A change NitroUI reports. One the listeners were already told here is not told again. */
function hostColorSchemeChanged(scheme: ColorScheme): void {
  if (scheme === toldScheme) assumedScheme = undefined
  else tellColorScheme(scheme)
}

/**
 * Reads the scheme again and tells the listeners if it is not the one they go by: an answer given
 * before NitroUI knew was wrong, or the phone switched while no window was attached to report it.
 * False when NitroUI cannot answer yet.
 */
function settleColorScheme(): boolean {
  if (assumedScheme === undefined && hostSchemeSubscription === undefined) return true
  const scheme = hostColorScheme()
  if (scheme === undefined) return false
  const expected = assumedScheme ?? toldScheme
  if (expected !== undefined && scheme !== expected) {
    tellColorScheme(scheme)
  } else {
    assumedScheme = undefined
    if (hostSchemeSubscription !== undefined) toldScheme = scheme
  }
  return true
}

subscribeWindowAttached(() => {
  // NitroUI shows the window after the callback that attached it returns. If it cannot answer
  // until the window is on screen, the scheme is still unknown here: ask once more on the next turn.
  if (!settleColorScheme()) setTimeout(settleColorScheme, 0)
})

export const Appearance = {
  /**
   * NitroUI's answer. On iOS it has none until the first window exists: a module that asks while
   * loading gets the last scheme a change reported, or light, and a change listener is told the
   * real one once a window is attached.
   */
  getColorScheme: (): ColorScheme => {
    const scheme = hostColorScheme()
    if (scheme !== undefined) return scheme
    assumedScheme = toldScheme ?? 'light'
    return assumedScheme
  },
  setColorScheme(scheme: 'light' | 'dark' | null | undefined | 'unspecified') {
    HostAppearance.setColorScheme(scheme === 'light' || scheme === 'dark' ? scheme : 'auto')
  },
  addChangeListener(listener: ColorSchemeListener): Subscription {
    // Its own entry, so the same function added twice is told twice and removed one at a time.
    const entry: ColorSchemeListener = preferences => listener(preferences)
    schemeListeners.add(entry)
    // One listener on NitroUI for all of them, kept for the app's life so no change is missed.
    hostSchemeSubscription ??= HostAppearance.addOnColorSchemeChangedListener(hostColorSchemeChanged)
    return { remove: () => void schemeListeners.delete(entry) }
  },
}

/**
 * NitroUI's hook, which reads the scheme during a render. React renders after the window is on
 * screen, so it never asks too early and needs none of the above.
 */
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
