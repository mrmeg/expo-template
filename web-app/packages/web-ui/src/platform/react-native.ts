/**
 * What shared logic reads from `react-native`, and nothing else.
 *
 * `core/`, `client/logic/` and the clients under `client/lib/` and
 * `client/features/` branch on `Platform.OS` here and there. This file answers
 * "web" so those files import unchanged. It exports no component on purpose: a
 * shared file that needs `View` or `StyleSheet` is a view, and views are not
 * shared with the web app (`vite/template.ts`).
 */
type PlatformSelect<T> = { web?: T; default?: T; native?: T; ios?: T; android?: T }

export const Platform = {
  // Typed as React Native types it, so shared code that compares it to "ios" still type-checks.
  OS: 'web' as 'web' | 'ios' | 'android',
  Version: undefined,
  isTV: false,
  select<T>(spec: PlatformSelect<T>): T | undefined {
    return 'web' in spec ? spec.web : spec.default
  },
}

/** Non-view runtime modules imported by `@mrmeg/expo-ui/state/themeStore.ts` behind `Platform.OS !== "web"` guards. */
export const Appearance = {
  getColorScheme(): 'light' | 'dark' | null {
    return null
  },
  setColorScheme(_scheme: 'light' | 'dark' | 'unspecified' | null): void {},
  addChangeListener(_listener: (preferences: { colorScheme?: 'light' | 'dark' | null }) => void): { remove: () => void } {
    return { remove() {} }
  },
}

export const AccessibilityInfo = {
  isDarkerSystemColorsEnabled(): Promise<boolean> {
    return Promise.resolve(false)
  },
  isHighTextContrastEnabled(): Promise<boolean> {
    return Promise.resolve(false)
  },
  addEventListener(_event: string, _handler: (enabled: boolean) => void): { remove: () => void } {
    return { remove() {} }
  },
}
