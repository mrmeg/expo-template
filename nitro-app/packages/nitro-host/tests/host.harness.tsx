// Runs inside the app on a simulator or emulator: bun run nitro-ui test --platform ios|android --device <id> Modules/Host/tests/host
import { describe, expect, it, render, waitFor } from 'nitro-ui-harness'
import { Platform } from 'nitro-ui-core'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, TextInput, View, type TextInputRef, type ViewRef } from 'nitro-ui-renderer'
import type { Label as LabelHybrid, ScrollView as ScrollViewHybrid } from 'nitro-ui-renderer/hybrids'
import newsreader from '@expo-google-fonts/newsreader/400Regular/Newsreader_400Regular.ttf'
import {
  AppEvents,
  Clipboard,
  CrashHandler,
  FileSystem,
  Haptics,
  MediaPlayer,
  MediaProcessing,
  PassthroughView,
  SecureStore,
  VideoSurfaceView,
  WebViewHost,
  clearHeaderButtons,
  clearScrollRefreshControl,
  clearTextFormatting,
  configureScroll,
  configureText,
  configureTextInput,
  describeView,
  getContentOffset,
  getPreferredLocales,
  scrollTo,
  setAccessibility,
  setHeaderButtons,
  setOnSubmitEditing,
  setScrollEdgeEffectsHidden,
  setScrollRefreshControl,
  setStatusBarStyle,
  setTintColor,
  type MediaPlayerState,
  type PassthroughViewHybrid,
  type VideoSurfaceViewHybrid,
  type WebViewHostHybrid,
  type WebViewNavigationEvent,
} from '@mrmeg/nitro-host'

const ios = Platform.OS === 'ios'

async function mount<T>(element: (ref: (value: T | null) => void) => React.ReactElement): Promise<T> {
  let captured: T | null = null
  await render(element((value) => { if (value !== null) captured = value }))
  await waitFor(() => expect(captured).not.toBeNull())
  return captured as unknown as T
}

describe('setAccessibility', () => {
  it('sets identifier, label, hint, role and state', async () => {
    const view = await mount<ViewRef>((ref) => <View ref={ref} layout={{ width: 100, height: 40 }} />)
    setAccessibility(view, { identifier: 'save-button', label: 'Save', hint: 'Saves the form', role: 'button', selected: true, disabled: true, value: '3 of 5' })
    const description = describeView(view)
    console.log('a11y button', JSON.stringify(description))
    expect(description.identifier).toBe('save-button')
    expect(description.label).toBe('Save')
    expect(description.hint).toBe('Saves the form')
    expect(description.value).toBe('3 of 5')
    if (ios) {
      expect(description.isAccessibilityElement).toBe(true)
      expect(description.traits).toEqual(expect.arrayContaining(['button', 'selected', 'notEnabled']))
    } else {
      expect(description.nodeClassName).toBe('android.widget.Button')
      expect(description.selected).toBe(true)
      expect(description.enabled).toBe(false)
    }
  })

  it('maps every role', async () => {
    const view = await mount<ViewRef>((ref) => <View ref={ref} layout={{ width: 100, height: 40 }} />)
    const roles = ['button', 'link', 'header', 'image', 'text', 'switch', 'checkbox', 'radio', 'tab', 'adjustable', 'none'] as const
    const results: Record<string, unknown> = {}
    for (const role of roles) {
      setAccessibility(view, { role: role, label: role, checked: role === 'switch' || role === 'checkbox' || role === 'radio' ? true : undefined })
      const description = describeView(view)
      results[role] = ios ? description.traits : [description.nodeClassName, description.roleDescription, description.heading, description.checkable, description.checked]
    }
    console.log('roles', JSON.stringify(results))
    if (ios) {
      expect(results.button).toEqual(['button'])
      expect(results.link).toEqual(['link'])
      expect(results.header).toEqual(['header'])
      expect(results.image).toEqual(['image'])
      expect(results.text).toEqual(['text'])
      expect(results.adjustable).toEqual(['adjustable'])
      expect(results.none).toEqual([])
    } else {
      expect(results.link).toEqual(['android.widget.Button', 'Link', false, false, false])
      expect(results.header).toEqual(['android.widget.TextView', 'Heading', true, false, false])
      // JSONObject drops a null value, so a missing role description reads back as undefined.
      expect(results.switch).toEqual(['android.widget.Switch', undefined, false, true, true])
      expect(results.checkbox).toEqual(['android.widget.CheckBox', undefined, false, true, true])
      expect(results.radio).toEqual(['android.widget.RadioButton', undefined, false, true, true])
      expect(results.adjustable).toEqual(['android.widget.SeekBar', undefined, false, false, false])
    }
  })

  it('replaces the previous state and hides', async () => {
    const view = await mount<ViewRef>((ref) => <View ref={ref} layout={{ width: 100, height: 40 }} />)
    setAccessibility(view, { identifier: 'a', label: 'A', role: 'button' })
    setAccessibility(view, { hidden: true })
    const description = describeView(view)
    expect(description.identifier ?? null).toBeNull()
    expect(description.label ?? null).toBeNull()
    if (ios) {
      expect(description.accessibilityElementsHidden).toBe(true)
      expect(description.isAccessibilityElement).toBe(false)
    } else {
      expect(description.importantForAccessibility).toBe(4)
    }
  })
})

