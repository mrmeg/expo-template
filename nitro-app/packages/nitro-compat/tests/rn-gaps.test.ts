/**
 * Unit tests for Wave 1 native RN / Expo shim gap closures:
 * - Rich styled Text (`letterSpacing`, `italic`, `underline`, `line-through`) & nested `<Text>` runs
 * - Virtualized `FlatList` & `SectionList` data-source mapping, viewability & sticky section headers
 * - `ScrollView` `<RefreshControl>` prop extraction & `stickyHeaderIndices` offset math
 * - `expo-router` `headerRight`/`headerLeft` element extraction & `replace` palette guard
 * - `expo-router` calls made before the first screen is up, on React Navigation's own stack router
 * - `react-native-webview` source resolution, event wrapping & ref methods
 * - `expo-localization` ordered multi-locale parsing & graceful fallback
 * - `StatusBar` style mapping & stacking, and `TextInput` multiline layout
 */
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import * as React from 'react'
import { createContext, createElement, Fragment, useRef, type ReactNode } from 'react'
import * as ReactJsxDevRuntime from 'react/jsx-dev-runtime'
import * as ReactJsxRuntime from 'react/jsx-runtime'
import * as ReactNavigationCore from '@react-navigation/core'

// Resolve `react-reconciler` from nitro-app's own `nitro-ui-renderer` so it shares the exact
// `react@19.3.0` instance as `nitro-app` (same pattern as `tests/reanimated.test.ts`).
const appRequire = createRequire(import.meta.url)
const Reconciler = appRequire(
  appRequire.resolve('react-reconciler', { paths: [appRequire.resolve('nitro-ui-renderer')] }),
) as typeof import('react-reconciler')

const APP_ROOT = resolve(import.meta.dir, '..', 'src')

const unsupportedNotes: Array<{ name: string; detail?: string }> = []
let preferredLocalesResult: string[] = ['en-US']
let preferredLocalesShouldThrow = false
/** The app's foreground state, as the host mock reports it. */
let appState: 'active' | 'inactive' | 'background' = 'active'
const appStateListeners = new Set<(state: string) => void>()
function setAppState(next: 'active' | 'inactive' | 'background') {
  appState = next
  for (const listener of [...appStateListeners]) listener(next)
}
let initialURL: string | undefined
const urlListeners = new Set<(url: string) => void>()
/** A link the system hands the app while it runs. */
function sendLink(url: string) {
  for (const listener of [...urlListeners]) listener(url)
}
const statusBarCalls: string[] = []
/** The kit's palette, as the theme store mock keeps it, and how many listen to that store now. */
let themeColors: Record<string, unknown> = {}
let themeListeners = 0
const webViewInvocations: string[] = []
let lastWebViewProps: Record<string, unknown> | undefined

function parseHexRgba(color: unknown): number {
  if (typeof color === 'number') return color
  if (typeof color !== 'string') throw new Error('not a color')
  const trimmed = color.trim().toLowerCase()
  const named: Record<string, number> = {
    red: 0xff0000ff,
    blue: 0x0000ffff,
    green: 0x008000ff,
    white: 0xffffffff,
    black: 0x000000ff,
  }
  if (named[trimmed] !== undefined) return named[trimmed]!
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1)
    if (hex.length === 3) hex = hex[0]! + hex[0]! + hex[1]! + hex[1]! + hex[2]! + hex[2]! + 'ff'
    else if (hex.length === 6) hex += 'ff'
    if (hex.length === 8) return Number.parseInt(hex, 16) >>> 0
  }
  throw new Error(`unparsed color: ${color}`)
}

const ViewControllerContext = createContext<{ view: unknown } | undefined>(undefined)

function stubHost(name: string) {
  return function StubHost(props: Record<string, unknown>) {
    return createElement(name, props, props.children as ReactNode)
  }
}

const mockNativeWebViewInstance = {
  getFrame: () => ({ x: 0, y: 0, width: 320, height: 480 }),
  injectJavaScript(script: string) {
    webViewInvocations.push(`inject:${script}`)
  },
  goBack() {
    webViewInvocations.push('goBack')
  },
  goForward() {
    webViewInvocations.push('goForward')
  },
  reload() {
    webViewInvocations.push('reload')
  },
}

const REGISTRY_KEY = '__rnGapsTestModules__'
const MOCK_MODULES: Record<string, Record<string, unknown>> = {
  react: { ...React, default: React },
  'react/jsx-runtime': { ...ReactJsxRuntime },
  'react/jsx-dev-runtime': { ...ReactJsxDevRuntime },
  '@react-navigation/core': { ...ReactNavigationCore },
  'virtual:dev-sink': { default: '' },
  'nitro-ui-core': { Platform: { OS: 'ios' } },
  'nitro-links': {
    Linking: {
      openURL: async () => {},
      canOpenURL: async () => true,
    },
  },
  'nitro-ui-renderer/hybrids': {
    ImageLoader: class MockImageLoader {},
    Application: {},
  },
  'nitro-ui-renderer': {
    View: stubHost('HostView'),
    Text: stubHost('HostText'),
    Image: stubHost('HostImage'),
    TextInput: stubHost('HostTextInput'),
    ScrollView: stubHost('HostScrollView'),
    ScrollViewContent: stubHost('HostScrollViewContent'),
    List: stubHost('HostList'),
    ListDataSource: class MockListDataSource {
      replaceData() {}
      release() {}
    },
    Keyboard: { dismiss: async () => {} },
    Appearance: { getColorScheme: () => 'light', setColorScheme() {} },
    useColorScheme: () => 'light',
    AnimationCurve: { Linear: 0, EaseInOut: 1 },
    GestureRecognizerState: { Began: 1, Changed: 2, Ended: 3, Cancelled: 4, Failed: 5 },
    PanGestureRecognizer: class MockPan {
      isEnabled = true
    },
    TapGestureRecognizer: class MockTap {},
    LongPressGestureRecognizer: class MockLongPress {},
    ViewControllerContext,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    processColor: parseHexRgba,
    getViewLayoutNode: () => ({}),
    viewPropsSetters: { style() {}, layout() {} },
    viewRegistry: { propSetters: {} },
  },
  '@mrmeg/expo-ui/state/themeStore': {
    useThemeStore: {
      getState: () => ({
        colorOverrides: themeColors,
        shapeOverrides: {},
        treatmentOverrides: {},
        fontOverrides: {},
        setColors() {},
        setShape() {},
        setTreatments() {},
        setFonts() {},
      }),
      subscribe() {
        themeListeners += 1
        return () => {
          themeListeners -= 1
        }
      },
    },
  },
  '@mrmeg/nitro-host': {
    getPreferredLocales() {
      if (preferredLocalesShouldThrow) throw new Error('native unavailable')
      return preferredLocalesResult
    },
    setStatusBarStyle(style: string) {
      statusBarCalls.push(style)
    },
    configureText() {},
    clearTextFormatting() {},
    configureTextInput() {},
    setOnSubmitEditing() {},
    scrollTo() {},
    configureScroll() {},
    setScrollEdgeEffectsHidden() {},
    setScrollRefreshControl() {},
    clearScrollRefreshControl() {},
    setHeaderButtons() {},
    clearHeaderButtons() {},
    setAccessibility() {},
    FileSystem: {},
    MediaProcessing: {},
    AppEvents: {
      get state() {
        return appState
      },
      addStateListener(listener: (state: string) => void) {
        appStateListeners.add(listener)
        return () => {
          appStateListeners.delete(listener)
        }
      },
      getInitialURL: () => initialURL,
      addURLListener(listener: (url: string) => void) {
        urlListeners.add(listener)
        return () => {
          urlListeners.delete(listener)
        }
      },
    },
    PassthroughView: stubHost('PassthroughView'),
    WebViewHost(props: Record<string, unknown>) {
      lastWebViewProps = props
      return createElement('HostWebViewHost', props)
    },
  },
  'rn-gaps-unsupported': {
    noteUnsupported(name: string, detail?: string) {
      unsupportedNotes.push({ name, detail })
    },
  },
}

;(globalThis as Record<string, unknown>)[REGISTRY_KEY] = MOCK_MODULES

function resolveAppSourceFile(base: string): string | undefined {
  if (existsSync(base) && statSync(base).isFile()) return base
  for (const ext of ['.tsx', '.ts', '.jsx', '.js']) {
    if (existsSync(base + ext)) return base + ext
  }
  if (existsSync(base) && statSync(base).isDirectory()) {
    for (const ext of ['.tsx', '.ts', '.jsx', '.js']) {
      const idx = join(base, `index${ext}`)
      if (existsSync(idx)) return idx
    }
  }
  return undefined
}

function generateMockModuleSource(id: string): string {
  const mod = MOCK_MODULES[id]!
  const lines = [`const __m = globalThis[${JSON.stringify(REGISTRY_KEY)}][${JSON.stringify(id)}];`]
  for (const key of Object.keys(mod)) {
    if (key === 'default') lines.push('export default __m.default;')
    else lines.push(`export const ${key} = __m[${JSON.stringify(key)}];`)
  }
  return lines.join('\n')
}

// Compile the real `rn/*` and `shims/*` modules in memory with `Bun.build` so they never collide
// with `mock.module` entries registered by sibling test files in the same `bun test` process.
const LOADED_KEY = '__rnGapsTestLoaded__'
const ENTRY_SOURCE = `
  import * as styleMod from ${JSON.stringify(join(APP_ROOT, 'rn/style.ts'))};
  import * as textMod from ${JSON.stringify(join(APP_ROOT, 'rn/Text.tsx'))};
  import * as scrollMod from ${JSON.stringify(join(APP_ROOT, 'rn/ScrollView.tsx'))};
  import * as listsMod from ${JSON.stringify(join(APP_ROOT, 'rn/lists.tsx'))};
  import * as inputMod from ${JSON.stringify(join(APP_ROOT, 'rn/TextInput.tsx'))};
  import * as miscMod from ${JSON.stringify(join(APP_ROOT, 'rn/misc.tsx'))};
  import * as apisMod from ${JSON.stringify(join(APP_ROOT, 'rn/apis.ts'))};
  import * as routerMod from ${JSON.stringify(join(APP_ROOT, 'shims/expo-router/index.tsx'))};
  import * as locMod from ${JSON.stringify(join(APP_ROOT, 'shims/expo-localization.ts'))};
  import * as webViewMod from ${JSON.stringify(join(APP_ROOT, 'shims/react-native-webview.tsx'))};
  globalThis[${JSON.stringify(LOADED_KEY)}] = {
    styleMod, textMod, scrollMod, listsMod, inputMod, miscMod, apisMod, routerMod, locMod, webViewMod,
  };
`

