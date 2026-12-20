/**
 * `expo-font`. NitroUI draws a font from an imported `.ttf` or `.otf`, which is
 * already loaded when its module has run, so loading is a matter of recording
 * which file a family name means.
 */
import type { FontAsset } from 'nitro-ui-renderer'
import { registerFonts } from '~/rn/fonts'

const loaded = new Set<string>()

export function loadAsync(fonts: Record<string, FontAsset> | string, source?: FontAsset): Promise<void> {
  const map = typeof fonts === 'string' ? { [fonts]: source as FontAsset } : fonts
  registerFonts(map)
  for (const name in map) loaded.add(name)
  return Promise.resolve()
}

export function isLoaded(name: string): boolean {
  return loaded.has(name)
}

export function useFonts(fonts: Record<string, FontAsset>): [boolean, Error | null] {
  void loadAsync(fonts)
  return [true, null]
}