describe('configureTextInput', () => {
  it('sets keyboard, return key, capitalization, correction, autofill and colors', async () => {
    const input = await mount<TextInputRef>((ref) => <TextInput ref={ref} placeholder="Email" layout={{ width: 240, height: 44 }} />)
    configureTextInput(input, {
      keyboardType: 'email-address', returnKeyType: 'next', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email',
      color: 0x112233ff, placeholderColor: 0xff0000ff, selectionColor: 0x00ff00ff, textAlign: 'center',
    })
    const description = describeView(input)
    console.log('text input', JSON.stringify(description))
    expect(description.textColor).toBe('#112233FF')
    expect(description.placeholderColor).toBe('#FF0000FF')
    if (ios) {
      expect(description.keyboardType).toBe(7) // UIKeyboardType.emailAddress
      expect(description.returnKeyType).toBe(4) // UIReturnKeyType.next
      expect(description.autocapitalizationType).toBe(0)
      expect(description.autocorrectionType).toBe(1) // .no
      expect(description.textContentType).toBe('email')
      expect(description.tintColor).toBe('#00FF00FF')
      expect(description.textAlignment).toBe(1) // .center
    } else {
      expect(description.inputClass).toBe(1) // TYPE_CLASS_TEXT
      expect(description.inputVariation).toBe(0x20) // TYPE_TEXT_VARIATION_EMAIL_ADDRESS
      expect((description.inputFlags as number) & 0x80000).toBe(0x80000) // NO_SUGGESTIONS
      expect(description.imeAction).toBe(5) // IME_ACTION_NEXT
      expect(description.autofillHints).toEqual(['emailAddress'])
      expect(description.highlightColor).toBe('#00FF0066')
      expect((description.gravity as number) & 0x07).toBe(0x01) // CENTER_HORIZONTAL
    }
  })

  it('maps every keyboard type', async () => {
    const input = await mount<TextInputRef>((ref) => <TextInput ref={ref} layout={{ width: 240, height: 44 }} />)
    const types = ['default', 'email-address', 'numeric', 'number-pad', 'decimal-pad', 'phone-pad', 'url'] as const
    const results: Record<string, unknown> = {}
    for (const keyboardType of types) {
      configureTextInput(input, { keyboardType: keyboardType })
      const description = describeView(input)
      results[keyboardType] = ios ? description.keyboardType : description.inputType
    }
    console.log('keyboard types', JSON.stringify(results))
    if (ios) {
      // React Native's `numeric` on iOS is the decimal pad, so it shares 8 with `decimal-pad`.
      expect(results).toEqual({ default: 0, 'email-address': 7, numeric: 8, 'number-pad': 4, 'decimal-pad': 8, 'phone-pad': 5, url: 3 })
    } else {
      expect(results).toEqual({ default: 0x1, 'email-address': 0x21, numeric: 0x3002, 'number-pad': 0x2, 'decimal-pad': 0x2002, 'phone-pad': 0x3, url: 0x11 })
    }
  })

  it('switches secure entry without losing the font', async () => {
    const input = await mount<TextInputRef>((ref) => <TextInput ref={ref} defaultValue="hunter2" layout={{ width: 240, height: 44 }} />)
    configureTextInput(input, { secureTextEntry: true })
    let description = describeView(input)
    expect(description.secureTextEntry).toBe(true)
    if (!ios) {
      expect(description.inputVariation).toBe(0x80) // TYPE_TEXT_VARIATION_PASSWORD
      expect(description.typefaceIsMonospace).toBe(false)
    }
    configureTextInput(input, { secureTextEntry: false })
    description = describeView(input)
    expect(description.secureTextEntry).toBe(false)
    expect(input.text).toBe('hunter2')
  })

  it('sets the font size and a system weight through a label', async () => {
    // NitroUI's TextInput defaults to a fixed height of 44; without one it is measured from its font.
    const input = await mount<TextInputRef>((ref) => <TextInput ref={ref} layout={{ width: 240, height: undefined }} />)
    const before = input.getFrame().height
    configureTextInput(input, { fontSize: 60, fontWeight: 'bold' })
    const description = describeView(input)
    console.log('font', JSON.stringify(description))
    if (ios) {
      expect(description.fontSize).toBe(60)
      expect(String(description.fontName)).toContain('Bold')
    } else {
      expect(description.textSizePx as number).toBeCloseTo(60 * (description.density as number), 0)
    }
    // The input lays itself out again with the bigger font.
    await waitFor(() => expect(input.getFrame().height).toBeGreaterThan(before))
  })

  it('sets a font registered with NitroUI', async () => {
    const input = await mount<TextInputRef>((ref) => <TextInput ref={ref} defaultValue="Newsreader" layout={{ width: 240 }} />)
    // In a dev build, importing the file registers it with Fonts.registerFont, as the template's fonts are.
    configureTextInput(input, { fontName: newsreader, fontSize: 24 })
    const description = describeView(input)
    console.log('custom font', newsreader, JSON.stringify(description))
    if (ios) {
      expect(String(description.fontName)).toContain('Newsreader')
      expect(description.fontSize).toBe(24)
    } else {
      expect(description.typefaceIsDefault).toBe(false)
      expect(description.textSizePx as number).toBeCloseTo(24 * (description.density as number), 0)
    }
  })

  it('reports an unknown font', async () => {
    const input = await mount<TextInputRef>((ref) => <TextInput ref={ref} layout={{ width: 240 }} />)
    let error: unknown
    try {
      configureTextInput(input, { fontName: 'missing-font-for-test', fontSize: 20 })
    } catch (caught) {
      error = caught
    }
    console.log('missing font error', String(error))
    expect(String(error)).toMatch(/missing-font-for-test/)
  })

  it('makes the input read-only', async () => {
    const input = await mount<TextInputRef>((ref) => <TextInput ref={ref} layout={{ width: 240, height: 44 }} />)
    configureTextInput(input, { editable: false })
    expect(describeView(input).editable).toBe(false)
    expect(input.focus()).toBe(false)
    configureTextInput(input, { editable: true })
    expect(describeView(input).editable).toBe(true)
  })

  it('keeps the placeholder color after the placeholder changes', async () => {
    let input: TextInputRef | null = null
    const element = (placeholder: string) => <TextInput ref={(value) => { if (value) input = value }} placeholder={placeholder} layout={{ width: 240, height: 44 }} />
    const { rerender } = await render(element('First'))
    await waitFor(() => expect(input).not.toBeNull())
    configureTextInput(input!, { placeholderColor: 0x0000ffff })
    await rerender(element('Second'))
    const description = describeView(input!)
    expect(description.placeholder ?? 'Second').toBe('Second')
    expect(description.placeholderColor).toBe('#0000FFFF')
  })

  it('installs and removes a submit handler', async () => {
    const input = await mount<TextInputRef>((ref) => <TextInput ref={ref} layout={{ width: 240, height: 44 }} />)
    setOnSubmitEditing(input, () => {})
    expect(describeView(input).hasSubmitHandler).toBe(true)
    setOnSubmitEditing(input, undefined)
    expect(describeView(input).hasSubmitHandler).toBe(false)
  })
})

