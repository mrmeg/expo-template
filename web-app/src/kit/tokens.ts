/**
 * The kit's tokens as CSS custom properties, built from the same constants the
 * Expo and NitroUI apps read (`@mrmeg/expo-ui/constants`). The document's head
 * carries the result (`src/routes/__root.tsx`), and every stylesheet in
 * `src/kit` and `src/app` reads the variables, never a literal:
 *
 *   --c-<token>             a theme color (and `--c-<token>-rgb` for an alpha)
 *   --space-<name>          the spacing scale and the density tokens
 *   --radius-<name>         corner radii
 *   --icon-<name>           icon sizes
 *   --duration-<name>, --ease-<name>
 *   --font-sans, --font-serif, --font-mono
 *   --shadow-subtle, --shadow-soft, --shadow-elevated, --overlay-border, --focus-ring
 *
 * A fork that re-brands changes the constants (or passes color overrides to
 * `getTokenCss`), and all three apps follow.
 */
import {
  durations,
  easings,
  fontFamilies,
  getAlloFontFaceCss,
  getThemeCssVariables,
  interaction,
  spacing,
  type ThemeColors,
} from '@mrmeg/expo-ui/constants'

function kebab(name: string): string {
  return name.replace(/([a-z])([A-Z0-9])/g, '$1-$2').replace(/([0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

function spacingDeclarations(): string {
  const lines: string[] = []
  for (const [key, value] of Object.entries(spacing)) {
    if (key === 'base') continue
    if (key.startsWith('radius')) lines.push(`--radius-${kebab(key.slice('radius'.length))}: ${value}px;`)
    else if (key.startsWith('icon')) lines.push(`--icon-${kebab(key.slice('icon'.length))}: ${value}px;`)
    else lines.push(`--space-${kebab(key)}: ${value}px;`)
  }
  return lines.join('\n      ')
}

type Layer = { y: number; blur: number; opacity: number }

function shadow(layers: readonly Layer[], highlight?: number): string {
  const parts = layers.map(layer => `0 ${layer.y}px ${layer.blur}px rgba(0, 0, 0, ${layer.opacity})`)
  if (highlight !== undefined) parts.push(`inset 0 1px 0 rgba(255, 255, 255, ${highlight})`)
  return parts.length === 0 ? 'none' : parts.join(', ')
}

/**
 * The kit's shadow presets (`SHADOW_CONFIGS` and `SUBTLE_HAIRLINE` in
 * `packages/ui/src/hooks/useTheme.ts`, which is a hook file and cannot be
 * imported here). Dark adds the inset top highlight the kit draws there.
 */
const SHADOWS = {
  light: {
    subtle: shadow([{ y: 1, blur: 2, opacity: 0.05 }]),
    soft: shadow([{ y: 4, blur: 10, opacity: 0.1 }, { y: 8, blur: 20, opacity: 0.06 }]),
    elevated: shadow([{ y: 16, blur: 48, opacity: 0.16 }, { y: 32, blur: 96, opacity: 0.1 }]),
  },
  dark: {
    subtle: shadow([]),
    soft: shadow([{ y: 2, blur: 4, opacity: 0.45 }, { y: 14, blur: 36, opacity: 0.45 }], 0.06),
    elevated: shadow([{ y: 4, blur: 8, opacity: 0.5 }, { y: 24, blur: 56, opacity: 0.55 }], 0.06),
  },
} as const

/**
 * What changes with the scheme besides the colors: the shadows, and the edge of
 * a floating surface. In light the shadow is the edge; in dark a drop shadow
 * does not read, so the hairline is (`useOverlayEdge` in the kit).
 */
function schemeDeclarations(scheme: 'light' | 'dark'): string {
  return [
    `color-scheme: ${scheme};`,
    `--shadow-subtle: ${SHADOWS[scheme].subtle};`,
    `--shadow-soft: ${SHADOWS[scheme].soft};`,
    `--shadow-elevated: ${SHADOWS[scheme].elevated};`,
    `--overlay-border: ${scheme === 'dark' ? 'var(--c-border)' : 'transparent'};`,
  ].join('\n      ')
}

export type TokenOverrides = { light?: Partial<ThemeColors>; dark?: Partial<ThemeColors> }

/** Every token as CSS, for one `<style>` in the document head. A pure string, the same on the server and in the browser. */
export function getTokenCss(overrides?: TokenOverrides): string {
  return `
    ${getThemeCssVariables(overrides)}

    :root {
      ${spacingDeclarations()}
      ${Object.entries(durations).map(([name, value]) => `--duration-${name}: ${value}ms;`).join('\n      ')}
      ${Object.entries(easings).map(([name, value]) => `--ease-${name}: ${value};`).join('\n      ')}
      --pressed-opacity: ${interaction.pressedOpacity};
      --disabled-opacity: ${interaction.disabledOpacity};
      --pressed-scale: ${interaction.pressedScale};
      --control-pressed-scale: ${interaction.controlPressedScale};
      --font-sans: ${fontFamilies.sansSerif.regular};
      --font-serif: ${fontFamilies.serif.regular};
      --font-mono: ${fontFamilies.mono.regular};
      --focus-ring: 0 0 0 3px rgba(var(--c-ring-rgb), 0.5);
      ${schemeDeclarations('light')}
    }

    @media (prefers-color-scheme: dark) {
      html:not([data-theme]) {
        ${schemeDeclarations('dark')}
      }
    }

    html[data-theme="dark"] {
      ${schemeDeclarations('dark')}
    }

    html[data-contrast="more"] {
      --overlay-border: var(--c-border);
    }

    @media (prefers-contrast: more) {
      html:not([data-contrast]) {
        --overlay-border: var(--c-border);
      }
    }
  `
}

/** The `@font-face` rules of the kit's default sans, self-hosted from the repository's `public/fonts/allo`. */
export function getFontFaceCss(): string {
  return getAlloFontFaceCss('allo')
}

export const SANS_LATIN_FONT = '/fonts/allo/allo-sharp-latin.woff2'
