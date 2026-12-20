// Copied from client/showcase/looks.ts and client/showcase/lookReference.ts: move to client/logic/ (issue #316).
/**
 * Reference data for the five Demo Looks (Refined, Classic, Meridian, Glass,
 * Editorial) and their light/dark swatch strips. Kept free of React Native /
 * Expo store imports so the web app can list, search, and render look tiles.
 */
import { rawThemeColors, type ThemeColorTokens } from '@mrmeg/expo-ui/constants'

export type LookScheme = 'light' | 'dark'

export interface LookSummary {
  id: string
  name: string
  description: string
  colors?: {
    light?: Partial<ThemeColorTokens>
    dark?: Partial<ThemeColorTokens>
  }
}

export const STRIP_TOKENS = ['background', 'card', 'text', 'accent', 'primary'] as const

export const DEMO_LOOKS: readonly LookSummary[] = [
  {
    id: 'refined',
    name: 'Refined',
    description: 'Allo, neutral greys, teal only as the selection dot and links, 8 / 14 radius.',
  },
  {
    id: 'classic',
    name: 'Classic',
    description: 'Inter, zinc neutrals with teal selection, 10 / 14 radius, dual-layer shadows.',
    colors: {
      light: {
        background: '#FFFFFF',
        card: '#FFFFFF',
        text: '#09090B',
        accent: '#14b8a6',
        primary: '#18181B',
      },
      dark: {
        background: '#09090B',
        card: '#18181B',
        text: '#F4F4F5',
        accent: '#2dd4bf',
        primary: '#FAFAFA',
      },
    },
  },
  {
    id: 'meridian',
    name: 'Meridian',
    description: 'Allo, with Newsreader for one headline and Geist Mono for time axes, cool carbon neutrals, soft 6 / 12 corners, hairlines, one blue signal.',
    colors: {
      light: {
        background: '#f5f6f4',
        card: '#fcfcfb',
        text: '#111416',
        accent: '#1d5fc4',
        primary: '#111416',
      },
      dark: {
        background: '#0d0f11',
        card: '#14171a',
        text: '#eceff1',
        accent: '#8cc2ff',
        primary: '#eceff1',
      },
    },
  },
  {
    id: 'glass',
    name: 'Glass',
    description: 'Inter, translucent panels over soft shapes, capsule buttons and segments, 24 radius, a floating tab bar.',
    colors: {
      light: {
        background: '#eef2f2',
        card: 'rgba(255, 255, 255, 0.55)',
        text: '#0b0d0e',
        accent: '#0d9488',
        primary: '#0b0d0e',
      },
      dark: {
        background: '#050607',
        card: 'rgba(40, 44, 47, 0.5)',
        text: '#f4f6f6',
        accent: '#2dd4bf',
        primary: '#f4f6f6',
      },
    },
  },
  {
    id: 'editorial',
    name: 'Editorial',
    description: 'Newsreader titles and figures with Inter body, warm stone neutrals, deep teal ink, flat and hairline-led.',
    colors: {
      light: {
        background: '#faf8f5',
        card: '#fffdfa',
        text: '#1c1917',
        accent: '#0f766e',
        primary: '#1c1917',
      },
      dark: {
        background: '#151311',
        card: '#1d1a17',
        text: '#f4efe8',
        accent: '#5eead4',
        primary: '#f4efe8',
      },
    },
  },
]

export function lookStrip(look: LookSummary, scheme: LookScheme): string[] {
  const base = rawThemeColors[scheme]
  const overrides = look.colors?.[scheme]
  return STRIP_TOKENS.map(token => overrides?.[token] ?? base[token])
}

export function getDemoLook(id: string | undefined): LookSummary | undefined {
  return DEMO_LOOKS.find(look => look.id === id)
}