function scrollScene(ref: (value: ScrollViewHybrid | null) => void) {
  return (
    <ScrollView ref={ref} layout={{ flex: 0, width: 300, height: 300 }}>
      <ScrollViewContent layout={{ width: 900, height: 1500 }}>
        <View layout={{ width: 900, height: 1500 }} style={{ background: 'lightblue' }} />
      </ScrollViewContent>
    </ScrollView>
  )
}

describe('scroll view', () => {
  it('scrolls to an offset and reads it back', async () => {
    const scroll = await mount<ScrollViewHybrid>(scrollScene)
    scrollTo(scroll, 120, 400, false)
    // Android clamps to laid-out content, so right after mount the offset lands after the next layout pass.
    await waitFor(() => expect(getContentOffset(scroll)).toEqual({ x: expect.closeTo(120, 0), y: expect.closeTo(400, 0) }), { timeout: 3000 })
    scrollTo(scroll, 0, 600, true)
    await waitFor(() => expect(getContentOffset(scroll).y).toBeCloseTo(600, 0), { timeout: 3000 })
  })

  it('hides the scroll-edge effects', async () => {
    const scroll = await mount<ScrollViewHybrid>(scrollScene)
    setScrollEdgeEffectsHidden(scroll, { top: true, bottom: true })
    const description = describeView(scroll)
    console.log('edge effects', description.topEdgeEffectHidden, description.bottomEdgeEffectHidden)
    if (ios) {
      expect(description.topEdgeEffectHidden).toBe(true)
      expect(description.bottomEdgeEffectHidden).toBe(true)
      setScrollEdgeEffectsHidden(scroll, { top: false })
      expect(describeView(scroll).topEdgeEffectHidden).toBe(false)
    }
  })

  it('configures scrolling, bouncing, keyboard dismissal and paging', async () => {
    const scroll = await mount<ScrollViewHybrid>(scrollScene)
    configureScroll(scroll, { scrollEnabled: false, bounces: false, alwaysBounceVertical: true, keyboardDismissMode: 'on-drag', pagingEnabled: true })
    const description = describeView(scroll)
    console.log('scroll', JSON.stringify(description))
    expect(description.scrollEnabled).toBe(false)
    expect(description.pagingEnabled).toBe(true)
    if (ios) {
      expect(description.bounces).toBe(false)
      expect(description.alwaysBounceVertical).toBe(true)
      expect(description.keyboardDismissMode).toBe(1)
    } else {
      expect(description.overScrollModeVertical).toBe(2) // OVER_SCROLL_NEVER, since bounces is false
      expect(description.keyboardDismissMode).toBe('ON_DRAG')
    }
    configureScroll(scroll, { bounces: true })
    const after = describeView(scroll)
    expect(after.scrollEnabled).toBe(false)
    if (!ios) expect(after.overScrollModeVertical).toBe(0) // OVER_SCROLL_ALWAYS
  })
})

