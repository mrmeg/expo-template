/**
 * The kit's tokens as CSS custom properties, built from the same constants the
 * Expo and NitroUI apps read (`@mrmeg/expo-ui/constants`, `APP_STYLES`,
 * `DEMO_LOOKS`). The document's head carries the result
 * (`src/routes/__root.tsx`), and every stylesheet in `src/kit` and `src/app`
 * reads the variables, never a literal:
 *
 *   --c-<token>             a theme color (and `--c-<token>-rgb` for an alpha)
 *   --space-<name>          the spacing scale and the density tokens
 *   --radius-<name>         corner radii
 *   --shape-<slot>-radius   per-look shape slot radii (button, input, card, sheet, badge, dialog)
 *   --icon-<name>           icon sizes
 *   --duration-<name>, --ease-<name>
 *   --font-sans, --font-serif, --font-mono
 *   --shadow-subtle, --shadow-soft, --shadow-elevated, --button-shadow, --card-shadow
 *   --overlay-border, --focus-ring, --focus-ring-inset
 *   --eyebrow-*, --segment-pill-*, --segment-active-color, --switch-*
 *   --screen-glow, --chrome-*, --wordmark-dot-shadow, --lit-card-bg, --lit-panel-bg
 *   --glass-*               glass materials and edges from `@mrmeg/expo-ui/constants`
 *
 * A fork that re-brands changes the constants (or passes color overrides and
 * `looks` to `getTokenCss`), and all apps follow.
 */
import {
  defaultSansPreset,
  durations,
  easings,
  fontFamilies,
  getAlloFontFaceCss,
  getThemeCssVariables,
  glassEdges,
  glassMaterials,
  interaction,
  newsreaderFamilies,
  resolveFontStyle,
  spacing,
  type ThemeColors,
} from '@mrmeg/expo-ui/constants'
import { defaultTreatments, type Look } from '@mrmeg/expo-ui/state'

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
  if (highlight !== undefined) parts.unshift(`inset 0 1px 0 rgba(255, 255, 255, ${highlight})`)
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
    subtleLayered: shadow([{ y: 1, blur: 3, opacity: 0.08 }, { y: 2, blur: 8, opacity: 0.06 }]),
    soft: shadow([{ y: 4, blur: 10, opacity: 0.1 }, { y: 8, blur: 20, opacity: 0.06 }]),
    elevated: shadow([{ y: 16, blur: 48, opacity: 0.16 }, { y: 32, blur: 96, opacity: 0.1 }]),
  },
  dark: {
    subtle: shadow([]),
    subtleLayered: shadow([{ y: 1, blur: 2, opacity: 0.4 }, { y: 8, blur: 24, opacity: 0.35 }], 0.05),
    soft: shadow([{ y: 2, blur: 4, opacity: 0.45 }, { y: 14, blur: 36, opacity: 0.45 }], 0.06),
    elevated: shadow([{ y: 4, blur: 8, opacity: 0.5 }, { y: 24, blur: 56, opacity: 0.55 }], 0.06),
  },
} as const

/** Exact Gaussian-like falloff from `AmbientGlow` and `useLitSurface` in `@mrmeg/expo-ui`. */
const GLOW_FALLOFF = [
  { stop: '0%', factor: 1 },
  { stop: '42%', factor: 0.46 },
  { stop: '74%', factor: 0.12 },
  { stop: '100%', factor: 0 },
] as const

/** Lumen's companions to the accent (`COMPANIONS` in `client/components/ScreenGlow.tsx`). */
const SCREEN_GLOW_COMPANIONS = {
  light: ['167, 139, 250', '253, 186, 116'],
  dark: ['124, 108, 240', '245, 158, 107'],
} as const

/** Exact sources from `GLOW_SOURCES` in `packages/ui/src/components/Glass.tsx`. */
const SCREEN_GLOW_SOURCES = [
  { at: '18% 4%', size: '135% 94%', light: 0.1, dark: 0.075 },
  { at: '86% 6%', size: '125% 90%', light: 0.07, dark: 0.055 },
  { at: '52% 22%', size: '145% 76%', light: 0.045, dark: 0.04 },
] as const

function radialStops(rgb: string, peak: number): string {
  return GLOW_FALLOFF
    .map(({ stop, factor }) => `rgba(${rgb}, ${Number((peak * factor).toFixed(3))}) ${stop}`)
    .join(', ')
}