const buildResult = await Bun.build({
  entrypoints: [join(import.meta.dir, '__rn_gaps_virtual_entry.ts')],
  target: 'bun',
  format: 'iife',
  plugins: [
    {
      name: 'rn-gaps-hermetic',
      setup(build) {
        build.onResolve({ filter: /__rn_gaps_virtual_entry\.ts$/ }, args => ({
          path: args.path,
          namespace: 'rn-gaps-entry',
        }))
        build.onLoad({ filter: /.*/, namespace: 'rn-gaps-entry' }, () => ({
          contents: ENTRY_SOURCE,
          loader: 'ts',
        }))
        build.onResolve({ filter: /.*/ }, args => {
          if (args.path in MOCK_MODULES) {
            return { path: args.path, namespace: 'rn-gaps-mock' }
          }
          if (args.path.includes('node_modules/nitro-ui-renderer/') || args.path.startsWith('nitro-ui-renderer-internal/')) {
            return { path: 'nitro-ui-renderer', namespace: 'rn-gaps-mock' }
          }
          if (args.path.startsWith('~/')) {
            const file = resolveAppSourceFile(join(APP_ROOT, args.path.slice(2)))
            if (file === join(APP_ROOT, 'rn/unsupported.ts')) {
              return { path: 'rn-gaps-unsupported', namespace: 'rn-gaps-mock' }
            }
            if (file !== undefined) return { path: file }
          }
          if (args.path.startsWith('.') && args.importer.startsWith(APP_ROOT)) {
            const file = resolveAppSourceFile(resolve(dirname(args.importer), args.path))
            if (file === join(APP_ROOT, 'rn/unsupported.ts')) {
              return { path: 'rn-gaps-unsupported', namespace: 'rn-gaps-mock' }
            }
          }
          return undefined
        })
        build.onLoad({ filter: /.*/, namespace: 'rn-gaps-mock' }, args => ({
          contents: generateMockModuleSource(args.path),
          loader: 'js',
        }))
      },
    },
  ],
})

if (!buildResult.success) {
  throw new Error(`Failed to bundle rn-gaps modules: ${buildResult.logs.map(l => l.message).join('\n')}`)
}

const bundledJs = await buildResult.outputs[0]!.text()
new Function(bundledJs)()
const loaded = (globalThis as Record<string, unknown>)[LOADED_KEY] as {
  styleMod: typeof import('../src/rn/style')
  textMod: typeof import('../src/rn/Text')
  scrollMod: typeof import('../src/rn/ScrollView')
  listsMod: typeof import('../src/rn/lists')
  inputMod: typeof import('../src/rn/TextInput')
  miscMod: typeof import('../src/rn/misc')
  apisMod: typeof import('../src/rn/apis')
  routerMod: typeof import('../src/shims/expo-router/index')
  locMod: typeof import('../src/shims/expo-localization')
  webViewMod: typeof import('../src/shims/react-native-webview')
}

const { hostStyle } = loaded.styleMod
const { buildTextFormatOptions, extractTextRuns, Text } = loaded.textMod
const { computeStickyOffsets, extractRefreshControl, RefreshControl } = loaded.scrollMod
const {
  buildFlatListItems,
  buildSectionListItems,
  computeViewableIndices,
  diffViewableIndices,
  estimateContentLength,
  extractListContentBox,
  findActiveStickySection,
  shouldCallOnEndReached,
  shouldCallOnLastRow,
} = loaded.listsMod
const { multilineLayout } = loaded.inputMod
const { mapStatusBarStyle, StatusBar } = loaded.miscMod
const { extractHeaderButtons, mapHeaderIconName, runGuardedReplaceReset } = loaded.routerMod
const { getLocales, parseLocaleTag, parseLocaleTags } = loaded.locMod
const { resolveWebViewSource, WebView } = loaded.webViewMod

// --- Minimal headless React reconciler for component mount/unmount checks -----------------------

const reconciler = Reconciler({
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  isPrimaryRenderer: false,
  createInstance: (type, props) => ({ type, props, children: [] as unknown[] }),
  createTextInstance: text => ({ text }),
  appendInitialChild: (parent: { children: unknown[] }, child: unknown) => { parent.children.push(child) },
  appendChild: (parent: { children: unknown[] }, child: unknown) => { parent.children.push(child) },
  appendChildToContainer: (container: { children: unknown[] }, child: unknown) => { container.children.push(child) },
  removeChild: (parent: { children: unknown[] }, child: unknown) => {
    const idx = parent.children.indexOf(child)
    if (idx !== -1) parent.children.splice(idx, 1)
  },
  removeChildFromContainer: (container: { children: unknown[] }, child: unknown) => {
    const idx = container.children.indexOf(child)
    if (idx !== -1) container.children.splice(idx, 1)
  },
  insertBefore: () => {},
  insertInContainerBefore: () => {},
  commitUpdate: (instance: { props: unknown }, _type: unknown, _oldProps: unknown, newProps: unknown) => {
    instance.props = newProps
  },
  commitTextUpdate: () => {},
  finalizeInitialChildren: () => false,
  prepareForCommit: () => null,
  resetAfterCommit: () => {},
  getRootHostContext: () => ({}),
  getChildHostContext: () => ({}),
  shouldSetTextContent: () => false,
  getPublicInstance: (instance: { type?: string }) =>
    instance.type === 'HostWebViewHost' ? mockNativeWebViewInstance : instance,
  clearContainer: (container: { children: unknown[] }) => { container.children.length = 0 },
  preparePortalMount: () => {},
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  getCurrentUpdatePriority: () => 2,
  setCurrentUpdatePriority: () => {},
  resolveUpdatePriority: () => 2,
  maySuspendCommit: () => false,
  preloadInstance: () => true,
  startSuspendingCommit: () => {},
  suspendInstance: () => {},
  waitForCommitToBeReady: () => null,
  NotPendingTransition: null,
  HostTransitionContext: createContext(null) as never,
  resetFormInstance: () => {},
  requestPostPaintCallback: () => {},
  shouldAttemptEagerTransition: () => false,
  trackSchedulerEvent: () => {},
  resolveEventType: () => null,
  resolveEventTimeStamp: () => -1.1,
  detachDeletedInstance: () => {},
})

/** Unmounts what a test left mounted, so one that failed part way does not fail the next. */
const mountedTrees = new Set<() => void>()

function mountTree(element: ReactNode) {
  const container = { children: [] as unknown[] }
  const root = reconciler.createContainer(container, 0, null, false, null, '', () => {}, () => {}, () => {}, null)
  const update = (next: ReactNode) => {
    reconciler.flushSyncFromReconciler(() => {
      reconciler.updateContainer(next, root, null, () => {})
    })
  }
  const unmount = () => {
    mountedTrees.delete(unmount)
    update(null)
  }
  mountedTrees.add(unmount)
  update(element)
  return {
    rerender: update,
    unmount: unmount,
  }
}

function PressableStub(props: Record<string, unknown>) {
  return createElement('Pressable', props, props.children as ReactNode)
}

function ViewStub(props: Record<string, unknown>) {
  return createElement('View', props, props.children as ReactNode)
}

function IconStub(props: Record<string, unknown>) {
  return createElement('Icon', props)
}

function ButtonStub(props: Record<string, unknown>) {
  return createElement('Button', props, props.children as ReactNode)
}

beforeEach(() => {
  unsupportedNotes.length = 0
  statusBarCalls.length = 0
  webViewInvocations.length = 0
  lastWebViewProps = undefined
  preferredLocalesResult = ['en-US']
  preferredLocalesShouldThrow = false
})

afterEach(() => {
  preferredLocalesShouldThrow = false
  for (const unmount of [...mountedTrees]) unmount()
})

// ---------------------------------------------------------------------------
// 1. Rich styled Text & nested `<Text>` run extraction
// ---------------------------------------------------------------------------

describe('Text styling and nested Text run extraction', () => {
  test('hostStyle parses letterSpacing, fontStyle, and textDecorationLine without noteUnsupported', () => {
    const converted = hostStyle({
      color: '#112233',
      fontSize: 16,
      letterSpacing: 1.25,
      fontStyle: 'italic',
      textDecorationLine: 'underline line-through',
    })

    expect(converted.text.letterSpacing).toBe(1.25)
    expect(converted.text.fontStyle).toBe('italic')
    expect(converted.text.textDecorationLine).toBe('underline line-through')
    expect(unsupportedNotes).toEqual([])
  })

  test('buildTextFormatOptions returns undefined for plain text (including letterSpacing 0)', () => {
    const plain = hostStyle({
      color: '#111111',
      fontSize: 14,
      letterSpacing: 0,
      fontStyle: 'normal',
      textDecorationLine: 'none',
    }).text
    const result = buildTextFormatOptions(plain, false, ['Hello ', 'world'], parseHexRgba)
    expect(result.plainText).toBe('Hello world')
    expect(result.formatOptions).toBeUndefined()
  })

  test('buildTextFormatOptions builds top-level rich typography options', () => {
    const rich = hostStyle({
      color: '#112233',
      fontSize: 18,
      fontWeight: '600',
      lineHeight: 26,
      letterSpacing: 0.96,
      fontStyle: 'italic',
      textDecorationLine: 'underline',
      textAlign: 'center',
    }).text

    const result = buildTextFormatOptions(rich, false, 'Heading', parseHexRgba)
    expect(result.plainText).toBe('Heading')
    expect(result.formatOptions).toEqual({
      fontSize: 18,
      letterSpacing: 0.96,
      italic: true,
      underline: true,
      lineHeight: 26,
      textAlign: 'center',
      color: 0x112233ff,
      fontWeight: 'semibold',
    })
  })

  test('extractTextRuns inherits parent typography and flattens deeply nested styled Text spans', () => {
    const tree = [
      'Read ',
      createElement(
        Text,
        { style: { fontWeight: 'bold', color: '#e11d48', textDecorationLine: 'underline' } },
        'Terms ',
        createElement(
          Text,
          { style: { fontStyle: 'italic', textDecorationLine: 'none', letterSpacing: 0.5 } },
          'and Privacy',
        ),
      ),
      ' now',
    ]

    const extracted = extractTextRuns(
      tree,
      { color: 0x111111ff, fontSize: 15, fontWeight: 'regular' },
      parseHexRgba,
    )

    expect(extracted.plainText).toBe('Read Terms and Privacy now')
    expect(extracted.hasStyledNestedRuns).toBe(true)
    expect(extracted.runs).toEqual([
      { text: 'Read ', color: 0x111111ff, fontSize: 15, fontWeight: 'regular' },
      { text: 'Terms ', color: 0xe11d48ff, fontSize: 15, fontWeight: 'bold', underline: true, strikethrough: false },
      {
        text: 'and Privacy',
        color: 0xe11d48ff,
        fontSize: 15,
        fontWeight: 'bold',
        italic: true,
        underline: false,
        strikethrough: false,
        letterSpacing: 0.5,
      },
      { text: ' now', color: 0x111111ff, fontSize: 15, fontWeight: 'regular' },
    ])
    expect(unsupportedNotes).toEqual([])
  })

  test('extractTextRuns handles wrapper props like StyledText fontWeight/italic and textTransform', () => {
    function FakeStyledText(props: Record<string, unknown>) {
      return createElement('StyledText', props, props.children as ReactNode)
    }

    const tree = [
      'Email',
      createElement(
        FakeStyledText,
        { fontWeight: 'bold', italic: true, style: { color: '#dc2626', textTransform: 'uppercase' } },
        ' *req',
      ),
    ]

    const result = buildTextFormatOptions(
      hostStyle({ color: '#09090b', fontSize: 14 }).text,
      false,
      tree,
      parseHexRgba,
    )

    expect(result.plainText).toBe('Email *REQ')
    expect(result.formatOptions?.runs).toEqual([
      { text: 'Email', color: 0x09090bff, fontSize: 14 },
      { text: ' *REQ', color: 0xdc2626ff, fontSize: 14, fontWeight: 'bold', italic: true },
    ])
  })
})