describe('PassthroughView', () => {
  it('lays out children like a View', async () => {
    let child: ViewRef | null = null
    const view = await mount<PassthroughViewHybrid>((ref) => (
      <PassthroughView ref={ref} layout={{ width: 200, height: 120, padding: 10, flexDirection: 'row' }}>
        <View layout={{ width: 50, height: 30 }} />
        <View ref={(value) => { if (value) child = value }} layout={{ flex: 1, height: 40 }} />
      </PassthroughView>
    ))
    await waitFor(() => expect(child).not.toBeNull())
    expect(view.getFrame()).toEqual(expect.objectContaining({ width: 200, height: 120 }))
    // Android snaps frames to whole pixels, so allow a pixel at its density.
    expect(child!.getFrame()).toEqual({ x: expect.closeTo(60, 0), y: expect.closeTo(10, 0), width: expect.closeTo(130, 0), height: expect.closeTo(40, 0) })
  })
})

describe('haptics', () => {
  it('plays every feedback without throwing', () => {
    for (const style of ['light', 'medium', 'heavy', 'soft', 'rigid'] as const) Haptics.impact(style)
    for (const type of ['success', 'warning', 'error'] as const) Haptics.notification(type)
    Haptics.selection()
  })
})

describe('clipboard', () => {
  it('round-trips a string', async () => {
    const text = `host clipboard ${Date.now()}`
    Clipboard.setString(text)
    await expect(Clipboard.getString()).resolves.toBe(text)
  })
})

describe('secure store', () => {
  it('writes, reads, overwrites and removes', async () => {
    const key = 'host-test-key'
    await SecureStore.removeItem(key)
    await expect(SecureStore.getItem(key)).resolves.toBeUndefined()
    await SecureStore.setItem(key, 'first secret')
    await expect(SecureStore.getItem(key)).resolves.toBe('first secret')
    await SecureStore.setItem(key, 'second secret ✓')
    await expect(SecureStore.getItem(key)).resolves.toBe('second secret ✓')
    await SecureStore.removeItem(key)
    await expect(SecureStore.getItem(key)).resolves.toBeUndefined()
  })

  it('keeps a value for the next run', async () => {
    // A later run of the same file reads what this one left, which proves the value survives a relaunch.
    const key = 'host-persisted-key'
    const previous = await SecureStore.getItem(key)
    console.log('persisted value from the previous run:', previous)
    await SecureStore.setItem(key, `written ${new Date().toISOString()}`)
  })
})

describe('setTintColor', () => {
  it('sets and clears the tint', async () => {
    const view = await mount<ViewRef>((ref) => <View ref={ref} layout={{ width: 10, height: 10 }} />)
    setTintColor(0xff3b30ff)
    const description = describeView(view)
    if (ios) expect(description.windowTintColor).toBe('#FF3B30FF')
    else expect(description.tint).toBe('#FF3B30FF')
    setTintColor(undefined)
    if (!ios) expect(describeView(view).tint ?? null).toBeNull()
  })
})

describe('app events', () => {
  it('reads the app as active while it is on screen', () => {
    expect(AppEvents.state).toBe('active')
  })

  it('gives the launch link as a string or nothing', () => {
    // The harness may start the app by a link or without one, so only the shape is checked.
    const url = AppEvents.getInitialURL()
    console.log('launch link:', url)
    expect(url === undefined || typeof url === 'string').toBe(true)
  })

  it('adds and removes listeners, more than one at a time', () => {
    const states: string[] = []
    const urls: string[] = []
    const removeFirst = AppEvents.addStateListener((state) => states.push(state))
    const removeSecond = AppEvents.addStateListener((state) => states.push(state))
    const removeLink = AppEvents.addURLListener((url) => urls.push(url))
    removeFirst()
    removeFirst()
    removeSecond()
    removeLink()
    // Nothing moved the app or opened a link, so nothing was delivered; the native callbacks were set and cleared.
    expect(states).toEqual([])
    expect(urls).toEqual([])
    expect(AppEvents.state).toBe('active')
  })
})