function screenGlowGradient(scheme: 'light' | 'dark'): string {
  const rgbSources = ['var(--c-accent-rgb)', ...SCREEN_GLOW_COMPANIONS[scheme]]
  return SCREEN_GLOW_SOURCES
    .map((source, index) => `radial-gradient(${source.size} at ${source.at}, ${radialStops(rgbSources[index] as string, source[scheme])})`)
    .join(', ')
}

/** Exact lit-surface gradients from `LIT_SOURCES` in `packages/ui/src/hooks/useLitSurface.ts`. */
const LIT_SOURCES = {
  card: { at: '22% 0%', size: '150% 95%', light: 0.05, dark: 0.08 },
  panel: { at: '18% 0%', size: '170% 26%', light: 0.06, dark: 0.11 },
} as const

function litGradient(kind: 'card' | 'panel', scheme: 'light' | 'dark'): string {
  const source = LIT_SOURCES[kind]
  return `radial-gradient(${source.size} at ${source.at}, ${radialStops('var(--c-accent-rgb)', source[scheme])})`
}

function toRgbTriplet(value: string): string | null {
  const rgbaMatch = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value)
  if (rgbaMatch) return `${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}`
  let hex = value.replace(/^#/, '')
  if (hex.length === 3) hex = `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`
  const match = /^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!match) return null
  return `${Number.parseInt(match[1] as string, 16)}, ${Number.parseInt(match[2] as string, 16)}, ${Number.parseInt(match[3] as string, 16)}`
}

function colorDeclarations(colors: Partial<ThemeColors> | undefined): string[] {
  if (!colors) return []
  const lines: string[] = []
  for (const [token, value] of Object.entries(colors)) {
    if (typeof value !== 'string') continue
    const name = `--c-${kebab(token)}`
    const rgb = toRgbTriplet(value)
    lines.push(`${name}: ${value};${rgb ? ` ${name}-rgb: ${rgb};` : ''}`)
  }
  return lines
}

function glassDeclarations(scheme: 'light' | 'dark'): string[] {
  const materials = glassMaterials[scheme]
  const edge = glassEdges[scheme]
  return [
    `--glass-thin-bg: rgba(var(--c-background-rgb), ${materials.thin.fill});`,
    `--glass-regular-bg: rgba(var(--c-background-rgb), ${materials.regular.fill});`,
    `--glass-thick-bg: rgba(var(--c-background-rgb), ${materials.thick.fill});`,
    `--glass-thin-solid-bg: rgba(var(--c-background-rgb), ${materials.thin.solid});`,
    `--glass-regular-solid-bg: rgba(var(--c-background-rgb), ${materials.regular.solid});`,
    `--glass-thick-solid-bg: rgba(var(--c-background-rgb), ${materials.thick.solid});`,
    `--glass-thin-blur: blur(${materials.thin.blur}px) saturate(${materials.thin.saturate}%);`,
    `--glass-regular-blur: blur(${materials.regular.blur}px) saturate(${materials.regular.saturate}%);`,
    `--glass-thick-blur: blur(${materials.thick.blur}px) saturate(${materials.thick.saturate}%);`,
    `--glass-border: ${edge.border};`,
    `--glass-highlight: ${edge.highlight};`,
    `--glass-shadow: ${edge.shadow};`,
  ]
}

/**
 * What changes with the scheme besides the colors: the shadows, the edge of a
 * floating surface, glass materials, and the default treatment scheme values.
 */
function schemeDeclarations(scheme: 'light' | 'dark'): string {
  const raisedBg = scheme === 'dark' ? 'var(--c-border-strong)' : 'var(--c-background)'
  const raisedShadow = scheme === 'dark'
    ? '0 1px 2px rgba(var(--c-background-rgb), 0.4)'
    : '0 1px 3px rgba(var(--c-foreground-rgb), 0.1), 0 1px 2px rgba(var(--c-foreground-rgb), 0.06)'
  return [
    `color-scheme: ${scheme};`,
    `--shadow-subtle: ${SHADOWS[scheme].subtle};`,
    `--shadow-soft: ${SHADOWS[scheme].soft};`,
    `--shadow-elevated: ${SHADOWS[scheme].elevated};`,
    `--overlay-border: ${scheme === 'dark' ? 'var(--c-border)' : 'transparent'};`,
    `--segment-pill-bg: ${raisedBg};`,
    `--segment-pill-shadow: ${raisedShadow};`,
    `--segment-pill-radius: 7px;`,
    `--segment-active-color: var(--c-text);`,
    `--switch-on-bg: var(--c-primary);`,
    `--switch-on-hover-bg: rgba(var(--c-primary-rgb), 0.9);`,
    `--switch-on-edge: rgba(var(--c-primary-rgb), ${scheme === 'dark' ? 0.55 : 0.42});`,
    `--switch-thumb-off: ${scheme === 'dark' ? 'var(--c-text-dim)' : '#ffffff'};`,
    `--switch-thumb-on: ${scheme === 'dark' ? 'var(--c-primary-foreground)' : '#ffffff'};`,
    `--switch-on-label: var(--c-primary-foreground);`,
    ...glassDeclarations(scheme),
  ].join('\n      ')
}

