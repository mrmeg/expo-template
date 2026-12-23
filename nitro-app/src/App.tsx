/**
 * The app shell: what `app/_layout.tsx` and the `(main)` and `(tabs)` layouts
 * are in the Expo app.
 *
 * The providers, startup gate and onboarding gate are the template's own
 * (`client/features/app`). The navigators are NitroUI's: a native stack whose
 * first screen holds the native tab bar, with the same screen names as the
 * Expo app, so `router.push('/components/button')` lands on the same screen.
 */
import { Suspense, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ErrorInfo, type ReactNode } from 'react'
import { View } from 'react-native'
import { setTabBarColors, setTintColor } from '@mrmeg/nitro-host'
import { confirmUpdateReady } from 'nitro-updates'
import { createBottomTabNavigator, createStackNavigator, NavigationContainer } from 'nitro-ui-navigation'
import { useSafeAreaInsets } from 'nitro-ui-renderer'
import { QueryClientProvider } from '@tanstack/react-query'
import { initialLinkState, isRemovalPrevented, navigationRef, subscribeRemovalPrevented, syncLocation, watchLinks } from 'expo-router'
import { colors } from '@mrmeg/expo-ui/constants'
import { useResources, useTheme } from '@mrmeg/expo-ui/hooks'
import { InitialSchemeProvider, ScreenChromeContext, syncThemeFromEnvironment } from '@mrmeg/expo-ui/state'
import { UIProvider } from '@mrmeg/expo-ui/components/UIProvider'
import { registerIcons } from '@mrmeg/expo-ui/components/Icon'
import { ErrorBoundary } from '@mrmeg/expo-ui/components/ErrorBoundary'
import { appIcons } from '@/client/icons.generated'
import { TAB_ICONS } from '@/client/tabIcons.generated'
import Config from '@/client/config'
import { ErrorScreen } from '@/client/components/ErrorScreen'
import { ScreenGlow } from '@/client/components/ScreenGlow'
import { hasBackHandlers, runBackHandlers, subscribeBackHandlers } from '~/rn/apis'
import { resolveSource } from '~/rn/Image'
import { rgba } from '~/rn/native'
import { OnboardingGate, useAppStartup } from '@/client/features/app'
import { useAppStyle } from '@/client/features/app/appStyleStore'
import { StartupGate } from '@/client/features/app/StartupGate'
import { UpdateRequiredGate } from '@/client/features/app/UpdateRequiredGate'
import { registerApiTokenGetter } from '@/client/features/auth/provider/apiTokenGetter'
import { ensureI18nInitialized, initI18n } from '@/client/features/i18n'
import { KeyboardDismissBoundary, KeyboardProvider } from '@/client/features/keyboard/platform'
import { useOnboardingStore } from '@/client/features/onboarding/onboardingStore'
import { newsreaderFontMap } from '@/client/lib/fonts/newsreaderFonts'
import { createQueryClient } from '@/client/lib/queryClient'
import { captureException, setupSentry } from '@/client/lib/sentry'
import { validateClientEnv } from '@/client/lib/validateEnv'
import { NOT_FOUND_SCREEN, stackRoutes, tabRoutes, tabsOptions, TABS_SCREEN } from './routes'

validateClientEnv()
setupSentry()
registerApiTokenGetter()
registerIcons(appIcons)

const Stack = createStackNavigator()
const Tabs = createBottomTabNavigator()
const SCREEN_BACKDROP = <ScreenGlow />

function reportBoundaryError(error: Error, errorInfo: ErrorInfo) {
  captureException(error, { contexts: { react: { componentStack: errorInfo.componentStack ?? undefined } } })
}

/**
 * What every screen is wrapped in. The native navigation bar covers the top of
 * the screen it belongs to, and NitroUI reports its height in that screen's
 * safe area, so that is the header inset the kit's `Screen` clears.
 */
function ScreenFrame({ headerShown, children }: { headerShown: boolean; children: ReactNode }) {
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const chrome = useMemo(() => ({ headerInset: headerShown ? insets.top : 0 }), [headerShown, insets.top])
  return (
    <ScreenChromeContext.Provider value={chrome}>
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <ErrorBoundary catchErrors={Config.catchErrors} FallbackComponent={ErrorScreen} onError={reportBoundaryError}>
          <Suspense fallback={null}>{children}</Suspense>
        </ErrorBoundary>
      </View>
    </ScreenChromeContext.Provider>
  )
}

/** The four tab screens under the native tab bar. The stack screen that holds them draws the title. */
function TabsScreen() {
  return (
    <Tabs.Navigator screenLayout={({ children }) => <ScreenFrame headerShown>{children}</ScreenFrame>}>
      {tabRoutes.map(tab => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          component={tab.component}
          options={{ title: tab.label, tabBarIcon: resolveSource(TAB_ICONS[tab.icon as keyof typeof TAB_ICONS]) }}
        />
      ))}
    </Tabs.Navigator>
  )
}

type ListedOptions = { title?: string; headerShown?: boolean }

interface Chrome {
  /** The colour of the navigation bar's title and back button. */
  tint: string
  /** A `BackHandler` listener (an open menu, sheet or dialog) may want Android Back. */
  listening: boolean
  /** A screen holds its removal, and is asked when Back goes through navigation. */
  holding: boolean
}

/** What a screen's options are worked out from: React Navigation gives both. */
interface ScreenProps {
  route: unknown
  navigation: { canGoBack(): boolean }
}

