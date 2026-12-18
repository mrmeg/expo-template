/**
 * Font families by the name the template's styles use (`AlloSharp_600SemiBold`).
 * NitroUI draws a font only from an imported file, so every family a style
 * names must be registered here; any other family falls back to the system font.
 */
import type { FontAsset } from 'nitro-ui-renderer'
import { noteUnsupported } from './unsupported'

const families = new Map<string, FontAsset>()

const SYSTEM = new Set(['System', 'system', 'system-ui', 'sans-serif', 'normal', '-apple-system', 'Roboto', 'sans-serif-medium'])

export function registerFonts(fonts: Record<string, FontAsset>): void {
  for (const name in fonts) families.set(name, fonts[name] as FontAsset)
}

/** The font file for a family, or undefined for the system font. */
export function fontFor(family: string | undefined): FontAsset | undefined {
  if (family === undefined) return undefined
  const asset = families.get(family)
  if (asset !== undefined) return asset
  // A CSS stack: the first family that is registered.
  if (family.includes(',')) {
    for (const part of family.split(',')) {
      const found = families.get(part.trim().replace(/^["']|["']$/g, ''))
      if (found !== undefined) return found
    }
    return undefined
  }
  if (!SYSTEM.has(family)) noteUnsupported(`fontFamily ${family}`, 'no font file registered; drawn in the system font')
  return undefined
}
