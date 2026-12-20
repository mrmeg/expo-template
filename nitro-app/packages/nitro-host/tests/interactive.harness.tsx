// Needs someone (or agent-device) to work the screen, so the default run leaves it out:
// bun run nitro-ui test --platform ios|android --device <id> --test-timeout 900000 Modules/Host/tests/interactive
// Each step shows what to do in the "Step" line and passes when the device reports the expected result.
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { describe, expect, it, render, waitFor } from 'nitro-ui-harness'
import { Platform } from 'nitro-ui-core'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, TextInput, View, type TextInputRef, type ViewRef } from 'nitro-ui-renderer'
import type { ScrollView as ScrollViewHybrid } from 'nitro-ui-renderer/hybrids'
import { NavigationContainer, createBottomTabNavigator, createStackNavigator, useNavigation, type StackNavigationProp } from 'nitro-ui-navigation'
import {
  Haptics,
  PassthroughView,
  configureScroll,
  configureTextInput,
  getContentOffset,
  setAccessibility,
  setOnSubmitEditing,
  setTintColor,
  showAlert,
  type AccessibilityOptions,
} from '@mrmeg/nitro-host'

const STEP_TIMEOUT = 600_000
const blocksTouches = Platform.OS === 'ios'
const PAGE = 160

type Results = {
  submitted?: string
  behindTaps: number
  childTaps: number
  blockedTaps: number
  alertIndex?: number
  pageOffset?: number
  hapticTaps: number
  done: boolean
}

function useTap(handler: () => void) {
  const latest = useRef(handler)
  latest.current = handler
  return useMemo(() => {
    const gesture = new TapGestureRecognizer()
    gesture.onTap = () => latest.current()
    return [gesture]
  }, [])
}

function Labeled(props: { a11y: AccessibilityOptions; onTap: () => void; text: string; background: string; layout?: object }) {
  const ref = useRef<ViewRef>(null)
  const gestures = useTap(props.onTap)
  useLayoutEffect(() => {
    if (ref.current) setAccessibility(ref.current, props.a11y)
  })
  return (
    <View ref={ref} gestureRecognizers={gestures} style={{ background: props.background, cornerRadius: 8 }} layout={{ padding: 10, marginVertical: 4, ...props.layout }}>
      <Text color="white">{props.text}</Text>
    </View>
  )
}