function lookSchemeLines(look: Look, scheme: 'light' | 'dark'): string[] {
  const lines: string[] = [...colorDeclarations(look.colors?.[scheme])]
  const treatments = { ...defaultTreatments, ...look.treatments }

  if (treatments.elevation === 'layered') {
    lines.push(`--shadow-subtle: ${SHADOWS[scheme].subtleLayered};`)
  }

  if (treatments.segmentedSelection === 'accent') {
    lines.push('--segment-pill-bg: var(--c-accent);')
    lines.push('--segment-pill-shadow: none;')
    lines.push('--segment-pill-radius: var(--radius-sm);')
    lines.push('--segment-active-color: var(--c-accent-foreground);')
  }

  if (treatments.switchTrack === 'accent') {
    lines.push('--switch-on-bg: var(--c-accent);')
    lines.push('--switch-on-hover-bg: rgba(var(--c-accent-rgb), 0.9);')
    lines.push(`--switch-on-edge: rgba(var(--c-accent-rgb), ${scheme === 'dark' ? 0.55 : 0.42});`)
    // Matches `Switch.tsx`: white in light, zinc-100 (`#F4F4F5`) in dark under accent track.
    lines.push(`--switch-thumb-off: ${scheme === 'dark' ? '#f4f4f5' : '#ffffff'};`)
    lines.push(`--switch-thumb-on: ${scheme === 'dark' ? '#f4f4f5' : '#ffffff'};`)
    lines.push('--switch-on-label: var(--c-accent-foreground);')
  }

  if (treatments.chrome === 'glass') {
    const material = glassMaterials[scheme].regular
    const edge = glassEdges[scheme]
    lines.push(`--screen-glow: ${screenGlowGradient(scheme)};`)
    lines.push(`--chrome-bg: rgba(var(--c-background-rgb), ${material.fill});`)
    lines.push(`--chrome-border: ${edge.border};`)
    lines.push(`--chrome-highlight: ${edge.highlight};`)
    lines.push(`--chrome-shadow: ${edge.shadow};`)
    lines.push(`--chrome-backdrop-filter: blur(${material.blur}px) saturate(${material.saturate}%);`)
    lines.push('--wordmark-dot-shadow: 0 0 8px rgba(var(--c-accent-rgb), 0.55);')
  }

  if (treatments.surface === 'lit') {
    lines.push(`--lit-card-bg: ${litGradient('card', scheme)};`)
    lines.push(`--lit-panel-bg: ${litGradient('panel', scheme)};`)
    if (scheme === 'dark') {
      lines.push(
        treatments.elevation === 'layered'
          ? `--card-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), ${SHADOWS.dark.subtleLayered};`
          : '--card-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);',
      )
    }
  }

  return lines
}

function lookStaticLines(look: Look): string[] {
  const lines: string[] = []
  const treatments = { ...defaultTreatments, ...look.treatments }

  if (look.sans && look.sans !== defaultSansPreset) {
    lines.push(`--font-sans: ${resolveFontStyle(look.fonts ?? {}, 'sansSerif', 'regular', { sansPreset: look.sans }).fontFamily};`)
  }
  if (look.fonts?.families?.mono) {
    lines.push(`--font-mono: ${resolveFontStyle(look.fonts, 'mono', 'regular').fontFamily};`)
  }
  if (look.shape?.button?.borderRadius !== undefined) {
    lines.push(`--shape-button-radius: ${look.shape.button.borderRadius}px;`)
  }
  if (look.shape?.button?.withShadow === false) {
    lines.push('--button-shadow: none;')
  }
  if (look.shape?.input?.borderRadius !== undefined) {
    lines.push(`--shape-input-radius: ${look.shape.input.borderRadius}px;`)
  }
  if (look.shape?.card?.borderRadius !== undefined) {
    lines.push(`--shape-card-radius: ${look.shape.card.borderRadius}px;`)
  }
  if (look.shape?.sheet?.borderRadius !== undefined) {
    lines.push(`--shape-sheet-radius: ${look.shape.sheet.borderRadius}px;`)
  }
  if (look.shape?.badge?.borderRadius !== undefined) {
    lines.push(`--shape-badge-radius: ${look.shape.badge.borderRadius}px;`)
  }
  if (look.shape?.dialog?.borderRadius !== undefined) {
    lines.push(`--shape-dialog-radius: ${look.shape.dialog.borderRadius}px;`)
  }
  if (treatments.eyebrow === 'uppercase') {
    lines.push('--eyebrow-size: 0.75rem;')
    lines.push('--eyebrow-weight: 600;')
    lines.push('--eyebrow-transform: uppercase;')
    lines.push('--eyebrow-tracking: 0.08em;')
  }
  if (treatments.focusRing === 'offset') {
    lines.push('--focus-ring: 0 0 0 2px var(--c-background), 0 0 0 4px var(--c-ring);')
    lines.push('--focus-ring-inset: inset 0 0 0 2px var(--c-ring);')
  }

  return lines
}