// Keeps a reference so the import is used on both platforms.
void TapGestureRecognizer
void Text

// Minimal valid 24x16 PNG for image probing and manipulation tests.
const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAABgAAAAQCAIAAACDRijCAAAACXBIWXMAAAABAAAAAQBPJcTWAAABe0lEQVR4nGOsY/jLgA3U/2OGs5mZEGr+MvxHiP9jgrNZsJpCBoAaNI/BAU1iH4qAI5xlz/APIezASDMXDVaDxBkuAMktTUpA8h+LOJDM3/gSSEoxnAWSJ5o1gCT3719AMqnpEViHHk4Xtbe0M/ybXVl3UVWdISFePCHBdcGC3UDxiV0TGH7OKKg9K8vIUFerW1tT29zSjOKiOgZQetkP5hyoZ2D4ncO8j4HBlsGGkWH7jpcHHXd7ejAweHxl+JrK3GjHwGBn8/+ffxPDwfqSdfUMzGBtHm8OZ+cE0zKwXV8wFBWZi/34tnDBZWRxU4ZDE9rSxb5/b25ehCy+Q8R2x4pXtHTRbgmG3ctOAsOIgR9F/DSDnXXVdRtQyrZhYDgCF1f6dhW7QWSA7OxsFINUNzEUFYfd4jna1/dUlg8U/dsF9YDRf+wkNzD6HzUjov/83x5Q9Nvh9lpf7yq3KOmiImnu33+AXEgiAoL8sgJggpzQbAxJkGiJaOrUqQDCyYH/MtCvUAAAAABJRU5ErkJggg=='

function decodeSamplePng(): ArrayBuffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const clean = SAMPLE_PNG_BASE64.replace(/=+$/, '')
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4))
  let byteIndex = 0
  for (let i = 0; i < clean.length; i += 4) {
    const a = alphabet.indexOf(clean[i]!)
    const b = alphabet.indexOf(clean[i + 1]!)
    const c = i + 2 < clean.length ? alphabet.indexOf(clean[i + 2]!) : 0
    const d = i + 3 < clean.length ? alphabet.indexOf(clean[i + 3]!) : 0
    out[byteIndex++] = (a << 2) | (b >> 4)
    if (i + 2 < clean.length) out[byteIndex++] = ((b & 15) << 4) | (c >> 2)
    if (i + 3 < clean.length) out[byteIndex++] = ((c & 3) << 6) | d
  }
  return out.buffer
}

describe('file system', () => {
  it('writes, stats, reads and deletes a file in cache', async () => {
    const cacheDir = FileSystem.cacheDirectory
    const docDir = FileSystem.documentDirectory
    expect(cacheDir.startsWith('file://')).toBe(true)
    expect(docDir.startsWith('file://')).toBe(true)

    const uri = `${cacheDir.replace(/\/+$/, '')}/host-fs-test-${Date.now()}.bin`
    const payload = new Uint8Array([0, 1, 2, 42, 127, 255])
    FileSystem.delete(uri)
    expect(FileSystem.stat(uri).exists).toBe(false)

    await FileSystem.writeBytes(uri, payload.buffer)
    const stat = FileSystem.stat(uri)
    expect(stat.exists).toBe(true)
    expect(stat.isDirectory).toBe(false)
    expect(stat.size).toBe(payload.byteLength)

    const readBack = new Uint8Array(await FileSystem.readBytes(uri))
    expect(Array.from(readBack)).toEqual(Array.from(payload))

    FileSystem.delete(uri)
    expect(FileSystem.stat(uri).exists).toBe(false)
  })

  it('rejects upload when the local file does not exist', async () => {
    const missing = `${FileSystem.cacheDirectory.replace(/\/+$/, '')}/missing-${Date.now()}.bin`
    let failed = false
    try {
      await FileSystem.upload('missing-test', {
        url: 'http://127.0.0.1:9/upload',
        fileUri: missing,
        method: 'PUT',
        contentType: 'application/octet-stream',
      })
    } catch {
      failed = true
    }
    expect(failed).toBe(true)
  })
})