// ---------------------------------------------------------------------------
// 2. Virtualized FlatList & SectionList data-source mapping & viewability
// ---------------------------------------------------------------------------

describe('FlatList and SectionList data-source mapping', () => {
  test('buildFlatListItems maps header, rows, footer, and deduplicates keys', () => {
    const items = [
      { id: 'a', label: 'First' },
      { id: 'a', label: 'Duplicate key' },
      { id: 'b', label: 'Third' },
    ]
    const built = buildFlatListItems({
      items,
      keyExtractor: item => item.id,
      hasHeader: true,
      hasFooter: true,
      hasEmpty: true,
    })

    expect(built.entries.map(e => `${e.type}:${e.key}`)).toEqual([
      'header:__header__',
      'row:a',
      'row:a#1',
      'row:b',
      'footer:__footer__',
    ])
    expect(built.indexToAnchor.get(0)).toEqual({ type: 'row', key: 'a' })
    expect(built.indexToAnchor.get(1)).toEqual({ type: 'row', key: 'a#1' })
    expect(built.indexToAnchor.get(2)).toEqual({ type: 'row', key: 'b' })
  })

  test('buildFlatListItems chunks rows for numColumns > 1 and maps every item index to its row anchor', () => {
    const items = ['A', 'B', 'C', 'D', 'E']
    const built = buildFlatListItems({
      items,
      numColumns: 2,
      keyExtractor: item => item,
      hasHeader: false,
      hasFooter: false,
      hasEmpty: true,
    })

    expect(built.entries.length).toBe(3)
    expect(built.entries.map(e => (e.type === 'row' ? e.data.items : []))).toEqual([
      ['A', 'B'],
      ['C', 'D'],
      ['E'],
    ])
    expect(built.entries[0]!.type === 'row' && built.entries[0]!.data.isLast).toBe(false)
    expect(built.entries[2]!.type === 'row' && built.entries[2]!.data.isLast).toBe(true)
    expect(built.indexToAnchor.get(0)).toEqual({ type: 'row', key: 'A|B' })
    expect(built.indexToAnchor.get(1)).toEqual({ type: 'row', key: 'A|B' })
    expect(built.indexToAnchor.get(4)).toEqual({ type: 'row', key: 'E' })
  })

  test('buildFlatListItems renders empty entry when data is empty while keeping header and footer', () => {
    const built = buildFlatListItems({
      items: [],
      hasHeader: true,
      hasFooter: true,
      hasEmpty: true,
    })

    expect(built.entries.map(e => e.type)).toEqual(['header', 'empty', 'footer'])
  })

  test('buildSectionListItems maps header, sectionHeader, item, sectionFooter, empty, footer', () => {
    const sections = [
      { key: 'today', title: 'Today', data: [{ id: '1' }, { id: '2' }] },
      { key: 'earlier', title: 'Earlier', data: [{ id: '3' }] },
    ]
    const built = buildSectionListItems({
      sections,
      keyExtractor: item => item.id,
      hasHeader: true,
      hasFooter: true,
      hasEmpty: true,
      hasSectionHeader: true,
      hasSectionFooter: true,
    })

    expect(built.entries.map(e => `${e.type}:${e.key}`)).toEqual([
      'header:__header__',
      'sectionHeader:sh-today',
      'item:today:1',
      'item:today:2',
      'sectionFooter:sf-today',
      'sectionHeader:sh-earlier',
      'item:earlier:3',
      'sectionFooter:sf-earlier',
      'footer:__footer__',
    ])
    expect(built.sectionHeaderIndices).toEqual([
      { sectionIndex: 0, snapshotIndex: 1, key: 'sh-today' },
      { sectionIndex: 1, snapshotIndex: 5, key: 'sh-earlier' },
    ])
    expect(built.locationToAnchor.get('1:0')).toEqual({ type: 'item', key: 'earlier:3' })

    const emptyBuilt = buildSectionListItems({
      sections: [],
      hasHeader: false,
      hasFooter: false,
      hasEmpty: true,
      hasSectionHeader: true,
      hasSectionFooter: false,
    })
    expect(emptyBuilt.entries.map(e => e.type)).toEqual(['empty'])
  })

  test('extractListContentBox maps vertical and horizontal padding, gap, and centering', () => {
    const vertical = extractListContentBox(
      { paddingTop: 20, paddingBottom: 32, paddingHorizontal: 16, gap: 12, maxWidth: 960, flexGrow: 1 },
      false,
    )
    expect(vertical.contentPadding).toEqual({ top: 20, right: 0, bottom: 32, left: 0 })
    expect(vertical.cellPaddingLeft).toBe(16)
    expect(vertical.cellPaddingRight).toBe(16)
    expect(vertical.itemGap).toBe(12)
    expect(vertical.maxWidth).toBe(960)
    expect(vertical.flexGrowEmpty).toBe(true)

    const horizontal = extractListContentBox({ paddingHorizontal: 12, columnGap: 8 }, true)
    expect(horizontal.contentPadding).toEqual({ top: 0, right: 12, bottom: 0, left: 12 })
    expect(horizontal.itemGap).toBe(8)
  })

  test('estimateContentLength counts measured rows as they are and unmeasured rows at the measured average', () => {
    const measured = new Map([[0, 300], [1, 500]])
    // 2 measured (800) + 3 unmeasured at their average (400 each) + 4 gaps of 10 + 120 fixed.
    expect(estimateContentLength({ count: 5, measured: i => measured.get(i), estimate: 44, gap: 10, fixed: 120 })).toBe(800 + 1200 + 40 + 120)
    // Nothing measured yet: the estimate.
    expect(estimateContentLength({ count: 3, measured: () => undefined, estimate: 44, gap: 0, fixed: 0 })).toBe(132)
    expect(estimateContentLength({ count: 0, measured: () => undefined, estimate: 44, gap: 10, fixed: 16 })).toBe(16)
  })

  test('shouldCallOnEndReached fires once per item count inside the threshold and re-arms on leaving it', () => {
    const state = { sentForCount: -1 }
    const at = (distanceFromEnd: number, itemCount: number, threshold?: number | null) =>
      shouldCallOnEndReached(state, { distanceFromEnd, viewport: 800, threshold, itemCount })
    // Default threshold is 2 viewports (1600).
    expect(at(2000, 20)).toBe(false)
    expect(at(1500, 20)).toBe(true)
    // Still in the zone with the same items: no repeat while the next page loads.
    expect(at(900, 20)).toBe(false)
    expect(at(0, 20)).toBe(false)
    // More items arrived but the end is still close: ask again.
    expect(at(300, 40)).toBe(true)
    // Leave the zone, come back with the same count (say a failed fetch): ask again.
    expect(at(5000, 40, 0.5)).toBe(false)
    expect(at(350, 40, 0.5)).toBe(true)
    // No items or no viewport: never.
    expect(shouldCallOnEndReached({ sentForCount: -1 }, { distanceFromEnd: 0, viewport: 800, threshold: 1, itemCount: 0 })).toBe(false)
    expect(shouldCallOnEndReached({ sentForCount: -1 }, { distanceFromEnd: 0, viewport: 0, threshold: 1, itemCount: 5 })).toBe(false)
  })

  test('shouldCallOnLastRow asks once per item count, even when the offset says the end is far off', () => {
    const state = { sentForCount: -1 }
    // The offset puts the end out of reach (iOS after new rows arrive): no call from scrolling.
    expect(shouldCallOnEndReached(state, { distanceFromEnd: 6000, viewport: 800, threshold: 0.5, itemCount: 60 })).toBe(false)
    // The last row mounts: ask for more, once.
    expect(shouldCallOnLastRow(state, 60)).toBe(true)
    expect(shouldCallOnLastRow(state, 60)).toBe(false)
    // Scrolling inside the zone with the same items does not ask again.
    expect(shouldCallOnEndReached(state, { distanceFromEnd: 100, viewport: 800, threshold: 0.5, itemCount: 60 })).toBe(false)
    // The next page's last row asks again; an empty list never does.
    expect(shouldCallOnLastRow(state, 80)).toBe(true)
    expect(shouldCallOnLastRow({ sentForCount: -1 }, 0)).toBe(false)
  })

  test('computeViewableIndices and diffViewableIndices report entered and exited items accurately', () => {
    const getItemExtent = (index: number) => ({ offset: index * 100, length: 100 })
    const initial = computeViewableIndices({ offset: 0, viewport: 250, count: 10, getItemExtent })
    expect(initial).toEqual([0, 1, 2])

    const strict = computeViewableIndices({ offset: 0, viewport: 240, count: 10, getItemExtent, thresholdPercent: 50 })
    expect(strict).toEqual([0, 1])

    const scrolled = computeViewableIndices({ offset: 150, viewport: 250, count: 10, getItemExtent })
    expect(scrolled).toEqual([1, 2, 3])

    const diff = diffViewableIndices(initial, scrolled, (index, isViewable) => ({
      item: `item-${index}`,
      key: String(index),
      index,
      isViewable,
    }))
    expect(diff?.viewableItems.map(t => t.index)).toEqual([1, 2, 3])
    expect(diff?.changed).toEqual([
      { item: 'item-3', key: '3', index: 3, isViewable: true },
      { item: 'item-0', key: '0', index: 0, isViewable: false },
    ])
    expect(
      diffViewableIndices(scrolled, scrolled, (index, isViewable) => ({ item: index, key: String(index), index, isViewable })),
    ).toBeUndefined()
  })

  test('findActiveStickySection pins active section header and pushes it up as the next header arrives', () => {
    const headers = [
      { sectionIndex: 0, y: 100, height: 40 },
      { sectionIndex: 1, y: 300, height: 40 },
      { sectionIndex: 2, y: 600, height: 40 },
    ]
    expect(findActiveStickySection(50, headers)).toBeUndefined()
    expect(findActiveStickySection(100, headers)).toEqual({ sectionIndex: 0, translateY: 0 })
    expect(findActiveStickySection(200, headers)).toEqual({ sectionIndex: 0, translateY: 0 })
    expect(findActiveStickySection(275, headers)).toEqual({ sectionIndex: 0, translateY: -15 })
    expect(findActiveStickySection(300, headers)).toEqual({ sectionIndex: 1, translateY: 0 })
    expect(findActiveStickySection(700, headers)).toEqual({ sectionIndex: 2, translateY: 0 })
  })
})