/** Builds `html[data-look="..."]` token override blocks for any provided looks. */
export function buildLookTokenCss(looks: readonly Look[]): string {
  const seen = new Set<string>()
  const unique: Look[] = []
  for (const look of looks) {
    if (!seen.has(look.id)) {
      seen.add(look.id)
      unique.push(look)
    }
  }

  const blocks: string[] = []
  for (const look of unique) {
    if (look.id === 'refined') continue
    const lightLines = [...lookStaticLines(look), ...lookSchemeLines(look, 'light')]
    const darkLines = lookSchemeLines(look, 'dark')
    const selector = `html[data-look="${look.id}"]`

    if (lightLines.length > 0) {
      // `:root` raises specificity to (0, 2, 1) so look palettes beat base contrast overrides.
      blocks.push(`
    ${selector}:root {
      ${lightLines.join('\n      ')}
    }`)
    }

    if (darkLines.length > 0) {
      blocks.push(`
    @media (prefers-color-scheme: dark) {
      ${selector}:not([data-theme]):root {
        ${darkLines.join('\n        ')}
      }
    }

    ${selector}[data-theme="dark"]:root {
      ${darkLines.join('\n      ')}
    }`)
    }

    if (look.treatments?.chrome === 'glass') {
      blocks.push(`
    @media (prefers-reduced-transparency: reduce) {
      ${selector}:root {
        --chrome-bg: rgba(var(--c-background-rgb), ${glassMaterials.light.regular.solid});
        --chrome-backdrop-filter: none;
      }

      ${selector}[data-theme="dark"]:root {
        --chrome-bg: rgba(var(--c-background-rgb), ${glassMaterials.dark.regular.solid});
      }
    }

    @media (prefers-reduced-transparency: reduce) and (prefers-color-scheme: dark) {
      ${selector}:not([data-theme]):root {
        --chrome-bg: rgba(var(--c-background-rgb), ${glassMaterials.dark.regular.solid});
      }
    }`)
    }
  }

  return blocks.join('\n')
}

export type TokenOverrides = { light?: Partial<ThemeColors>; dark?: Partial<ThemeColors> }

export interface TokenCssOptions {
  /** Additional named looks emitted as `html[data-look="<id>"]` blocks. */
  looks?: readonly Look[]
}

/**
 * Every token as CSS, for one `<style>` in the document head. A pure string,
 * the same on the server and in the browser.
 */
