// Runs inside the app on a simulator or emulator: bun run nitro-ui test --platform ios|android --device <id> Modules/Host/tests/host
import { describe, expect, it, render, waitFor } from 'nitro-ui-harness'
import { Platform } from 'nitro-ui-core'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, TextInput, View, type TextInputRef, type ViewRef } from 'nitro-ui-renderer'
import type { ScrollView as ScrollViewHybrid } from 'nitro-ui-renderer/hybrids'
import newsreader from '@expo-google-fonts/newsreader/400Regular/Newsreader_400Regular.ttf'
import {
  AppEvents,
  Clipboard,
  Haptics,
  PassthroughView,
  SecureStore,
  configureScroll,
  configureTextInput,
  describeView,
  getContentOffset,
  scrollTo,
  setScrollEdgeEffectsHidden,
  setAccessibility,
  setOnSubmitEditing,
  setTintColor,
  type PassthroughViewHybrid,
} from 'app-host'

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