/**
 * NitroUI hands Android Back to the front screen's `onAndroidBackPress` in place of popping it, or
 * of leaving the app when it is the only one. A held screen with nothing under it is not going
 * anywhere, so Back stays Android's there.
 */
function backPress(navigation: ScreenProps['navigation'], chrome: Chrome): (() => void) | undefined {
  return chrome.listening || (chrome.holding && navigation.canGoBack()) ? handleAndroidBack : undefined
}

/** The parts of an Expo Router screen's options the native navigation bar shows. */
function nativeOptions(options: unknown, { route, navigation }: ScreenProps, chrome: Chrome): { title?: string; headerShown: boolean; headerTintColor: string; onAndroidBackPress?: () => void } {
  const resolved = (typeof options === 'function' ? options({ route: route }) : options) as ListedOptions | undefined
  return {
    title: resolved?.title,
    // A screen outside the main stack's list (`billing/return`, `+not-found`) is a root screen, which has no header.
    headerShown: resolved === undefined ? false : resolved.headerShown !== false,
    headerTintColor: chrome.tint,
    onAndroidBackPress: backPress(navigation, chrome),
  }
}

/** Android Back: the newest `BackHandler` listener first, as in React Native, then the stack. */
function handleAndroidBack(): void {
  if (runBackHandlers()) return
  if (navigationRef.isReady() && navigationRef.canGoBack()) navigationRef.goBack()
}

/** Navigation takes routes from here on: note where it is, then open each link that arrives. */
function startNavigation(): void {
  syncLocation()
  watchLinks()
}

function Navigation() {
  const { theme } = useTheme()
  // The bars are native. NitroUI 0.6.1 has no option for the tab bar's colours, and on Android builds
  // it with the stock Material theme whatever the app's says, so the app's native module colours it:
  // the selected tab in the foreground colour on both platforms, and on Android the bar itself.
  const { foreground, background, muted, mutedForeground } = theme.colors
  useLayoutEffect(() => {
    setTintColor(rgba(foreground))
    setTabBarColors({ background: rgba(background), indicator: rgba(muted), unselected: rgba(mutedForeground) })
  }, [foreground, background, muted, mutedForeground])
  const listening = useSyncExternalStore(subscribeBackHandlers, hasBackHandlers)
  const holding = useSyncExternalStore(subscribeRemovalPrevented, isRemovalPrevented)
  const chrome: Chrome = { tint: theme.colors.foreground, listening: listening, holding: holding }
  // The link that started the app is in the first frame, rather than pushed once navigation is ready.
  const [launchState] = useState(() => initialLinkState(TABS_SCREEN))
  return (
    <NavigationContainer ref={navigationRef} initialState={launchState} onReady={startNavigation} onStateChange={syncLocation}>
      <Stack.Navigator
        initialRouteName={TABS_SCREEN}
        screenLayout={({ children, options, route }) => (
          route.name === TABS_SCREEN ? <>{children}</> : <ScreenFrame headerShown={options.headerShown !== false}>{children}</ScreenFrame>
        )}
      >
        <Stack.Screen name={TABS_SCREEN} component={TabsScreen} options={props => nativeOptions(tabsOptions, props, chrome)} />
        {stackRoutes.map(screen => (
          <Stack.Screen
            key={screen.name}
            name={screen.name}
            component={screen.component}
            options={props => nativeOptions(screen.name === NOT_FOUND_SCREEN ? { title: 'Not found' } : screen.options, props, chrome)}
          />
        ))}
      </Stack.Navigator>
    </NavigationContainer>
  )
}

function AppContent() {
  ensureI18nInitialized()
  const [queryClient] = useState(createQueryClient)
  const { scheme } = useTheme()
  const { loaded: fontsLoaded } = useResources({ serif: 'newsreader', serifFonts: newsreaderFontMap })
  useAppStyle()
  const [i18nReady, setI18nReady] = useState(false)
  const hasSeenOnboarding = useOnboardingStore(state => state.hasSeenOnboarding)
  const { ready } = useAppStartup({ fontsLoaded: fontsLoaded, i18nReady: i18nReady })

  useEffect(() => {
    void initI18n().then(() => setI18nReady(true))
  }, [])

  useEffect(() => syncThemeFromEnvironment(), [])

  // Confirm healthy boot once startup finishes so any staged OTA update is promoted to verified.
  useEffect(() => {
    if (ready) confirmUpdateReady()
  }, [ready])

  const background = colors[scheme ?? 'light'].colors.background

  return (
    <StartupGate ready={ready}>
      <QueryClientProvider client={queryClient}>
        <KeyboardProvider>
          <UIProvider keyboardAvoiding={false} haptics="all" screenBackdrop={SCREEN_BACKDROP}>
            <KeyboardDismissBoundary style={{ flex: 1, backgroundColor: background }}>
              <ErrorBoundary catchErrors={Config.catchErrors} FallbackComponent={ErrorScreen} onError={reportBoundaryError}>
                {hasSeenOnboarding ? <Navigation /> : <OnboardingGate />}
              </ErrorBoundary>
              <UpdateRequiredGate />
            </KeyboardDismissBoundary>
          </UIProvider>
        </KeyboardProvider>
      </QueryClientProvider>
    </StartupGate>
  )
}

export function App() {
  return (
    <InitialSchemeProvider scheme={undefined}>
      <AppContent />
    </InitialSchemeProvider>
  )
}