export function getTokenCss(overrides?: TokenOverrides, options?: TokenCssOptions): string {
  const looksCss = options?.looks ? buildLookTokenCss(options.looks) : ''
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
      --font-serif: ${newsreaderFamilies.web};
      --font-mono: ${fontFamilies.mono.regular};
      --focus-ring: 0 0 0 3px rgba(var(--c-ring-rgb), 0.5);
      --focus-ring-inset: inset 0 0 0 3px rgba(var(--c-ring-rgb), 0.5);
      --shape-button-radius: var(--radius-sm);
      --shape-input-radius: var(--radius-sm);
      --shape-card-radius: var(--radius-lg);
      --shape-sheet-radius: var(--radius-md);
      --shape-badge-radius: var(--radius-full);
      --shape-dialog-radius: var(--radius-lg);
      --button-shadow: var(--shadow-subtle);
      --card-shadow: var(--shadow-subtle);
      --eyebrow-size: 0.8125rem;
      --eyebrow-weight: 500;
      --eyebrow-transform: none;
      --eyebrow-tracking: 0;
      --screen-glow: none;
      --chrome-bg: var(--c-background);
      --chrome-border: var(--c-border);
      --chrome-highlight: transparent;
      --chrome-shadow: none;
      --chrome-backdrop-filter: none;
      --wordmark-dot-shadow: none;
      --lit-card-bg: none;
      --lit-panel-bg: none;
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

    @media (prefers-reduced-transparency: reduce) {
      :root {
        --glass-thin-bg: var(--glass-thin-solid-bg);
        --glass-regular-bg: var(--glass-regular-solid-bg);
        --glass-thick-bg: var(--glass-thick-solid-bg);
        --glass-thin-blur: none;
        --glass-regular-blur: none;
        --glass-thick-blur: none;
      }
    }
    ${looksCss}

    /* High contrast: placed after look palettes with equal specificity so the
       focus ring (including dialog focus return) holds >= 3:1 (full-opacity
       foreground separated by a 2px background gap) on every look and scheme. */
    html[data-contrast="more"]:root {
      --overlay-border: var(--c-border);
      --focus-ring: 0 0 0 2px var(--c-background), 0 0 0 4px var(--c-foreground);
      --focus-ring-inset: inset 0 0 0 2px var(--c-foreground);
    }

    @media (prefers-contrast: more) {
      html:not([data-contrast]):root {
        --overlay-border: var(--c-border);
        --focus-ring: 0 0 0 2px var(--c-background), 0 0 0 4px var(--c-foreground);
        --focus-ring-inset: inset 0 0 0 2px var(--c-foreground);
      }
    }
  `
}

/**
 * Self-hosted Inter and Newsreader `@font-face` rules, matching `app/+html.tsx`.
 * Neither is preloaded: the rules sit inline so looks using Inter (Classic,
 * Glass, Editorial) or Newsreader (Meridian, Editorial) fetch only when rendered.
 */
const INTER_SUBSETS: readonly { url: string; unicodeRange: string }[] = [
  { url: '/fonts/inter/inter-cyrillic-ext-wght-normal.woff2', unicodeRange: 'U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F' },
  { url: '/fonts/inter/inter-cyrillic-wght-normal.woff2', unicodeRange: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116' },
  { url: '/fonts/inter/inter-greek-ext-wght-normal.woff2', unicodeRange: 'U+1F00-1FFF' },
  { url: '/fonts/inter/inter-greek-wght-normal.woff2', unicodeRange: 'U+0370-0377,U+037A-037F,U+0384-038A,U+038C,U+038E-03A1,U+03A3-03FF' },
  { url: '/fonts/inter/inter-vietnamese-wght-normal.woff2', unicodeRange: 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB' },
  { url: '/fonts/inter/inter-latin-ext-wght-normal.woff2', unicodeRange: 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF' },
  { url: '/fonts/inter/inter-latin-wght-normal.woff2', unicodeRange: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' },
]

const NEWSREADER_SUBSETS: readonly { url: string; style: 'normal' | 'italic'; unicodeRange: string }[] = [
  { url: '/fonts/newsreader/newsreader-vietnamese-wght-normal.woff2', style: 'normal', unicodeRange: 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB' },
  { url: '/fonts/newsreader/newsreader-latin-ext-wght-normal.woff2', style: 'normal', unicodeRange: 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF' },
  { url: '/fonts/newsreader/newsreader-latin-wght-normal.woff2', style: 'normal', unicodeRange: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' },
  { url: '/fonts/newsreader/newsreader-vietnamese-wght-italic.woff2', style: 'italic', unicodeRange: 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB' },
  { url: '/fonts/newsreader/newsreader-latin-ext-wght-italic.woff2', style: 'italic', unicodeRange: 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF' },
  { url: '/fonts/newsreader/newsreader-latin-wght-italic.woff2', style: 'italic', unicodeRange: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' },
]

const INTER_FONT_FACES = INTER_SUBSETS
  .map(({ url, unicodeRange }) => `@font-face{font-family:"Inter";font-style:normal;font-weight:100 900;font-display:optional;src:url(${url}) format("woff2");unicode-range:${unicodeRange}}`)
  .join('\n')

const NEWSREADER_FONT_FACES = NEWSREADER_SUBSETS
  .map(({ url, style, unicodeRange }) => `@font-face{font-family:"Newsreader";font-style:${style};font-weight:200 800;font-display:optional;src:url(${url}) format("woff2-variations");unicode-range:${unicodeRange}}`)
  .join('\n')

/** The `@font-face` rules of Allo, Inter and Newsreader, self-hosted from `public/fonts/`. */
export function getFontFaceCss(): string {
  return [getAlloFontFaceCss('allo'), INTER_FONT_FACES, NEWSREADER_FONT_FACES].join('\n')
}

export const SANS_LATIN_FONT = '/fonts/allo/allo-sharp-latin.woff2'
