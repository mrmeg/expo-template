/**
 * Rolldown bundler plugin for `nitro-updates`.
 *
 * Wraps NitroUI's production asset modules (`\0nitro-asset:*`) so:
 * - Images check `ImageFactory.hasResource(name)` first (zero overhead for embedded assets),
 *   then fall back to OTA-staged asset bytes via `readOtaAsset(name)` from `nitro-updates`.
 * - Fonts check `hasOtaAsset(name)` and register via `Fonts.registerFont(name, data)` when
 *   not embedded in the native binary.
 *
 * Register in `app.json` under `"bundler": { "plugins": ["nitro-updates/bundler-plugin"] }`.
 */
export interface RolldownPluginLike {
  name: string
  transform?: (code: string, id: string) => { code: string; map: null } | null
}

const NITRO_ASSET_PREFIX = '\0nitro-asset:'

export interface NitroUpdatesBundlerPluginOptions {
  /** Override the import specifier for `nitro-updates` (defaults to `"nitro-updates"`). */
  updatesSpecifier?: string
  /** Optional callback invoked with every retained asset name transformed for OTA loading. */
  onAssetTransformed?: (assetName: string, kind: 'image' | 'font') => void
}

export interface BundlerPluginContextLike {
  root: string
  platform: 'ios' | 'android' | undefined
  mode: 'development' | 'production'
}

/** Transforms a single `\0nitro-asset:*` module source into an OTA-aware loader module. */
export function transformOtaAssetModule(
  code: string,
  id: string,
  options?: NitroUpdatesBundlerPluginOptions,
): { code: string; kind: 'image' | 'font'; assetName: string } | null {
  if (!id.startsWith(NITRO_ASSET_PREFIX)) return null

  const assetName = id.slice(NITRO_ASSET_PREFIX.length)
  const updatesSpecifier = options?.updatesSpecifier ?? 'nitro-updates'

  if (assetName.startsWith('nitro_font_')) {
    const serializedName = JSON.stringify(assetName)
    const serializedPkg = JSON.stringify(updatesSpecifier)
    const transformed = `
import { Fonts } from 'nitro-ui-renderer/hybrids'
import { hasOtaAsset, readOtaAsset } from ${serializedPkg}

const fontName = ${serializedName}
if (hasOtaAsset(fontName)) {
  void readOtaAsset(fontName).then((data) => {
    if (data !== undefined) Fonts.registerFont(fontName, data)
  })
}

export default fontName
`.trim()
    options?.onAssetTransformed?.(assetName, 'font')
    return { code: `${transformed}\n`, kind: 'font', assetName }
  }

  if (code.includes('ImageLoader') || assetName.startsWith('nitro_image_') || assetName.startsWith('nitro_webp_')) {
    const serializedPkg = JSON.stringify(updatesSpecifier)
    const transformed = `
import { ImageFactory, ImageLoader } from 'nitro-ui-renderer/hybrids'
import { readOtaAsset } from ${serializedPkg}
import assetName from 'nitro:asset-name'

const load = async () => {
  // Content-addressed names ensure any copy compiled into the native binary is never stale.
  if (ImageFactory.hasResource(assetName)) return { resourceName: assetName }
  const data = await readOtaAsset(assetName)
  if (data !== undefined) return data
  return { resourceName: assetName }
}
const image = new ImageLoader(load)

export default image
`.trim()
    options?.onAssetTransformed?.(assetName, 'image')
    return { code: `${transformed}\n`, kind: 'image', assetName }
  }

  return null
}

/** Creates the raw Rolldown plugin that wraps NitroUI production assets with OTA fallbacks. */
export function createNitroUpdatesPlugin(options?: NitroUpdatesBundlerPluginOptions): RolldownPluginLike {
  return {
    name: 'nitro-updates-assets',
    transform(code: string, id: string) {
      const result = transformOtaAssetModule(code, id, options)
      if (result === null) return null
      return { code: result.code, map: null }
    },
  }
}

/**
 * Default export matching `nitro-ui-bundler`'s `BundlerPluginFactory` contract.
 * Active only in production builds; development builds continue serving assets from the dev server.
 */
export default function nitroUpdatesBundlerPlugin(
  context: BundlerPluginContextLike,
  rawOptions?: unknown,
): RolldownPluginLike[] {
  if (context.mode !== 'production') return []
  const options =
    typeof rawOptions === 'object' && rawOptions !== null
      ? (rawOptions as NitroUpdatesBundlerPluginOptions)
      : undefined
  return [createNitroUpdatesPlugin(options)]
}
