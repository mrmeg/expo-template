/**
 * The app shell: what `app/_layout.tsx` and the `(main)` and `(tabs)` layouts
 * are in the Expo app.
 *
 * The providers, startup gate and onboarding gate are the template's own
 * (`client/features/app`). The navigators are NitroUI's: a native stack whose
 * first screen holds the native tab bar, with the same screen names as the
 * Expo app, so `router.push('/components/button')` lands on the same screen.
 */
import { Suspense, useEffect, useMemo, useState, type ErrorInfo, type ReactNode } from 'react'
import { View } from 'react-native'
import { createBottomTabNavigator, createStackNavigator, NavigationContainer } from 'nitro-ui-navigation'
import { useSafeAreaInsets } from 'nitro-ui-renderer'
import { QueryClientProvider } from '@tanstack/react-query'
import { navigationRef, syncLocation } from 'expo-router'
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
import { resolveSource } from '~/rn/Image'
import { OnboardingGate, useAppStartup } from '@/client/features/app'
import { useAppStyle } from '@/client/features/app/appStyleStore'
import { StartupGate } from '@/client/features/app/StartupGate'
import { UpdateRequiredGate } from '@/client/features/app/UpdateRequiredGate'
import { registerApiTokenGetter } from '@/client/features/auth/provider/apiTokenGetter'
import { ensureI18nInitialized, initI18n } from '@/client/features/i18n'
import { KeyboardDismissBoundary, KeyboardProvider } from '@/client/features/keyboard/platform'
import { useHasSeenOnboarding } from '@/client/features/onboarding/onboardingStore'
import { newsreaderFontMap } from '@/client/lib/fonts/newsreaderFonts'
import { createQueryClient } from '@/client/lib/queryClient'
import { captureException, setupSentry } from '@/client/lib/sentry'
import { validateClientEnv } from '@/client/lib/validateEnv'
import { AlertHost } from './AlertHost'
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

/** The parts of an Expo Router screen's options the native navigation bar shows. */
function nativeOptions(options: unknown, route: unknown, tint: string): { title?: string; headerShown: boolean; headerTintColor: string } {
  const resolved = (typeof options === 'function' ? options({ route: route }) : options) as ListedOptions | undefined
  return {
    title: resolved?.title,
    // A screen outside the main stack's list (`billing/return`, `+not-found`) is a root screen, which has no header.
    headerShown: resolved === undefined ? false : resolved.headerShown !== false,
    headerTintColor: tint,
  }
}

function Navigation() {
  const { theme } = useTheme()
  const tint = theme.colors.foreground
  return (
    <NavigationContainer ref={navigationRef} onReady={syncLocation} onStateChange={syncLocation}>
      <Stack.Navigator
        initialRouteName={TABS_SCREEN}
        screenLayout={({ children, options, route }) => (
          route.name === TABS_SCREEN ? <>{children}</> : <ScreenFrame headerShown={options.headerShown !== false}>{children}</ScreenFrame>
        )}
      >
        <Stack.Screen name={TABS_SCREEN} component={TabsScreen} options={({ route }) => nativeOptions(tabsOptions, route, tint)} />
        {stackRoutes.map(screen => (
          <Stack.Screen
            key={screen.name}
            name={screen.name}
            component={screen.component}
            options={({ route }) => (screen.name === NOT_FOUND_SCREEN ? { title: 'Not found', headerShown: true, headerTintColor: tint } : nativeOptions(screen.options, route, tint))}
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
  const hasSeenOnboarding = useHasSeenOnboarding()
  const { ready } = useAppStartup({ fontsLoaded: fontsLoaded, i18nReady: i18nReady })

  useEffect(() => {
    void initI18n().then(() => setI18nReady(true))
  }, [])

  useEffect(() => syncThemeFromEnvironment(), [])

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
              <AlertHost />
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