// ---------------------------------------------------------------------------
// 3. ScrollView RefreshControl extraction & stickyHeaderIndices
// ---------------------------------------------------------------------------

describe('ScrollView RefreshControl and stickyHeaderIndices', () => {
  test('extractRefreshControl reads refreshing, onRefresh, tintColor, colors fallback, and enabled', () => {
    let refreshed = false
    const el = createElement(RefreshControl, {
      refreshing: true,
      onRefresh: () => {
        refreshed = true
      },
      tintColor: '#0ea5e9',
      progressViewOffset: 44,
    })

    const extracted = extractRefreshControl(el)
    expect(extracted?.refreshing).toBe(true)
    expect(extracted?.tintColor).toBe('#0ea5e9')
    expect(extracted?.progressViewOffset).toBe(44)
    extracted?.onRefresh()
    expect(refreshed).toBe(true)

    const androidEl = createElement(RefreshControl, {
      refreshing: false,
      colors: ['#6d28d9', '#f59e0b'],
    })
    expect(extractRefreshControl(androidEl)?.tintColor).toBe('#6d28d9')

    const disabledEl = createElement(RefreshControl, { refreshing: true, enabled: false })
    expect(extractRefreshControl(disabledEl)).toBeUndefined()
    expect(extractRefreshControl(null)).toBeUndefined()
  })

  test('computeStickyOffsets pins headers on scroll and clamps before the next sticky header', () => {
    const frames = [
      { index: 1, y: 80, height: 44 },
      { index: 4, y: 260, height: 44 },
    ]

    expect(computeStickyOffsets(40, frames).get(1)).toBe(0)
    expect(computeStickyOffsets(40, frames).get(4)).toBe(0)
    expect(computeStickyOffsets(150, frames).get(1)).toBe(70)
    expect(computeStickyOffsets(150, frames).get(4)).toBe(0)
    expect(computeStickyOffsets(240, frames).get(1)).toBe(136)
    expect(computeStickyOffsets(240, frames).get(4)).toBe(0)
    expect(computeStickyOffsets(320, frames).get(1)).toBe(136)
    expect(computeStickyOffsets(320, frames).get(4)).toBe(60)
  })
})

// ---------------------------------------------------------------------------
// 4. expo-router headerRight / headerLeft extraction & replace palette guard
// ---------------------------------------------------------------------------

describe('expo-router header button extraction and replace palette guard', () => {
  test('extractHeaderButtons extracts Pressable title, accessibilityLabel, icon, disabled, and dispatches onPress', () => {
    const pressed: string[] = []
    const renderer = () =>
      createElement(
        ViewStub,
        { style: { flexDirection: 'row' } },
        createElement(
          PressableStub,
          { testID: 'done-btn', onPress: () => pressed.push('done'), accessibilityLabel: 'Finish editing' },
          createElement(Text, null, 'Done'),
        ),
        createElement(
          PressableStub,
          { testID: 'settings-btn', onPress: () => pressed.push('settings'), accessibilityLabel: 'Settings' },
          createElement(IconStub, { name: 'settings' }),
        ),
        createElement(ButtonStub, {
          testID: 'save-btn',
          text: 'Save',
          disabled: true,
          onPress: () => pressed.push('disabled-save'),
        }),
      )

    const extracted = extractHeaderButtons(renderer, 'right', { resolveColor: parseHexRgba })
    expect(extracted.buttons).toEqual([
      { id: 'done-btn', title: 'Done', accessibilityLabel: 'Finish editing' },
      { id: 'settings-btn', systemIcon: 'gearshape', accessibilityLabel: 'Settings' },
      { id: 'save-btn', title: 'Save', disabled: true },
    ])

    extracted.dispatch('done-btn')
    extracted.dispatch('settings-btn')
    extracted.dispatch('save-btn')
    expect(pressed).toEqual(['done', 'settings'])
    expect(mapHeaderIconName('share-2')).toBe('square.and.arrow.up')
    expect(mapHeaderIconName('magnifying-glass')).toBe('magnifyingglass')
    expect(mapHeaderIconName('info.circle')).toBe('info.circle')
  })

  test('a header button with no colour of its own takes the screen\'s tint, and an icon\'s `color` is its colour', () => {
    const renderer = () =>
      createElement(
        ViewStub,
        null,
        createElement(PressableStub, { testID: 'plain', onPress: () => {} }, createElement(IconStub, { name: 'settings' })),
        createElement(
          PressableStub,
          { testID: 'inked', onPress: () => {} },
          createElement(IconStub, { name: 'settings', color: '#ff0000' }),
        ),
        createElement(PressableStub, { testID: 'tinted', onPress: () => {}, tintColor: '#00ff00' }, createElement(Text, null, 'Done')),
      )

    const tinted = extractHeaderButtons(renderer, 'right', { tintColor: '#0000ff', resolveColor: parseHexRgba })
    expect(tinted.buttons.map(button => [button.id, button.tintColor])).toEqual([
      ['plain', parseHexRgba('#0000ff')],
      ['inked', parseHexRgba('#ff0000')],
      ['tinted', parseHexRgba('#00ff00')],
    ])
    // A screen with no tint leaves a plain button for the platform to colour, as before.
    const untinted = extractHeaderButtons(renderer, 'right', { resolveColor: parseHexRgba })
    expect(untinted.buttons.map(button => [button.id, button.tintColor])).toEqual([
      ['plain', undefined],
      ['inked', parseHexRgba('#ff0000')],
      ['tinted', parseHexRgba('#00ff00')],
    ])
  })

  test('a disabled header button is not given the screen\'s tint, and keeps a colour of its own', () => {
    const renderer = () => [
      createElement(PressableStub, { key: 'a', testID: 'off', disabled: true, onPress: () => {} }, createElement(IconStub, { name: 'check' })),
      createElement(
        PressableStub,
        { key: 'b', testID: 'off-inked', disabled: true, onPress: () => {} },
        createElement(IconStub, { name: 'check', color: '#ff0000' }),
      ),
      createElement(PressableStub, { key: 'c', testID: 'on', onPress: () => {} }, createElement(IconStub, { name: 'check' })),
    ]
    const { buttons } = extractHeaderButtons(renderer, 'right', { tintColor: '#0000ff', resolveColor: parseHexRgba })
    expect(buttons.map(button => [button.id, button.disabled, button.tintColor])).toEqual([
      ['off', true, undefined],
      ['off-inked', true, parseHexRgba('#ff0000')],
      ['on', undefined, parseHexRgba('#0000ff')],
    ])
  })

  test('only the button itself and its icon colour a header button by `color`, and a style beats it', () => {
    const renderer = () => [
      // A badge's colour is the badge's: the icon beside it has none.
      createElement(
        PressableStub,
        { key: 'a', testID: 'badged', onPress: () => {} },
        createElement(ViewStub, { color: '#ef4444' }),
        createElement(IconStub, { name: 'bell' }),
      ),
      // `color` is a variant here that happens to be the name of a colour.
      createElement(ButtonStub, { key: 'b', testID: 'variant', text: 'Save', color: 'red', style: { color: '#00ff00' }, onPress: () => {} }),
      createElement(ButtonStub, { key: 'c', testID: 'own', text: 'Save', color: '#ff0000', onPress: () => {} }),
    ]
    const { buttons } = extractHeaderButtons(renderer, 'right', { tintColor: '#0000ff', resolveColor: parseHexRgba })
    expect(buttons.map(button => [button.id, button.tintColor])).toEqual([
      ['badged', parseHexRgba('#0000ff')],
      ['variant', parseHexRgba('#00ff00')],
      ['own', parseHexRgba('#ff0000')],
    ])
  })

  test('a `color` that is not a colour is passed over, whether the resolver says so or throws', () => {
    const renderer = () => [
      createElement(
        ButtonStub,
        { key: 'a', testID: 'inked', color: 'primary', onPress: () => {} },
        createElement(IconStub, { name: 'settings', color: '#ff0000' }),
      ),
      createElement(ButtonStub, { key: 'b', testID: 'plain', text: 'Save', color: 'primary', onPress: () => {} }),
    ]
    const expected = [
      ['inked', parseHexRgba('#ff0000')],
      ['plain', parseHexRgba('#0000ff')],
    ]
    // The default resolver gives undefined for it.
    const byDefault = extractHeaderButtons(renderer, 'right', { tintColor: '#0000ff' })
    expect(byDefault.buttons.map(button => [button.id, button.tintColor])).toEqual(expected)
    // `parseHexRgba` throws, for a button's colour and for the screen's tint.
    const throwing = extractHeaderButtons(renderer, 'right', { tintColor: '#0000ff', resolveColor: parseHexRgba })
    expect(throwing.buttons.map(button => [button.id, button.tintColor])).toEqual(expected)
    const noTint = extractHeaderButtons(renderer, 'right', { tintColor: 'primary', resolveColor: parseHexRgba })
    expect(noTint.buttons.map(button => [button.id, button.tintColor])).toEqual([expected[0]!, ['plain', undefined]])
  })

  test('runGuardedReplaceReset preserves incoming screen palette when outgoing screen clears colors on unmount', () => {
    type State = {
      colorOverrides: Record<string, unknown>
      shapeOverrides: Record<string, unknown>
      treatmentOverrides: Record<string, unknown>
      fontOverrides: Record<string, unknown>
    }
    const surfaceColors = { light: { background: '#f8fafc' }, dark: { background: '#0b0c10' } }
    const violetColors = { light: { primary: '#6d28d9' }, dark: { primary: '#a78bfa' } }
    const roundedShape = { button: { borderRadius: 999 } }

    let state: State = {
      colorOverrides: surfaceColors,
      shapeOverrides: roundedShape,
      treatmentOverrides: {},
      fontOverrides: {},
    }
    const listeners = new Set<(next: State) => void>()
    const emit = () => {
      for (const fn of [...listeners]) fn(state)
    }
    const store = {
      getState: () => ({
        ...state,
        setColors(next: Record<string, unknown>) {
          state = { ...state, colorOverrides: next }
          emit()
        },
        setShape(next: Record<string, unknown>) {
          state = { ...state, shapeOverrides: next }
          emit()
        },
        setTreatments(next: Record<string, unknown>) {
          state = { ...state, treatmentOverrides: next }
          emit()
        },
        setFonts(next: Record<string, unknown>) {
          state = { ...state, fontOverrides: next }
          emit()
        },
      }),
      subscribe(listener: (next: State) => void) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    }

    const before = { ...state }
    store.getState().setColors(violetColors)

    const cancel = runGuardedReplaceReset(before, store, () => {
      store.getState().setColors({})
      store.getState().setShape({})
    })

    expect(state.colorOverrides).toBe(violetColors)
    expect(state.shapeOverrides).toEqual({})
    cancel()
  })

  test('runGuardedReplaceReset lets outgoing screen clear colors when incoming screen set no palette', () => {
    const surfaceColors = { light: { background: '#f8fafc' } }
    let state = {
      colorOverrides: surfaceColors as Record<string, unknown>,
      shapeOverrides: {} as Record<string, unknown>,
      treatmentOverrides: {} as Record<string, unknown>,
      fontOverrides: {} as Record<string, unknown>,
    }
    const store = {
      getState: () => ({
        ...state,
        setColors(next: Record<string, unknown>) { state = { ...state, colorOverrides: next } },
        setShape(next: Record<string, unknown>) { state = { ...state, shapeOverrides: next } },
        setTreatments(next: Record<string, unknown>) { state = { ...state, treatmentOverrides: next } },
        setFonts(next: Record<string, unknown>) { state = { ...state, fontOverrides: next } },
      }),
      subscribe: () => () => {},
    }

    const before = { ...state }
    const cancel = runGuardedReplaceReset(before, store, () => {
      store.getState().setColors({})
    })
    expect(state.colorOverrides).toEqual({})
    cancel()
  })
})