describe('media processing', () => {
  it('probes dimensions and resizes/re-encodes an image to JPEG', async () => {
    const srcUri = `${FileSystem.cacheDirectory.replace(/\/+$/, '')}/host-sample-${Date.now()}.png`
    await FileSystem.writeBytes(srcUri, decodeSamplePng())
    try {
      const dims = await MediaProcessing.probeImageDimensions(srcUri)
      expect(dims).toEqual({ width: 24, height: 16 })

      const encoded = await MediaProcessing.manipulateImage({
        uri: srcUri,
        resizeWidth: 12,
        resizeHeight: 8,
        format: 'jpeg',
        compress: 0.85,
      })
      try {
        expect(encoded.width).toBe(12)
        expect(encoded.height).toBe(8)
        const stat = FileSystem.stat(encoded.uri)
        expect(stat.exists).toBe(true)
        expect(stat.size).toBeGreaterThan(0)
        const probed = await MediaProcessing.probeImageDimensions(encoded.uri)
        expect(probed).toEqual({ width: 12, height: 8 })
      } finally {
        FileSystem.delete(encoded.uri)
      }
    } finally {
      FileSystem.delete(srcUri)
    }
  })

  it('extracts a video thumbnail from bundled landscape.mp4', async () => {
    const thumb = await MediaProcessing.extractVideoThumbnail('bundled-media:landscape.mp4', 0.5)
    try {
      expect(thumb.width).toBe(640)
      expect(thumb.height).toBe(360)
      const stat = FileSystem.stat(thumb.uri)
      expect(stat.exists).toBe(true)
      expect(stat.size).toBeGreaterThan(100)
    } finally {
      FileSystem.delete(thumb.uri)
    }
  })
})

describe('media playback', () => {
  it('plays bundled video in VideoSurfaceView, advances time, seeks and pauses', async () => {
    const player = new MediaPlayer()
    let latest: MediaPlayerState = player.getState()
    player.setOnStateChange((state) => { latest = state })
    player.setTimeUpdateInterval(0.1)
    player.setMuted(true)
    player.load('bundled-media:landscape.mp4', undefined)

    try {
      const surface = await mount<VideoSurfaceViewHybrid>((ref) => (
        <VideoSurfaceView ref={ref} player={player} contentFit="contain" layout={{ width: 240, height: 135 }} />
      ))
      expect(surface.getFrame().width).toBeCloseTo(240, 0)

      await waitFor(() => expect(latest.status).toBe('readyToPlay'), { timeout: 8000 })
      expect(latest.duration).toBeGreaterThan(5)
      expect(latest.hasVideoTrack).toBe(true)
      expect(latest.videoWidth).toBe(640)
      expect(latest.videoHeight).toBe(360)

      player.play()
      await waitFor(() => {
        const s = player.getState()
        expect(s.playing).toBe(true)
        expect(s.currentTime).toBeGreaterThan(0.2)
      }, { timeout: 6000 })

      await player.seekTo(4.0)
      await waitFor(() => {
        expect(player.getState().currentTime).toBeGreaterThanOrEqual(3.5)
      }, { timeout: 4000 })

      player.pause()
      await waitFor(() => expect(player.getState().playing).toBe(false), { timeout: 4000 })
    } finally {
      player.release()
    }
  })

  it('plays bundled audio, advances time, seeks and pauses', async () => {
    const player = new MediaPlayer()
    let latest: MediaPlayerState = player.getState()
    player.setOnStateChange((state) => { latest = state })
    player.setTimeUpdateInterval(0.1)
    player.setMuted(true)
    player.load('bundled-media:tone.m4a', undefined)

    try {
      await waitFor(() => expect(latest.status).toBe('readyToPlay'), { timeout: 8000 })
      expect(latest.duration).toBeGreaterThan(15)

      player.play()
      await waitFor(() => {
        const s = player.getState()
        expect(s.playing).toBe(true)
        expect(s.currentTime).toBeGreaterThan(0.2)
      }, { timeout: 6000 })

      await player.seekTo(5.0)
      await waitFor(() => {
        expect(player.getState().currentTime).toBeGreaterThanOrEqual(4.5)
      }, { timeout: 4000 })

      player.pause()
      await waitFor(() => expect(player.getState().playing).toBe(false), { timeout: 4000 })
    } finally {
      player.release()
    }
  })

  it('reports an error state for a missing bundled media file', async () => {
    const player = new MediaPlayer()
    let latest: MediaPlayerState = player.getState()
    player.setOnStateChange((state) => { latest = state })
    player.load('bundled-media:missing-file.mp4', undefined)
    try {
      await waitFor(() => expect(latest.status).toBe('error'), { timeout: 5000 })
      expect(typeof latest.errorMessage).toBe('string')
      expect((latest.errorMessage ?? '').length).toBeGreaterThan(0)
    } finally {
      player.release()
    }
  })

  it('caps a portrait video surface to maxHeight with clipping enabled', async () => {
    const player = new MediaPlayer()
    let latest: MediaPlayerState = player.getState()
    player.setOnStateChange((state) => { latest = state })
    player.setMuted(true)
    player.load('bundled-media:portrait.mp4', undefined)

    try {
      const surface = await mount<VideoSurfaceViewHybrid>((ref) => (
        <View layout={{ width: 90, height: 160, maxHeight: 160, overflow: 'hidden' }}>
          <VideoSurfaceView
            ref={ref}
            player={player}
            contentFit="contain"
            layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
          />
        </View>
      ))
      await waitFor(() => expect(latest.status).toBe('readyToPlay'), { timeout: 8000 })
      expect(latest.hasVideoTrack).toBe(true)
      expect(latest.videoHeight).toBeGreaterThan(latest.videoWidth)

      const frame = surface.getFrame()
      expect(frame.height).toBeLessThanOrEqual(161)
      expect(frame.width).toBeLessThanOrEqual(91)

      const description = describeView(surface)
      expect(description.videoSurfaceClipped).toBe(true)
      expect(description.videoSurfaceHeight as number).toBeLessThanOrEqual(161)
    } finally {
      player.release()
    }
  })
})

