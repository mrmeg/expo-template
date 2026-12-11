/**
 * Shared `useTheme` mock used by component-render tests.
 *
 * Use in any test that just needs a stable theme without mounting the
 * full theme provider stack:
 *
 *   import "@/test/mockTheme";
 *
 * The mock returns a fixed light-scheme theme so colour assertions stay
 * stable, exposes the same methods as the real `useTheme` (`getShadowStyle`,
 * `getContrastingColor`, `getContrastRatio`, `withAlpha`, `toggleTheme`,
 * `setTheme`), and is a no-op for the side-effecty members.
 */

import type { ThemeColorTokens } from "@mrmeg/expo-ui/constants";

const theme = {
  scheme: "light",
  dark: false,
  // Inline inside `theme` (not a separate top-level binding): babel-plugin-jest-hoist
  // hoists `theme` beside `jest.mock`, which would leave a separate `colors` binding
  // uninitialized above its declaration.
  colors: {
    surfaceSunken: "#F8F9FB",
    background: "#FFFFFF",
    foreground: "#0F172A",
    card: "#F8FAFC",
    cardForeground: "#0F172A",
    popover: "#FFFFFF",
    popoverForeground: "#0F172A",
    text: "#0F172A",
    textDim: "#64748B",
    primary: "#0F172A",
    primaryForeground: "#FFFFFF",
    secondary: "#6366F1",
    secondaryForeground: "#FFFFFF",
    muted: "#F1F5F9",
    mutedForeground: "#64748B",
    accent: "#14B8A6",
    accentForeground: "#FFFFFF",
    link: "#0F766E",
    destructive: "#EF4444",
    destructiveForeground: "#FFFFFF",
    success: "#22C55E",
    warning: "#F59E0B",
    border: "#E2E8F0",
    borderStrong: "#CBD5E1",
    input: "#FFFFFF",
    ring: "#0F172A",
    overlay: "rgba(0, 0, 0, 0.5)",
  } satisfies ThemeColorTokens,
  fonts: {},
  navigation: {},
};

jest.mock("@mrmeg/expo-ui/hooks", () => {
  const actual = jest.requireActual("@mrmeg/expo-ui/hooks");
  return {
    ...actual,
    useTheme: () => ({
      theme,
      scheme: "light",
      getShadowStyle: () => ({}),
      getFocusRingStyle: () => ({}),
      getContrastingColor: (
        _bg: string,
        _light = "#FFFFFF",
        dark = "#0F172A",
      ) => dark,
      getContrastRatio: () => 4.5,
      withAlpha: (color: string) => color,
      toggleTheme: jest.fn(),
      setTheme: jest.fn(),
      currentTheme: "light",
    }),
    __esModule: true,
  };
});

export {};