// ---------------------------------------------------------------------------
// 4b. expo-router calls made before the first screen is up
// ---------------------------------------------------------------------------

describe('expo-router calls made before the first screen is up', () => {
  const { configureRoutes, initialLinkState, navigationRef, Redirect, resetLinksForTests, resolveHref, router, watchLinks } = loaded.routerMod
  const { Platform } = loaded.apisMod
  const { BaseNavigationContainer, StackRouter, createNavigatorFactory, useNavigationBuilder, usePreventRemove } = ReactNavigationCore

  // React Navigation's stack router with nothing native under it: the state is what is checked.
  function TestStack(props: Record<string, unknown>) {
    const { state, descriptors, NavigationContent } = useNavigationBuilder(StackRouter as never, props as never)
    return createElement(
      NavigationContent,
      null,
      state.routes.map(route => createElement(Fragment, { key: route.key }, descriptors[route.key]!.render())),
    )
  }
  const Stack = createNavigatorFactory(TestStack as never)() as unknown as {
    Navigator: (props: Record<string, unknown>) => ReactNode
    Screen: (props: Record<string, unknown>) => ReactNode
  }
  const EmptyScreen = () => null
  /** The unit or screen that refuses to be removed, as one with unsaved changes does, and whether it is up. */
  let keptOpen: string | undefined
  let keptOpenIsUp = false
  function KeepableScreen({ route }: { route: { name: string; params?: { id?: string } } }) {
    const kept = keptOpen !== undefined && keptOpen === (route.params?.id ?? route.name)
    usePreventRemove(kept, () => {})
    React.useEffect(() => {
      if (kept) keptOpenIsUp = true
    }, [kept])
    return null
  }
  /** A screen with a stack of its own, whose first screen has the outer screen's name. */
  function SectionScreen() {
    return createElement(
      Stack.Navigator,
      null,
      createElement(Stack.Screen, { name: 'section', component: EmptyScreen }),
      createElement(Stack.Screen, { name: 'section-page', component: EmptyScreen }),
    )
  }
  /** A screen that sends whoever opens it to a route that does not exist. */
  const LostGateScreen = () => createElement(Redirect, { href: '/nowhere' })
  /** A screen that sends whoever opens it on to Settings. */
  const GateScreen = () => createElement(Redirect, { href: '/settings' })
  /** A screen that sends whoever opens it on to the Media tab. */
  const TabGateScreen = () => createElement(Redirect, { href: '/media' })
  /** A screen that redirects to Settings until the test gives it another destination. */
  let sendChangingGateTo: (href: string) => void = () => {}
  function ChangingGateScreen() {
    const [href, setHref] = React.useState('/settings')
    sendChangingGateTo = setHref
    return createElement(Redirect, { href: href })
  }
  const ROUTES = [{ name: '(tabs)' }, { name: 'units/[id]' }, { name: 'settings' }]
  const GATES = [{ name: 'gate' }, { name: 'tab-gate' }, { name: 'changing-gate' }, { name: 'media', tabOf: '(tabs)' }]
  const NOT_FOUND = [{ name: '+not-found' }]
  const SECTION = [{ name: 'section' }]

  function mountNavigation(first = '(tabs)') {
    return mountTree(
      createElement(
        BaseNavigationContainer,
        { ref: navigationRef } as never,
        createElement(
          Stack.Navigator,
          { initialRouteName: first },
          createElement(Stack.Screen, { name: '(tabs)', component: EmptyScreen }),
          createElement(Stack.Screen, { name: 'units/[id]', component: KeepableScreen }),
          createElement(Stack.Screen, { name: 'settings', component: KeepableScreen }),
          createElement(Stack.Screen, { name: 'gate', component: GateScreen }),
          createElement(Stack.Screen, { name: 'tab-gate', component: TabGateScreen }),
          createElement(Stack.Screen, { name: 'changing-gate', component: ChangingGateScreen }),
          createElement(Stack.Screen, { name: 'lost-gate', component: LostGateScreen }),
          createElement(Stack.Screen, { name: 'section', component: SectionScreen }),
          createElement(Stack.Screen, { name: 'docs/[...slug]', component: EmptyScreen }),
          createElement(Stack.Screen, { name: '+not-found', component: EmptyScreen }),
        ),
      ),
    )
  }

  const screens = () => navigationRef.getRootState()?.routes.map(route => route.name) ?? []
  const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  async function until(check: () => boolean): Promise<void> {
    const started = Date.now()
    while (!check()) {
      if (Date.now() - started > 15000) throw new Error(`still ${JSON.stringify(screens())} after 15 s`)
      await pause(5)
    }
  }
  /**
   * Waits until the first screen is up and every call made before this one has run. A `back` with
   * nothing to go back to moves nothing, and asks `canGoBack` when its turn comes.
   */
  async function heldCallsHaveRun(): Promise<void> {
    const canGoBack = navigationRef.canGoBack
    let asked = false
    navigationRef.canGoBack = () => {
      asked = true
      return false
    }
    try {
      router.back()
      await until(() => asked)
    } finally {
      navigationRef.canGoBack = canGoBack
    }
  }
  /** Runs `body` and returns what it warned. */
  async function warningsOf(body: () => Promise<void>): Promise<string[]> {
    const warnings: string[] = []
    const warn = console.warn
    console.warn = (message: unknown) => {
      warnings.push(String(message))
    }
    try {
      await body()
    } finally {
      console.warn = warn
    }
    return warnings
  }
  /** A held push, and a replace's two steps, with room to spare. */
  const HELD_CALLS_DONE_MS = 1000

  beforeEach(() => {
    configureRoutes(ROUTES)
    setAppState('active')
    keptOpen = undefined
    keptOpenIsUp = false
  })

  afterEach(() => {
    setAppState('active')
    initialURL = undefined
    themeColors = {}
    resetLinksForTests()
  })

  test('a push made before navigation mounts opens its screen once the first is up, and once only', async () => {
    router.push('/units/7')
    const tree = mountNavigation()
    expect(navigationRef.isReady()).toBe(true)
    // Ready is not enough: the first screen is still appearing.
    expect(screens()).toEqual(['(tabs)'])

    await until(() => screens().length > 1)
    expect(screens()).toEqual(['(tabs)', 'units/[id]'])
    expect(navigationRef.getRootState()?.routes[1]?.params).toEqual({ id: '7' })
    await heldCallsHaveRun()
    expect(screens()).toEqual(['(tabs)', 'units/[id]'])
    tree.unmount()
  }, 30000)

  test('push then replace, both early, ends on the replacing screen with the first one under it', async () => {
    router.push('/units/7')
    router.replace('/settings')
    const tree = mountNavigation()

    await until(() => screens().length > 1)
    // One native transition at a time: the replace waits for the push to settle.
    expect(screens()).toEqual(['(tabs)', 'units/[id]'])
    const pushedAt = Date.now()
    await until(() => screens().includes('settings'))
    expect(Date.now() - pushedAt).toBeGreaterThanOrEqual(500)

    await until(() => !screens().includes('units/[id]'))
    expect(screens()).toEqual(['(tabs)', 'settings'])
    tree.unmount()
  }, 30000)

  test('push then back, both early, ends where it started', async () => {
    const seen: string[][] = []
    router.push('/units/7')
    router.back()
    const tree = mountNavigation()
    const stopWatching = navigationRef.addListener('state', () => {
      seen.push(screens())
    })

    await until(() => screens().length > 1)
    await until(() => screens().length === 1)
    expect(screens()).toEqual(['(tabs)'])
    expect(seen.filter(each => each.length > 1)).toEqual([['(tabs)', 'units/[id]']])
    stopWatching()
    tree.unmount()
  }, 30000)

  test('a push held for a navigator that unmounts is not run on the next one', async () => {
    const first = mountNavigation()
    router.push('/units/7')
    expect(screens()).toEqual(['(tabs)'])
    first.unmount()
    expect(navigationRef.isReady()).toBe(false)

    const second = mountNavigation()
    await heldCallsHaveRun()
    expect(screens()).toEqual(['(tabs)'])
    second.unmount()
  }, 30000)

  test('a push made while a container has no navigator yet is that container\'s, not the next one\'s', async () => {
    // Mounted, and not ready: it has no navigator to be ready with.
    const empty = mountTree(createElement(BaseNavigationContainer, { ref: navigationRef } as never))
    expect(navigationRef.current).not.toBeNull()
    expect(navigationRef.isReady()).toBe(false)
    router.push('/units/7')
    empty.unmount()

    const next = mountNavigation()
    await heldCallsHaveRun()
    expect(screens()).toEqual(['(tabs)'])
    next.unmount()
  }, 30000)

  test('a held call keeps the href it was made with, whatever the caller does with the object after', async () => {
    const href = { pathname: '/units/[id]', params: { id: '7' } }
    router.push(href)
    // The same object, used again for the next unit before the first push has run.
    href.params.id = '8'
    router.push(href)
    const tree = mountNavigation()

    await until(() => screens().length > 2)
    expect(navigationRef.getRootState()?.routes.map(route => route.params)).toEqual([undefined, { id: '7' }, { id: '8' }])
    tree.unmount()
  }, 30000)

  test('Android applies a change at once, so held pushes are not kept apart there', async () => {
    Platform.OS = 'android'
    try {
      router.push('/units/7')
      router.push('/settings')
      const tree = mountNavigation()

      await until(() => screens().length > 1)
      // No 600 ms between them: the second had run by the time the first could be looked at.
      expect(screens()).toEqual(['(tabs)', 'units/[id]', 'settings'])
      tree.unmount()
    } finally {
      Platform.OS = 'ios'
    }
  }, 30000)

  test('a Redirect replaces the screen it is in', async () => {
    configureRoutes([...ROUTES, ...GATES])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/gate')

    await until(() => screens().includes('settings'))
    await until(() => !screens().includes('gate'))
    expect(screens()).toEqual(['(tabs)', 'settings'])
    // Once: the navigator saying the gate was focused did not send a second replace.
    await pause(HELD_CALLS_DONE_MS)
    expect(screens()).toEqual(['(tabs)', 'settings'])
    tree.unmount()
  }, 30000)

  test('a held Redirect whose screen is no longer in front leaves the stack alone, and redirects when its screen is back', async () => {
    configureRoutes([...ROUTES, ...GATES])
    router.push('/gate')
    router.push('/units/7')
    const tree = mountNavigation()

    // The gate asked to be replaced while the second push was waiting its turn, so it went after it.
    await until(() => screens().includes('units/[id]'))
    await pause(HELD_CALLS_DONE_MS)
    // A plain replace would have taken the unit out and left the blank gate under Settings.
    expect(screens()).toEqual(['(tabs)', 'gate', 'units/[id]'])

    router.back()
    await until(() => screens().includes('settings'))
    await until(() => !screens().includes('gate'))
    expect(screens()).toEqual(['(tabs)', 'settings'])
    tree.unmount()
  }, 30000)

  test('a Redirect given another href while its call is held goes to the new one only', async () => {
    configureRoutes([...ROUTES, ...GATES])
    // Out of the foreground the first screen is not up, so the redirect is held for as long as the test needs.
    setAppState('background')
    const tree = mountNavigation('changing-gate')
    await pause(50)
    expect(screens()).toEqual(['changing-gate'])

    sendChangingGateTo('/units/7')
    await pause(50)
    setAppState('active')

    await until(() => screens().length > 1)
    await pause(HELD_CALLS_DONE_MS)
    // The first href's call was still held, and its gate still in front. It did not run.
    expect(screens()).toEqual(['units/[id]'])
    tree.unmount()
  }, 30000)

  test('a Redirect that is gone before its held call runs redirects nowhere', async () => {
    configureRoutes([...ROUTES, ...GATES])
    setAppState('background')
    const tree = mountNavigation('gate')
    await pause(50)
    // The whole tree goes and another mounts in its place, on its first screen.
    tree.unmount()
    const next = mountNavigation()
    setAppState('active')
    await pause(HELD_CALLS_DONE_MS)
    expect(screens()).toEqual(['(tabs)'])
    next.unmount()
  }, 30000)

  test('a Redirect to a tab, from a screen outside the tab bar\'s, takes that screen out', async () => {
    configureRoutes([...ROUTES, ...GATES])
    const tree = mountNavigation('tab-gate')

    await until(() => screens().includes('(tabs)'))
    await until(() => !screens().includes('tab-gate'))
    // Navigating would have left the gate under the tabs, for Back to return to.
    expect(screens()).toEqual(['(tabs)'])
    expect(navigationRef.getRootState()?.routes[0]?.params).toEqual({ screen: 'media', params: {} })
    tree.unmount()
  }, 30000)

  test('a Redirect to a tab, from a screen over the tab bar\'s, goes back to it and pushes no second copy', async () => {
    configureRoutes([...ROUTES, ...GATES])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    const tabs = navigationRef.getRootState()?.routes[0]?.key
    router.push('/tab-gate')

    await until(() => navigationRef.getRootState()?.routes[0]?.params !== undefined)
    await pause(HELD_CALLS_DONE_MS)
    expect(screens()).toEqual(['(tabs)'])
    expect(navigationRef.getRootState()?.routes[0]?.key).toBe(tabs)
    expect(navigationRef.getRootState()?.routes[0]?.params).toEqual({ screen: 'media', params: {} })
    tree.unmount()
  }, 30000)

  test('a replace to a tab from the tab bar\'s own screen still only changes tab', async () => {
    configureRoutes([...ROUTES, ...GATES])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    const before = navigationRef.getRootState()?.routes[0]?.key
    router.replace('/media')
    await pause(HELD_CALLS_DONE_MS)
    expect(screens()).toEqual(['(tabs)'])
    expect(navigationRef.getRootState()?.routes[0]?.key).toBe(before)
    expect(navigationRef.getRootState()?.routes[0]?.params).toEqual({ screen: 'media', params: {} })
    tree.unmount()
  }, 30000)

  test('held calls are not run while the app is out of the foreground', async () => {
    router.push('/units/7')
    router.push('/settings')
    const tree = mountNavigation()
    await until(() => screens().length > 1)
    expect(screens()).toEqual(['(tabs)', 'units/[id]'])

    // The app goes to the background while the first push settles.
    setAppState('background')
    await pause(HELD_CALLS_DONE_MS)
    expect(screens()).toEqual(['(tabs)', 'units/[id]'])

    setAppState('active')
    expect(screens()).toEqual(['(tabs)', 'units/[id]', 'settings'])
    tree.unmount()
  }, 30000)

  test('once the first screen is up, calls apply at once as before', async () => {
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/settings')
    expect(screens()).toEqual(['(tabs)', 'settings'])
    expect(router.canGoBack()).toBe(true)
    router.back()
    expect(screens()).toEqual(['(tabs)'])
    router.push('/units/7')
    router.push('/settings')
    router.dismissAll()
    expect(screens()).toEqual(['(tabs)'])
    tree.unmount()
  }, 30000)

  test('a call for a route that does not exist is still only a warning when its turn comes', async () => {
    const warnings: string[] = []
    const warn = console.warn
    console.warn = (message: unknown) => {
      warnings.push(String(message))
    }
    try {
      router.push('/nowhere')
      router.push('/settings')
      const tree = mountNavigation()
      await until(() => screens().length > 1)
      expect(screens()).toEqual(['(tabs)', 'settings'])
      expect(warnings).toEqual(['[router] no route matches /nowhere'])
      tree.unmount()
    } finally {
      console.warn = warn
    }
  }, 30000)

  test('an href that matches no route opens the not-found screen, and never a second copy of it', async () => {
    configureRoutes([...ROUTES, ...NOT_FOUND])
    const warnings: string[] = []
    const warn = console.warn
    console.warn = (message: unknown) => {
      warnings.push(String(message))
    }
    try {
      const tree = mountNavigation()
      await heldCallsHaveRun()
      router.push('/nowhere')
      expect(screens()).toEqual(['(tabs)', '+not-found'])
      router.push('/nowhere-else')
      router.navigate({ pathname: '/nor/here' })
      router.replace('/still/nothing')
      router.dismissTo('/nothing')
      await pause(HELD_CALLS_DONE_MS)
      expect(screens()).toEqual(['(tabs)', '+not-found'])
      expect(warnings).toEqual([])
      tree.unmount()
    } finally {
      console.warn = warn
    }
  }, 30000)

  test('a replace with an href that matches no route takes the screen out for the not-found screen', async () => {
    configureRoutes([...ROUTES, ...NOT_FOUND])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/settings')
    router.replace('/nowhere')
    await until(() => !screens().includes('settings'))
    expect(screens()).toEqual(['(tabs)', '+not-found'])
    tree.unmount()
  }, 30000)

  test('an early call for a route that does not exist opens the not-found screen when its turn comes', async () => {
    configureRoutes([...ROUTES, ...NOT_FOUND])
    router.push('/nowhere')
    const tree = mountNavigation()
    await until(() => screens().length > 1)
    expect(screens()).toEqual(['(tabs)', '+not-found'])
    tree.unmount()
  }, 30000)

  test('dismissTo goes back to the screen for the same record, with the href\'s other params', async () => {
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/units/7')
    router.push('/units/9')
    router.push('/settings')
    const seven = navigationRef.getRootState()?.routes[1]?.key
    // Unit 9 is the latest screen of this route: going back by name alone would stop there.
    router.dismissTo('/units/7?tab=photos')
    expect(screens()).toEqual(['(tabs)', 'units/[id]'])
    expect(navigationRef.getRootState()?.routes[1]?.key).toBe(seven)
    expect(navigationRef.getRootState()?.routes[1]?.params).toEqual({ id: '7', tab: 'photos' })
    tree.unmount()
  }, 30000)

  test('dismissTo another record of a route in the stack leaves that screen as it is', async () => {
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/units/7')
    router.push('/settings')
    const seven = navigationRef.getRootState()?.routes[1]?.key
    router.dismissTo('/units/9')
    await until(() => !screens().includes('settings'))
    // Unit 9 is not in the stack, so it takes the place of the screen on top. Unit 7 keeps its
    // screen, its id and its place.
    expect(screens()).toEqual(['(tabs)', 'units/[id]', 'units/[id]'])
    expect(navigationRef.getRootState()?.routes[1]?.key).toBe(seven)
    expect(navigationRef.getRootState()?.routes[1]?.params).toEqual({ id: '7' })
    expect(navigationRef.getRootState()?.routes[2]?.params).toEqual({ id: '9' })
    tree.unmount()
  }, 30000)

  test('dismissTo a screen the stack does not have puts it in place of the one on top', async () => {
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/units/7')
    router.dismissTo('/settings')
    await until(() => !screens().includes('units/[id]'))
    expect(screens()).toEqual(['(tabs)', 'settings'])
    tree.unmount()
  }, 30000)

  test('navigate still pushes a screen that is lower in the stack, as Expo Router does', async () => {
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/units/7')
    router.push('/settings')
    router.navigate('/units/9')
    expect(screens()).toEqual(['(tabs)', 'units/[id]', 'settings', 'units/[id]'])
    tree.unmount()
  }, 30000)

  test('navigate and dismissTo a tab, from screens over the tab bar\'s, go back to it', async () => {
    configureRoutes([...ROUTES, ...GATES])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    const tabs = navigationRef.getRootState()?.routes[0]?.key
    for (const how of ['navigate', 'dismissTo'] as const) {
      router.push('/settings')
      router.push('/units/7')
      expect(screens()).toEqual(['(tabs)', 'settings', 'units/[id]'])
      router[how]('/media')
      expect(screens()).toEqual(['(tabs)'])
      expect(navigationRef.getRootState()?.routes[0]?.key).toBe(tabs)
      expect(navigationRef.getRootState()?.routes[0]?.params).toEqual({ screen: 'media', params: {} })
    }
    tree.unmount()
  }, 30000)

  test('a push to a tab, from a screen over the tab bar\'s, keeps that screen under a new copy', async () => {
    configureRoutes([...ROUTES, ...GATES])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/settings')
    router.push('/media')
    expect(screens()).toEqual(['(tabs)', 'settings', '(tabs)'])
    expect(navigationRef.getRootState()?.routes[2]?.params).toEqual({ screen: 'media', params: {} })
    tree.unmount()
  }, 30000)

  test('a link goes back to a screen in the stack, opens one that is not, and shows not-found for nothing', async () => {
    configureRoutes([...ROUTES, ...GATES, ...NOT_FOUND])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    watchLinks()
    await pause(0)
    router.push('/units/7')
    router.push('/settings')
    const seven = navigationRef.getRootState()?.routes[1]?.key

    // Another record of a route in the stack is another screen: unit 7's is not reused for it.
    sendLink('nitroapp://units/9')
    expect(screens()).toEqual(['(tabs)', 'units/[id]', 'settings', 'units/[id]'])
    expect(navigationRef.getRootState()?.routes[1]?.params).toEqual({ id: '7' })
    expect(navigationRef.getRootState()?.routes[3]?.params).toEqual({ id: '9' })

    sendLink('nitroapp://units/7')
    expect(screens()).toEqual(['(tabs)', 'units/[id]'])
    expect(navigationRef.getRootState()?.routes[1]?.key).toBe(seven)
    expect(navigationRef.getRootState()?.routes[1]?.params).toEqual({ id: '7' })

    // From unit 7's own screen too: a navigate would rewrite the id of the screen in front.
    sendLink('nitroapp://units/8')
    expect(screens()).toEqual(['(tabs)', 'units/[id]', 'units/[id]'])
    expect(navigationRef.getRootState()?.routes[1]?.params).toEqual({ id: '7' })
    expect(navigationRef.getRootState()?.routes[2]?.params).toEqual({ id: '8' })

    sendLink('nitroapp://settings')
    expect(screens()).toEqual(['(tabs)', 'units/[id]', 'units/[id]', 'settings'])

    sendLink('nitroapp://media')
    expect(screens()).toEqual(['(tabs)'])
    expect(navigationRef.getRootState()?.routes[0]?.params).toEqual({ screen: 'media', params: {} })

    sendLink('nitroapp://nowhere')
    sendLink('nitroapp://nowhere/else')
    expect(screens()).toEqual(['(tabs)', '+not-found'])
    tree.unmount()
  }, 30000)

  test('an href whose escapes are malformed matches no route, and throws nothing', async () => {
    const warnings: string[] = []
    const warn = console.warn
    console.warn = (message: unknown) => {
      warnings.push(String(message))
    }
    try {
      const tree = mountNavigation()
      await heldCallsHaveRun()
      router.push('/units/%E0%A4')
      expect(screens()).toEqual(['(tabs)'])
      expect(warnings).toEqual(['[router] no route matches /units/%E0%A4'])

      configureRoutes([...ROUTES, ...NOT_FOUND])
      router.push('/units/%E0%A4')
      expect(screens()).toEqual(['(tabs)', '+not-found'])
      tree.unmount()

      initialURL = 'nitroapp://units/%E0%A4'
      expect(initialLinkState('(tabs)')).toEqual({ index: 1, routes: [{ name: '(tabs)' }, { name: '+not-found', params: {} }] })
      configureRoutes(ROUTES)
      expect(initialLinkState('(tabs)')).toBeUndefined()
      // A well-formed escape still decodes.
      initialURL = 'nitroapp://units/a%20b'
      expect(initialLinkState('(tabs)')).toEqual({ index: 1, routes: [{ name: '(tabs)' }, { name: 'units/[id]', params: { id: 'a b' } }] })
    } finally {
      console.warn = warn
    }
  }, 30000)

  test('a launch link that matches no route starts on the not-found screen only when the app has one', () => {
    initialURL = 'nitroapp://nowhere'
    expect(initialLinkState('(tabs)')).toBeUndefined()
    configureRoutes([...ROUTES, ...NOT_FOUND])
    expect(initialLinkState('(tabs)')).toEqual({ index: 1, routes: [{ name: '(tabs)' }, { name: '+not-found', params: {} }] })
    initialURL = 'nitroapp://units/7'
    expect(initialLinkState('(tabs)')).toEqual({ index: 1, routes: [{ name: '(tabs)' }, { name: 'units/[id]', params: { id: '7' } }] })
  })

  test('dismissTo leaves the stack alone when a screen above the target refuses to go', async () => {
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/units/7')
    keptOpen = 'settings'
    router.push('/settings')
    await until(() => keptOpenIsUp)
    const before = navigationRef.getRootState()?.routes
    router.dismissTo('/units/7?tab=photos')
    // No second unit 7 over the screen that stayed, and the first keeps its params.
    expect(navigationRef.getRootState()?.routes).toEqual(before!)
    expect(screens()).toEqual(['(tabs)', 'units/[id]', 'settings'])
    tree.unmount()
  }, 30000)

  test('dismissTo does not turn a screen that refuses to go into the one it was going to', async () => {
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/units/7')
    keptOpen = '9'
    router.push('/units/9')
    await until(() => keptOpenIsUp)
    router.dismissTo('/units/7')
    expect(navigationRef.getRootState()?.routes.map(route => route.params)).toEqual([undefined, { id: '7' }, { id: '9' }])
    tree.unmount()
  }, 30000)

  test('dismissTo gives its params to the root stack\'s screen, not to one of that name in a stack inside it', async () => {
    configureRoutes([...ROUTES, ...SECTION])
    const tree = mountNavigation()
    // React Navigation warns of the two screens of one name, which is what this is about.
    await warningsOf(async () => {
      await heldCallsHaveRun()
      router.push('/section')
      await until(() => navigationRef.getRootState()?.routes[1]?.state !== undefined)
      router.push('/settings')
      router.dismissTo('/section?tab=photos')
    })
    expect(screens()).toEqual(['(tabs)', 'section'])
    const section = navigationRef.getRootState()?.routes[1]
    expect(section?.params).toEqual({ tab: 'photos' })
    expect(section?.state?.routes.map(route => [route.name, route.params])).toEqual([['section', undefined]])
    tree.unmount()
  }, 30000)

  test('dismissTo a tab, with no tab bar\'s screen in the stack, takes the place of the screen on top', async () => {
    configureRoutes([...ROUTES, ...GATES])
    const tree = mountNavigation('settings')
    await heldCallsHaveRun()
    router.dismissTo('/media')
    await until(() => !screens().includes('settings'))
    expect(screens()).toEqual(['(tabs)'])
    expect(navigationRef.getRootState()?.routes[0]?.params).toEqual({ screen: 'media', params: {} })
    tree.unmount()
  }, 30000)

  test('the not-found screen\'s own href opens no second copy of it either', async () => {
    configureRoutes([...ROUTES, ...NOT_FOUND])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/nowhere')
    const shown = navigationRef.getRootState()?.routes[1]?.key
    router.push('/+not-found')
    expect(screens()).toEqual(['(tabs)', '+not-found'])
    router.replace('/+not-found')
    await pause(HELD_CALLS_DONE_MS)
    expect(screens()).toEqual(['(tabs)', '+not-found'])
    expect(navigationRef.getRootState()?.routes[1]?.key).toBe(shown)
    tree.unmount()
  }, 30000)

  test('a catch-all takes one segment or more, and never none', () => {
    configureRoutes([{ name: 'docs/[...slug]' }])
    expect(resolveHref('/docs/a')?.params).toEqual({ slug: ['a'] })
    expect(resolveHref('/docs/a/b/c')?.params).toEqual({ slug: ['a', 'b', 'c'] })
    expect(resolveHref('/docs')).toBeUndefined()
    expect(resolveHref('/docs/a/%E0%A4')).toBeUndefined()
  })

  test('a catch-all is matched after the routes that name more of the path, in whatever order they are registered', () => {
    const names = ['[...rest]', '[owner]/[repo]', 'docs/[...slug]', 'units/[id]']
    for (const order of [names, [...names].reverse()]) {
      configureRoutes(order.map(name => ({ name: name })))
      expect(resolveHref('/units/7')?.route.name).toBe('units/[id]')
      expect(resolveHref('/someone/something')?.route.name).toBe('[owner]/[repo]')
      expect(resolveHref('/docs/a/b')?.route.name).toBe('docs/[...slug]')
      expect(resolveHref('/a/b/c')?.route.name).toBe('[...rest]')
    }
  })

  test('two catch-alls whose segments only read the same joined are two screens', async () => {
    configureRoutes([...ROUTES, { name: 'docs/[...slug]' }])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/docs/a%2Fb/c')
    router.push('/settings')
    router.dismissTo('/docs/a/b/c')
    await until(() => !screens().includes('settings'))
    expect(navigationRef.getRootState()?.routes.map(route => route.params)).toEqual([undefined, { slug: ['a/b', 'c'] }, { slug: ['a', 'b', 'c'] }])
    router.push('/settings')
    router.dismissTo('/docs/a%2Fb/c')
    expect(navigationRef.getRootState()?.routes.map(route => route.params)).toEqual([undefined, { slug: ['a/b', 'c'] }])
    tree.unmount()
  }, 30000)

  test('after an early dismissTo that replaces, the next call waits for the old screen to be out', async () => {
    // On Android nothing but a replace is waited for.
    Platform.OS = 'android'
    try {
      router.push('/units/7')
      router.dismissTo('/settings')
      router.push('/units/9')
      const tree = mountNavigation()
      await until(() => screens().includes('settings'))
      expect(screens()).toEqual(['(tabs)', 'units/[id]', 'settings'])
      await until(() => screens().at(-1) === 'units/[id]')
      expect(screens()).toEqual(['(tabs)', 'settings', 'units/[id]'])
      tree.unmount()
    } finally {
      Platform.OS = 'ios'
    }
  }, 30000)

  test('after an early replace that goes back to the tabs, the next call does not wait', async () => {
    configureRoutes([...ROUTES, ...GATES])
    Platform.OS = 'android'
    try {
      router.push('/settings')
      router.replace('/media')
      router.push('/units/7')
      const tree = mountNavigation()
      await until(() => navigationRef.getRootState()?.routes[0]?.params !== undefined)
      // Nothing was left to take out: the push had run by the time the tab could be looked at.
      expect(screens()).toEqual(['(tabs)', 'units/[id]'])
      tree.unmount()
    } finally {
      Platform.OS = 'ios'
    }
  }, 30000)

  test('a link that arrives in the background opens once the app is back, and once only', async () => {
    const tree = mountNavigation()
    await heldCallsHaveRun()
    watchLinks()
    setAppState('background')
    sendLink('nitroapp://units/7')
    router.push('/settings')
    expect(screens()).toEqual(['(tabs)'])
    setAppState('active')
    expect(screens()).toEqual(['(tabs)', 'units/[id]'])
    await heldCallsHaveRun()
    expect(screens()).toEqual(['(tabs)', 'units/[id]', 'settings'])
    tree.unmount()
  }, 30000)

  test('a Redirect outside a screen that is gone before navigation mounts redirects nowhere', async () => {
    const outside = mountTree(createElement(Redirect, { href: '/settings' }))
    outside.unmount()
    const tree = mountNavigation()
    await heldCallsHaveRun()
    expect(screens()).toEqual(['(tabs)'])
    tree.unmount()

    // One that is still there replaces the first screen.
    const staying = mountTree(createElement(Redirect, { href: '/settings' }))
    const next = mountNavigation()
    await until(() => screens().includes('settings') && !screens().includes('(tabs)'))
    next.unmount()
    staying.unmount()
  }, 30000)

  test('a Redirect that goes nowhere asks once each time its screen comes to the front', async () => {
    configureRoutes([...ROUTES, { name: 'lost-gate' }])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    const first = await warningsOf(async () => {
      router.push('/lost-gate')
      await pause(100)
    })
    expect(first).toEqual(['[router] no route matches /nowhere'])
    expect(screens()).toEqual(['(tabs)', 'lost-gate'])

    router.push('/settings')
    await pause(50)
    const again = await warningsOf(async () => {
      router.back()
      await pause(100)
    })
    expect(again).toEqual(['[router] no route matches /nowhere'])
    tree.unmount()
  }, 30000)

  test('dismissAll with nothing to dismiss dispatches nothing, and still empties a stack inside the first screen', async () => {
    configureRoutes([...ROUTES, ...SECTION])
    const actions: string[] = []
    const tree = mountNavigation('section')
    await warningsOf(async () => {
      await until(() => navigationRef.getRootState()?.routes[0]?.state !== undefined)
      await heldCallsHaveRun()
    })
    const errors: string[] = []
    const error = console.error
    console.error = (message: unknown) => {
      errors.push(String(message))
    }
    try {
      const stopWatching = navigationRef.addListener('__unsafe_action__', event => {
        actions.push(event.data.action.type)
      })
      router.dismissAll()
      expect(errors).toEqual([])
      expect(actions).toEqual([])

      const inner = () => navigationRef.getRootState()?.routes[0]?.state?.routes.map(route => route.name)
      navigationRef.dispatch(ReactNavigationCore.StackActions.push('section-page'))
      expect(inner()).toEqual(['section', 'section-page'])
      router.dismissAll()
      expect(inner()).toEqual(['section'])
      stopWatching()
    } finally {
      console.error = error
    }
    tree.unmount()
  }, 30000)

  test('two replaces close together leave one listener on the theme store at a time', async () => {
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/units/7')
    themeColors = {}
    router.replace('/units/8')
    themeColors = { background: '#111111' }
    router.replace('/units/9')
    themeColors = { background: '#222222' }
    let most = 0
    await until(() => {
      most = Math.max(most, themeListeners)
      return screens().length === 2
    })
    most = Math.max(most, themeListeners)
    expect(most).toBe(1)
    await until(() => themeListeners === 0)
    tree.unmount()
  }, 30000)

  test('a replace that opened nothing leaves the screen it was made from alone', async () => {
    // A route the navigator has no screen for.
    configureRoutes([...ROUTES, { name: 'unregistered' }])
    const tree = mountNavigation()
    await heldCallsHaveRun()
    router.push('/units/7')
    const error = console.error
    console.error = () => {}
    try {
      router.replace('/unregistered')
    } finally {
      console.error = error
    }
    // A later push must not be taken for the replace's new screen.
    router.push('/settings')
    await pause(HELD_CALLS_DONE_MS)
    expect(screens()).toEqual(['(tabs)', 'units/[id]', 'settings'])
    tree.unmount()
  }, 30000)

  test('links are watched again after a reset, so each test starts from none', async () => {
    watchLinks()
    watchLinks()
    expect(urlListeners.size).toBe(1)
    resetLinksForTests()
    expect(urlListeners.size).toBe(0)
    watchLinks()
    expect(urlListeners.size).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// 5. WebView shim
// ---------------------------------------------------------------------------

describe('react-native-webview shim', () => {
  test('exports WebView as both named and default export and resolves uri/html sources', () => {
    expect(loaded.webViewMod.default).toBe(WebView)
    expect(resolveWebViewSource({ uri: 'https://example.com/docs' })).toEqual({
      uri: 'https://example.com/docs',
      html: undefined,
      baseUrl: undefined,
    })
    expect(resolveWebViewSource({ html: '<h1>Hello</h1>', baseUrl: 'https://example.com' })).toEqual({
      uri: undefined,
      html: '<h1>Hello</h1>',
      baseUrl: 'https://example.com',
    })
    expect(resolveWebViewSource({ html: '<p>Plain</p>' })).toEqual({
      uri: undefined,
      html: '<p>Plain</p>',
      baseUrl: undefined,
    })
    expect(resolveWebViewSource(undefined)).toEqual({
      uri: undefined,
      html: undefined,
      baseUrl: undefined,
    })
  })

  test('forwards WebView props, wraps nativeEvent onMessage/onLoadStart/onError, and wires ref methods', () => {
    const messages: string[] = []
    const loadStarts: string[] = []
    const errors: number[] = []
    let handle: import('../src/shims/react-native-webview').WebViewHandle | null = null

    function Harness() {
      const ref = useRef<import('../src/shims/react-native-webview').WebViewHandle | null>(null)
      return createElement(WebView, {
        ref: (value: import('../src/shims/react-native-webview').WebViewHandle | null) => {
          ref.current = value
          handle = value
        },
        source: { html: '<p>Hi</p>', baseUrl: 'https://app.example' },
        javaScriptEnabled: true,
        allowsBackForwardNavigationGestures: true,
        userAgent: 'TemplateNitro/1.0',
        onMessage: event => messages.push(event.nativeEvent.data),
        onLoadStart: event => loadStarts.push(event.nativeEvent.url),
        onError: event => errors.push(event.nativeEvent.code),
      })
    }

    const mounted = mountTree(createElement(Harness))
    expect(lastWebViewProps?.html).toBe('<p>Hi</p>')
    expect(lastWebViewProps?.baseUrl).toBe('https://app.example')
    expect(lastWebViewProps?.allowsBackForwardNavigationGestures).toBe(true)
    expect(lastWebViewProps?.userAgent).toBe('TemplateNitro/1.0')

    ;(lastWebViewProps?.onMessage as (data: string) => void)('{"ok":true}')
    ;(lastWebViewProps?.onLoadStart as (ev: unknown) => void)({
      url: 'https://app.example',
      title: 'App',
      loading: true,
      canGoBack: false,
      canGoForward: false,
    })
    ;(lastWebViewProps?.onError as (ev: unknown) => void)({
      url: 'https://app.example',
      code: -1009,
      description: 'offline',
    })

    expect(messages).toEqual(['{"ok":true}'])
    expect(loadStarts).toEqual(['https://app.example'])
    expect(errors).toEqual([-1009])

    handle!.injectJavaScript('window.x = 1;')
    handle!.goBack()
    handle!.goForward()
    handle!.reload()
    expect(webViewInvocations).toEqual(['inject:window.x = 1;', 'goBack', 'goForward', 'reload'])
    mounted.unmount()
  })
})

// ---------------------------------------------------------------------------
// 6. expo-localization multi-locale parsing
// ---------------------------------------------------------------------------

describe('expo-localization multi-locale parsing', () => {
  test('parseLocaleTags parses ordered BCP-47 tags, script tags, UN M.49 regions, RTL, and deduplicates', () => {
    const locales = parseLocaleTags(['en-US', 'es-419', 'zh-Hans-CN', 'ar-EG', 'fr_CA', 'EN-us', ''])
    expect(locales.map(l => l.languageTag)).toEqual(['en-US', 'es-419', 'zh-Hans-CN', 'ar-EG', 'fr-CA'])
    expect(locales.map(l => l.languageCode)).toEqual(['en', 'es', 'zh', 'ar', 'fr'])
    expect(locales.map(l => l.regionCode)).toEqual(['US', '419', 'CN', 'EG', 'CA'])
    expect(locales.map(l => l.textDirection)).toEqual(['ltr', 'ltr', 'ltr', 'rtl', 'ltr'])
    expect(parseLocaleTag('de-DE').decimalSeparator).toBe(',')
  })

  test('getLocales reads full ordered list from getPreferredLocales and falls back gracefully on error', () => {
    preferredLocalesResult = ['ja-JP', 'en-US', 'he-IL']
    const fromHost = getLocales()
    expect(fromHost.map(l => l.languageTag)).toEqual(['ja-JP', 'en-US', 'he-IL'])
    expect(fromHost[2]?.textDirection).toBe('rtl')

    preferredLocalesShouldThrow = true
    const fallback = getLocales()
    expect(fallback.length).toBeGreaterThanOrEqual(1)
    expect(fallback[0]?.languageCode).toBeTruthy()
  })
})

// ---------------------------------------------------------------------------
// 7. StatusBar style mapping & stacking, and TextInput multiline layout
// ---------------------------------------------------------------------------

describe('StatusBar style mapping and TextInput multiline layout', () => {
  test('mapStatusBarStyle maps RN barStyle values and StatusBar.setBarStyle forwards to app-host', () => {
    expect(mapStatusBarStyle('light-content')).toBe('light')
    expect(mapStatusBarStyle('dark-content')).toBe('dark')
    expect(mapStatusBarStyle('default')).toBe('auto')
    expect(mapStatusBarStyle(undefined)).toBe('auto')

    StatusBar.setBarStyle('light-content', true)
    StatusBar.setBarStyle('dark-content')
    StatusBar.setBarStyle('default')
    expect(statusBarCalls).toEqual(['light', 'dark', 'auto'])
  })

  test('StatusBar mounts, stacks light-content over dark-content, and restores on unmount', () => {
    const mounted = mountTree(
      createElement(
        React.Fragment,
        null,
        createElement(StatusBar, { barStyle: 'dark-content' }),
        createElement(StatusBar, { barStyle: 'light-content' }),
      ),
    )
    expect(statusBarCalls).toEqual(['dark', 'light'])

    // Closing MediaViewer unmounts the top light-content bar -> restores dark-content underneath.
    mounted.rerender(createElement(StatusBar, { barStyle: 'dark-content' }))
    expect(statusBarCalls).toEqual(['dark', 'light', 'dark'])

    // Unmounting the last StatusBar restores 'auto'.
    mounted.unmount()
    expect(statusBarCalls).toEqual(['dark', 'light', 'dark', 'auto'])
  })

  test('multilineLayout adds bottom breathing room and respects numberOfLines when height is unset', () => {
    const padded = multilineLayout({ paddingVertical: 4 }, { fontSize: 14 }, undefined)
    expect(padded.paddingBottom).toBe(10)
    expect(padded.minHeight).toBeUndefined()

    const withRows = multilineLayout({ paddingTop: 6, paddingBottom: 4 }, { fontSize: 14 }, 4)
    expect(withRows.paddingBottom).toBe(10)
    expect(withRows.minHeight).toBe(4 * Math.ceil(14 * 1.4) + 6 + 10)

    const withExplicitMin = multilineLayout({ paddingVertical: 4, minHeight: 88 }, { fontSize: 14 }, 4)
    expect(withExplicitMin.minHeight).toBe(88)
    expect(withExplicitMin.paddingBottom).toBe(10)
  })
})