describe('configureText', () => {
  it('applies letterSpacing, italic, underline, strikethrough and clears formatting', async () => {
    const label = await mount<LabelHybrid>((ref) => (
      <Text ref={ref} iosRenderer="label" fontSize={16} layout={{ width: 240 }}>
        Formatted label
      </Text>
    ))
    configureText(label, {
      letterSpacing: 2,
      italic: true,
      underline: true,
      strikethrough: true,
      lineHeight: 24,
      textAlign: 'center',
    })
    const formatted = describeView(label)
    console.log('formatted label', JSON.stringify(formatted))
    expect(formatted.letterSpacing).toBeCloseTo(2, 1)
    expect(formatted.italic).toBe(true)
    expect(formatted.underline).toBe(true)
    expect(formatted.strikethrough).toBe(true)
    expect(formatted.runCount).toBe(0)

    clearTextFormatting(label)
    const cleared = describeView(label)
    expect(cleared.italic).toBe(false)
    expect(cleared.underline).toBe(false)
    expect(cleared.strikethrough).toBe(false)
    expect(cleared.letterSpacing ?? null).toBeNull()
  })

  it('applies styled nested runs to a Label', async () => {
    const label = await mount<LabelHybrid>((ref) => (
      <Text ref={ref} iosRenderer="label" fontSize={16} layout={{ width: 260 }}>
        Placeholder
      </Text>
    ))
    configureText(label, {
      runs: [
        { text: 'Normal ' },
        { text: 'BoldItalic', fontWeight: 'bold', italic: true, color: 0xff3b30ff },
        { text: ' Underlined', underline: true, letterSpacing: 1.5 },
      ],
    })
    const description = describeView(label)
    console.log('rich runs label', JSON.stringify(description))
    expect(description.runCount).toBe(3)
    expect(description.italic).toBe(true)
    expect(description.underline).toBe(true)
    expect(description.text).toBe('Normal BoldItalic Underlined')
  })
})

describe('setScrollRefreshControl', () => {
  it('attaches, updates refreshing state and tint, and clears cleanly', async () => {
    const scroll = await mount<ScrollViewHybrid>(scrollScene)
    let triggered = 0
    setScrollRefreshControl(scroll, {
      refreshing: true,
      tintColor: 0x007affff,
      onRefresh: () => { triggered += 1 },
    })
    const active = describeView(scroll)
    console.log('refresh active', JSON.stringify(active))
    expect(active.hasRefreshControl).toBe(true)
    expect(active.refreshing).toBe(true)
    expect(active.refreshTintColor).toBe('#007AFFFF')

    setScrollRefreshControl(scroll, {
      refreshing: false,
      tintColor: 0x34c759ff,
      onRefresh: () => { triggered += 1 },
    })
    const idle = describeView(scroll)
    expect(idle.hasRefreshControl).toBe(true)
    expect(idle.refreshing).toBe(false)
    expect(idle.refreshTintColor).toBe('#34C759FF')

    clearScrollRefreshControl(scroll)
    const cleared = describeView(scroll)
    expect(cleared.hasRefreshControl).toBe(false)
    expect(cleared.refreshing).toBe(false)
    expect(triggered).toBe(0)
  })
})

describe('setHeaderButtons', () => {
  it('sets and clears right and left header buttons without throwing', async () => {
    const anchor = await mount<ViewRef>((ref) => <View ref={ref} layout={{ width: 120, height: 40 }} />)
    const pressed: string[] = []
    setHeaderButtons(
      anchor,
      'right',
      [
        { id: 'save', title: 'Save', tintColor: 0x007affff, accessibilityLabel: 'Save item' },
        { id: 'add', systemIcon: 'plus', disabled: true },
      ],
      (id) => { pressed.push(id) },
    )
    setHeaderButtons(
      anchor,
      'left',
      [{ id: 'cancel', title: 'Cancel' }],
      (id) => { pressed.push(id) },
    )

    const described = describeView(anchor)
    console.log('header buttons', JSON.stringify(described))
    expect((described.headerRightButtons as unknown[]).length).toBe(2)
    expect((described.headerLeftButtons as unknown[]).length).toBe(1)

    clearHeaderButtons(anchor, 'right')
    clearHeaderButtons(anchor, 'left')
    const after = describeView(anchor)
    expect((after.headerRightButtons as unknown[]).length).toBe(0)
    expect((after.headerLeftButtons as unknown[]).length).toBe(0)
    expect(pressed).toEqual([])
  })
})