function Controls(props: { results: Results; onChange: () => void }) {
  const { results, onChange } = props
  const [step, setStep] = useState('Type "hello" in Email and press return')
  const header = useRef<ViewRef>(null)
  const email = useRef<TextInputRef>(null)
  const password = useRef<TextInputRef>(null)
  const scroll = useRef<ScrollViewHybrid>(null)
  const passthrough = useRef<ViewRef>(null)
  useLayoutEffect(() => {
    setAccessibility(header.current!, { identifier: 'host-header', role: 'header', label: 'Host module checks' })
    const input = email.current!
    setAccessibility(input, { identifier: 'host-email', label: 'Email address', hint: 'Enter your email' })
    configureTextInput(input, {
      keyboardType: 'email-address', returnKeyType: 'done', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email',
      color: 0x0040ddff, placeholderColor: 0xd70015ff, selectionColor: 0xff9500ff, fontSize: 22,
    })
    setOnSubmitEditing(input, (text) => {
      results.submitted = text
      setStep('Tap "Behind" (left of the overlay child), then "Overlay child", then "Blocked"')
      onChange()
    })
    setAccessibility(password.current!, { identifier: 'host-password', label: 'Password' })
    configureTextInput(password.current!, { secureTextEntry: true, autoComplete: 'password', returnKeyType: 'go' })
    setAccessibility(passthrough.current!, { identifier: 'host-passthrough' })
    configureScroll(scroll.current!, { pagingEnabled: true, keyboardDismissMode: 'on-drag', bounces: false })
    setAccessibility(scroll.current!, { identifier: 'host-scroll' })
  }, [])
  const advance = () => {
    if (results.behindTaps > 0 && results.childTaps > 0 && (results.blockedTaps === 0 || !blocksTouches)) setStep('Tap "Show alert" and choose "Delete"')
    onChange()
  }
  return (
    <View layout={{ flex: 1, paddingTop: 60, paddingHorizontal: 16 }} style={{ background: 'white' }}>
      <View ref={header}><Text fontSize={20}>Host module checks</Text></View>
      <Text color="#444444">{`Step: ${step}`}</Text>
      <Text color="#444444">{`Submitted: ${results.submitted ?? '-'} | Behind: ${results.behindTaps} | Child: ${results.childTaps} | Blocked: ${results.blockedTaps} | Alert: ${results.alertIndex ?? '-'} | Page: ${results.pageOffset ?? '-'}`}</Text>
      <TextInput ref={email} placeholder="Email" layout={{ height: 44, marginTop: 8 }} style={{ borderColor: '#999999' }} />
      <TextInput ref={password} placeholder="Password" defaultValue="secret" layout={{ height: 44, marginTop: 4 }} />
      <View layout={{ height: 64, marginTop: 8 }}>
        <Labeled a11y={{ identifier: 'host-behind', label: 'Behind', role: 'button' }} text="Behind" background="#34c759" layout={{ position: 'absolute', left: 0, top: 0, width: 150, height: 56 }}
          onTap={() => { results.behindTaps += 1; advance() }} />
        <PassthroughView ref={passthrough} layout={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'flex-end' }}>
          <Labeled a11y={{ identifier: 'host-overlay-child', label: 'Overlay child', role: 'button' }} text="Overlay child" background="#007aff" layout={{ width: 150, height: 56, marginVertical: 0 }}
            onTap={() => { results.childTaps += 1; advance() }} />
        </PassthroughView>
      </View>
      <View layout={{ height: 64 }}>
        <Labeled a11y={{ identifier: 'host-blocked', label: 'Blocked', role: 'button' }} text="Blocked (under a plain View)" background="#8e8e93" layout={{ position: 'absolute', left: 0, top: 0, width: 260, height: 56 }}
          onTap={() => { results.blockedTaps += 1; advance() }} />
        <View layout={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      </View>
      <View layout={{ flexDirection: 'row' }}>
        <Labeled a11y={{ identifier: 'host-alert', label: 'Show alert', role: 'button' }} text="Show alert" background="#ff3b30" layout={{ marginRight: 8 }}
          onTap={() => {
            showAlert({ title: 'Delete draft?', message: 'This cannot be undone.', buttons: [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive' }, { text: 'Keep' }] })
              .then((index) => {
                results.alertIndex = index
                setStep('Focus Email, then swipe up on the pages: the keyboard closes and the pages snap')
                onChange()
              })
          }} />
        <Labeled a11y={{ identifier: 'host-haptic', label: 'Haptic', role: 'button' }} text="Haptic" background="#5856d6"
          onTap={() => { Haptics.impact('heavy'); Haptics.notification('success'); Haptics.selection(); results.hapticTaps += 1; onChange() }} />
      </View>
      <ScrollView ref={scroll} layout={{ flex: 0, height: PAGE, marginTop: 8 }}
        onScroll={() => {
          const offset = getContentOffset(scroll.current!).y
          if (Math.abs(offset / PAGE - Math.round(offset / PAGE)) < 0.01 && offset > 0) {
            results.pageOffset = offset
            onChange()
          }
        }}>
        <ScrollViewContent>
          {[1, 2, 3, 4, 5].map((page) => (
            <View key={page} layout={{ height: PAGE, justifyContent: 'center', alignItems: 'center' }} style={{ background: page % 2 === 0 ? '#ffd60a' : '#64d2ff' }}>
              <Text fontSize={24}>{`Page ${page}`}</Text>
            </View>
          ))}
        </ScrollViewContent>
      </ScrollView>
      <Labeled a11y={{ identifier: 'host-done', label: 'Done', role: 'button' }} text="Done" background="#000000"
        onTap={() => { results.done = true; onChange() }} />
    </View>
  )
}

describe('interactive', () => {
  it('controls', async () => {
    const results: Results = { behindTaps: 0, childTaps: 0, blockedTaps: 0, hapticTaps: 0, done: false }
    let refresh = () => {}
    function Screen() {
      const [, setVersion] = useState(0)
      refresh = () => setVersion((version) => version + 1)
      return <Controls results={results} onChange={() => refresh()} />
    }
    await render(<Screen />)
    await waitFor(() => expect(results.submitted).toBe('hello'), { timeout: STEP_TIMEOUT, interval: 250 })
    await waitFor(() => expect(results.behindTaps > 0 && results.childTaps > 0).toBe(true), { timeout: STEP_TIMEOUT, interval: 250 })
    await waitFor(() => expect(results.alertIndex).toBe(1), { timeout: STEP_TIMEOUT, interval: 250 })
    await waitFor(() => expect(results.pageOffset).toBeDefined(), { timeout: STEP_TIMEOUT, interval: 250 })
    await waitFor(() => expect(results.done).toBe(true), { timeout: STEP_TIMEOUT, interval: 250 })
    console.log('interactive results', JSON.stringify(results))
    // NitroUI's Android View takes a touch only when it has gestures (NitroViewGroup.dispatchTouchEvent), so there
    // a plain View lets taps through; on iOS it blocks them. PassthroughView passes them through on both.
    if (blocksTouches) expect(results.blockedTaps).toBe(0)
  }, STEP_TIMEOUT * 6)

  it('chrome tint', async () => {
    type Routes = { Home: undefined; Details: undefined }
    const Stack = createStackNavigator<Routes>()
    const Tab = createBottomTabNavigator()
    let done = false
    function Home() {
      const navigation = useNavigation<StackNavigationProp<Routes>>()
      return (
        <View layout={{ flex: 1, padding: 20, paddingTop: 120 }}>
          <Labeled a11y={{ identifier: 'host-open-details', label: 'Open details', role: 'button' }} text="Open details" background="#007aff" onTap={() => navigation.navigate('Details')} />
        </View>
      )
    }
    function Details() {
      return (
        <View layout={{ flex: 1, padding: 20, paddingTop: 120 }}>
          <Text>The back button should use the accent.</Text>
          <Labeled a11y={{ identifier: 'host-tint-done', label: 'Tint done', role: 'button' }} text="Done" background="#000000" onTap={() => { done = true }} />
        </View>
      )
    }
    function First() {
      return (
        <Stack.Navigator>
          <Stack.Screen name="Home" component={Home} />
          <Stack.Screen name="Details" component={Details} />
        </Stack.Navigator>
      )
    }
    function Second() {
      return <View layout={{ flex: 1 }}><Text>Second tab</Text></View>
    }
    setTintColor(0xaf52deff)
    await render(
      <NavigationContainer>
        <Tab.Navigator>
          <Tab.Screen name="First" component={First} options={{ tabBarIcon: Platform.select({ ios: { sfSymbol: 'house' }, android: undefined }) }} />
          <Tab.Screen name="Second" component={Second} options={{ tabBarIcon: Platform.select({ ios: { sfSymbol: 'gear' }, android: undefined }) }} />
        </Tab.Navigator>
      </NavigationContainer>,
    )
    await waitFor(() => expect(done).toBe(true), { timeout: STEP_TIMEOUT, interval: 250 })
    setTintColor(undefined)
  }, STEP_TIMEOUT)
})