describe('WebViewHost', () => {
  it('loads inline HTML, bridges postMessage, and executes injectJavaScript', async () => {
    const messages: string[] = []
    let loadStarted = false
    let loadEnded = false
    let lastNav: WebViewNavigationEvent | null = null

    const html = `<!doctype html>
      <html>
        <head><title>Host WebView</title></head>
        <body>
          <h1>Hello</h1>
          <script>window.ReactNativeWebView.postMessage('boot-ok');</script>
        </body>
      </html>`

    const webView = await mount<WebViewHostHybrid>((ref) => (
      <WebViewHost
        ref={ref}
        html={html}
        baseUrl="https://host.local/"
        javaScriptEnabled
        onLoadStart={() => { loadStarted = true }}
        onLoadEnd={(ev) => { loadEnded = true; lastNav = ev }}
        onNavigationStateChange={(ev) => { lastNav = ev }}
        onMessage={(data) => { messages.push(data) }}
        layout={{ width: 280, height: 180 }}
      />
    ))

    await waitFor(() => expect(loadEnded).toBe(true), { timeout: 8000 })
    expect(loadStarted).toBe(true)
    expect(lastNav).not.toBeNull()
    await waitFor(() => expect(messages).toContain('boot-ok'), { timeout: 6000 })

    webView.injectJavaScript("window.ReactNativeWebView.postMessage('injected-ok');")
    await waitFor(() => expect(messages).toContain('injected-ok'), { timeout: 6000 })

    const description = describeView(webView)
    expect(description.webViewJavaScriptEnabled).toBe(true)
  })
})

describe('CrashHandler', () => {
  it('installs idempotently, reads a pending crash report, and clears it', async () => {
    CrashHandler.install()
    CrashHandler.install()
    CrashHandler.clearPendingReport()
    expect(CrashHandler.getPendingReport()).toBeUndefined()

    const reportUri = `${FileSystem.cacheDirectory.replace(/\/+$/, '')}/nitro_host_last_crash.json`
    const sample = JSON.stringify({
      platform: ios ? 'ios' : 'android',
      name: 'SyntheticCrash',
      reason: 'harness check',
      stack: 'frame0\nframe1',
      timestamp: Date.now(),
    })
    const bytes = new Uint8Array(sample.length)
    for (let i = 0; i < sample.length; i++) bytes[i] = sample.charCodeAt(i)
    await FileSystem.writeBytes(reportUri, bytes.buffer)

    try {
      const pending = CrashHandler.getPendingReport()
      expect(typeof pending).toBe('string')
      const parsed = JSON.parse(pending!) as Record<string, unknown>
      expect(parsed.name).toBe('SyntheticCrash')
      expect(parsed.reason).toBe('harness check')
    } finally {
      CrashHandler.clearPendingReport()
    }
    expect(CrashHandler.getPendingReport()).toBeUndefined()
  })
})

describe('setStatusBarStyle', () => {
  it('switches status bar appearance between light, dark and auto', async () => {
    const view = await mount<ViewRef>((ref) => <View ref={ref} layout={{ width: 10, height: 10 }} />)
    try {
      setStatusBarStyle('light')
      const lightDesc = describeView(view)
      expect(lightDesc.statusBarStyle).toBe('light')
      if (!ios) expect(lightDesc.isAppearanceLightStatusBars).toBe(false)

      setStatusBarStyle('dark')
      const darkDesc = describeView(view)
      expect(darkDesc.statusBarStyle).toBe('dark')
      if (!ios) expect(darkDesc.isAppearanceLightStatusBars).toBe(true)

      setStatusBarStyle('auto')
      expect(describeView(view).statusBarStyle).toBe('auto')
    } finally {
      setStatusBarStyle('auto')
    }
  })
})

describe('getPreferredLocales', () => {
  it('returns an ordered non-empty list of BCP-47 device locale tags', () => {
    const locales = getPreferredLocales()
    console.log('preferred locales', JSON.stringify(locales))
    expect(Array.isArray(locales)).toBe(true)
    expect(locales.length).toBeGreaterThan(0)
    for (const tag of locales) {
      expect(typeof tag).toBe('string')
      expect(tag.length).toBeGreaterThanOrEqual(2)
    }
  })
})
